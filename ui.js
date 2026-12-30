#!/usr/bin/env node
/* ui.js — واجهة ويب محلية لصنع الفيديو: node ui.js  ثم افتح http://localhost:3777 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const {spawn} = require('child_process');

const ROOT = __dirname;
const PORT = parseInt(process.env.PORT || '3777', 10);
const API = process.env.QURAN_API || 'https://api.quran.com/api/v4';
const EVERYAYAH = process.env.EVERYAYAH_BASE || 'https://everyayah.com/data';
const {RECITER_LIST, RECITER_KEYS, TRANSLATIONS: TR_IDS, TRANSLATION_LIST, BACKGROUNDS} = require('./lib/catalog');
const {THEMES} = require('./lib/themes');
const RECITER_QIDS = Object.fromEntries(RECITER_LIST.filter((r) => r.qid).map((r) => [r.key, r.qid]));
const RECITER_FOLDERS = Object.fromEntries(RECITER_LIST.map((r) => [r.key, r.folder]));
const HOME = process.env.WAMEED_HOME || ROOT;
const VIDEOS_ROOT = process.env.QURAN_VIDEOS_DIR || path.join(HOME, 'out');

let job = null; // {log, done, code, file, cover, seo, fullPath}
let chaptersCache = null;

const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, {'Content-Type': type});
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

async function chapters() {
  if (chaptersCache) return chaptersCache;
  const r = await fetch(`${API}/chapters?language=ar`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  chaptersCache = j.chapters.map((c) => ({
    id: c.id,
    name: c.name_arabic,
    count: c.verses_count,
    place: c.revelation_place === 'makkah' ? 'مكية' : 'مدنية',
    order: c.revelation_order,
    pages: c.pages,
  }));
  return chaptersCache;
}

const versesPageCache = new Map();
async function fetchVersesRange(surah, from, to) {
  const s = parseInt(surah, 10);
  const f = parseInt(from, 10);
  const t = parseInt(to || from, 10);
  if (!(s >= 1 && s <= 114) || !(f >= 1) || !(t >= f)) return [];
  const maxTo = Math.min(t, f + 49); // عرض حتى 50 آية في المعاينة للحفاظ على السرعة
  const startPage = Math.ceil(f / 50);
  const endPage = Math.ceil(maxTo / 50);
  const out = [];
  for (let page = startPage; page <= endPage; page++) {
    const cacheKey = `${s}:${page}`;
    let pageVerses = versesPageCache.get(cacheKey);
    if (!pageVerses) {
      const r = await fetch(`${API}/verses/by_chapter/${s}?fields=text_uthmani&per_page=50&page=${page}`);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      pageVerses = (j.verses || []).map((v) => ({
        n: v.verse_number,
        key: v.verse_key,
        text: (v.text_uthmani || '').trim(),
      }));
      versesPageCache.set(cacheKey, pageVerses);
    }
    for (const v of pageVerses) {
      if (v.n >= f && v.n <= maxTo) out.push(v);
    }
  }
  out.sort((a, b) => a.n - b.n);
  return out;
}

const timestampsCache = new Map();
async function getChapterTimestamps(qid, surah) {
  const key = `${qid}:${surah}`;
  if (timestampsCache.has(key)) return timestampsCache.get(key);
  const r = await fetch(`${API}/chapter_recitations/${qid}/${surah}?segments=true`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  const ts = j.audio_file && j.audio_file.timestamps;
  if (!ts || !ts.length) throw new Error('لا توجد توقيتات');
  timestampsCache.set(key, ts);
  return ts;
}

async function estimateDuration({surah, from, to, reciter, reciterId, basmalah}) {
  const s = parseInt(surah, 10);
  const f = parseInt(from, 10);
  const t = parseInt(to || from, 10);
  if (!(s >= 1 && s <= 114) || !(f >= 1) || !(t >= f)) return null;

  const rid = /^\d+$/.test(String(reciterId || '')) ? parseInt(reciterId, 10) : RECITER_QIDS[reciter] || null;
  const recKey = rid && !RECITER_QIDS[reciter] ? `r${rid}` : (reciter || 'alafasy');

  // 1) فحص البيانات المحمّلة محلياً إن وجدت
  let recitationSeconds = null;
  let exact = false;
  try {
    const dataRoot = path.join(HOME, 'data');
    if (fs.existsSync(dataRoot)) {
      const prefix = `s${s}_${f}-${t}_${recKey}_`;
      const matchDir = fs.readdirSync(dataRoot).find((d) => d.startsWith(prefix));
      if (matchDir) {
        const dj = path.join(dataRoot, matchDir, 'data.json');
        if (fs.existsSync(dj)) {
          const parsed = JSON.parse(fs.readFileSync(dj, 'utf8'));
          if (typeof parsed.duration === 'number') {
            recitationSeconds = parsed.duration;
            exact = true;
          }
        }
      }
    }
  } catch (e) {}

  // 2) جلب التوقيتات من Quran.com API
  if (recitationSeconds === null) {
    const targetQid = rid || 7; // إذا كان القارئ من EveryAyah فقط نستخدم العفاسي لتقدير المدة
    try {
      const ts = await getChapterTimestamps(targetQid, s);
      const startStamp = ts.find((x) => x.verse_key === `${s}:${f}`);
      const endStamp = ts.find((x) => x.verse_key === `${s}:${t}`);
      if (startStamp && endStamp && endStamp.timestamp_to >= startStamp.timestamp_from) {
        recitationSeconds = (endStamp.timestamp_to - startStamp.timestamp_from) / 1000;
        exact = !!rid;
      }
    } catch (e) {}
  }

  if (recitationSeconds === null) return null;

  const includeBasmalah = basmalah === 'audio' && s !== 9 && !(s === 1 && f === 1);
  let basmalahSeconds = 0;
  if (includeBasmalah) {
    basmalahSeconds = 3.9; // ~3.5ث تلاوة + 0.4ث فاصل
    if (rid) {
      try {
        const bTs = await getChapterTimestamps(rid, 1);
        const b1 = bTs.find((x) => x.verse_key === '1:1');
        if (b1) basmalahSeconds = (b1.timestamp_to - b1.timestamp_from) / 1000 + 0.4;
      } catch (e) {}
    }
  }

  const introOutro = 3.8; // 1.8ث مقدمة + 2.0ث خاتمة
  const totalSeconds = recitationSeconds + basmalahSeconds + introOutro;
  return {
    recitationSeconds: Number(recitationSeconds.toFixed(1)),
    basmalahSeconds: Number(basmalahSeconds.toFixed(1)),
    totalSeconds: Number(totalSeconds.toFixed(1)),
    exact,
  };
}

function runFfmpegAsync(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args);
    let err = '';
    p.stderr.on('data', (d) => { err += d.toString(); });
    p.on('error', reject);
    p.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(err.split('\n').slice(-6).join('\n') || `ffmpeg exited ${code}`));
    });
  });
}

async function preparePreviewAudio({surah, from, to, reciter, reciterId, basmalah, ambient}) {
  const s = parseInt(surah, 10);
  const f = parseInt(from, 10);
  const t = parseInt(to || from, 10);
  if (!(s >= 1 && s <= 114) || !(f >= 1) || !(t >= f)) throw new Error('أرقام السورة/الآيات غير صحيحة');

  const rid = /^\d+$/.test(String(reciterId || '')) ? parseInt(reciterId, 10) : RECITER_QIDS[reciter] || null;
  const folder = RECITER_FOLDERS[reciter] || null;
  const recKey = rid && !RECITER_QIDS[reciter] ? `r${rid}` : (reciter || 'alafasy');
  const basmalahMode = basmalah === 'audio' && s !== 9 && !(s === 1 && f === 1) ? 'audio' : 'none';
  const ambientMode = ['rain', 'sea', 'ocean', 'breeze'].includes(ambient) ? ambient : 'none';

  const previewDir = path.join(HOME, 'work', 'audio-preview');
  fs.mkdirSync(previewDir, {recursive: true});
  const fileName = `prev_s${s}_${f}-${t}_${recKey}_${basmalahMode}_${ambientMode}.mp3`;
  const outFile = path.join(previewDir, fileName);
  if (fs.existsSync(outFile) && fs.statSync(outFile).size > 1000) {
    return {fileName, truncated: false};
  }

  let mainAudioFile = path.join(previewDir, `raw_s${s}_${f}-${t}_${recKey}.mp3`);
  let truncated = false;

  // 1) استخدام البيانات المحملة محلياً إن وجدت
  if (!fs.existsSync(mainAudioFile)) {
    const dataRoot = path.join(HOME, 'data');
    if (fs.existsSync(dataRoot)) {
      const prefix = `s${s}_${f}-${t}_${recKey}_`;
      const matchDir = fs.readdirSync(dataRoot).find((d) => d.startsWith(prefix));
      if (matchDir) {
        const localAudio = path.join(dataRoot, matchDir, 'audio.mp3');
        if (fs.existsSync(localAudio)) mainAudioFile = localAudio;
      }
    }
  }

  // 2) جلب الصوت من Quran.com أو EveryAyah
  if (!fs.existsSync(mainAudioFile)) {
    if (rid) {
      const r = await fetch(`${API}/chapter_recitations/${rid}/${s}?segments=true`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      const af = j.audio_file;
      if (!af || !af.audio_url || !af.timestamps) throw new Error('لا تتوفر توقيتات لهذا القارئ');
      const startStamp = af.timestamps.find((x) => x.verse_key === `${s}:${f}`);
      const endStamp = af.timestamps.find((x) => x.verse_key === `${s}:${t}`);
      if (!startStamp || !endStamp) throw new Error('تعذر تحديد توقيت الآيات المختارة');
      const startSec = startStamp.timestamp_from / 1000;
      const durSec = Math.max(0.5, (endStamp.timestamp_to - startStamp.timestamp_from) / 1000);
      await runFfmpegAsync([
        '-y', '-v', 'error',
        '-ss', startSec.toFixed(3),
        '-t', durSec.toFixed(3),
        '-i', af.audio_url,
        '-vn', '-c:a', 'libmp3lame', '-q:a', '3',
        mainAudioFile,
      ]);
    } else if (folder) {
      const pad = (n) => String(n).padStart(3, '0');
      const maxAyahs = Math.min(t, f + 9); // حد أقصى 10 آيات لمعاينة EveryAyah بسرعة
      if (maxAyahs < t) truncated = true;
      const inputs = [];
      const filters = [];
      const labels = [];
      let idx = 0;
      for (let a = f; a <= maxAyahs; a++) {
        const afPath = path.join(previewDir, `ea_${folder}_${pad(s)}${pad(a)}.mp3`);
        if (!fs.existsSync(afPath)) {
          const res = await fetch(`${EVERYAYAH}/${folder}/${pad(s)}${pad(a)}.mp3`);
          if (!res.ok) throw new Error(`تعذر جلب الآية ${s}:${a}`);
          fs.writeFileSync(afPath, Buffer.from(await res.arrayBuffer()));
        }
        inputs.push('-i', afPath);
        filters.push(`[${idx}:a]aformat=sample_rates=44100:channel_layouts=mono[a${idx}]`);
        labels.push(`[a${idx}]`);
        if (a < maxAyahs) {
          filters.push(`anullsrc=r=44100:cl=mono,atrim=0:0.5[g${idx}]`);
          labels.push(`[g${idx}]`);
        }
        idx++;
      }
      await runFfmpegAsync([
        '-y', '-v', 'error',
        ...inputs,
        '-filter_complex', `${filters.join(';')};${labels.join('')}concat=n=${labels.length}:v=0:a=1[out]`,
        '-map', '[out]', '-c:a', 'libmp3lame', '-q:a', '3',
        mainAudioFile,
      ]);
    } else {
      throw new Error('لا يتوفر مصدر معاينة صوتية لهذا القارئ');
    }
  }

  // 3) دمج البسملة الصوتية إذا طُلبت
  let stagedFile = mainAudioFile;
  if (basmalahMode === 'audio' && (folder || rid)) {
    const cacheDir = path.join(HOME, 'cache', 'basmalah');
    fs.mkdirSync(cacheDir, {recursive: true});
    const basmalahFile = path.join(cacheDir, `${folder || `qurancom_${rid}`}.mp3`);
    if (!fs.existsSync(basmalahFile)) {
      if (folder) {
        const res = await fetch(`${EVERYAYAH}/${folder}/001001.mp3`);
        if (res.ok) fs.writeFileSync(basmalahFile, Buffer.from(await res.arrayBuffer()));
      } else {
        const ts = await getChapterTimestamps(rid, 1);
        const b = ts.find((x) => x.verse_key === '1:1');
        const r = await fetch(`${API}/chapter_recitations/${rid}/1?segments=true`);
        const url = r.ok && (await r.json()).audio_file.audio_url;
        if (b && url) {
          await runFfmpegAsync(['-y', '-v', 'error', '-ss', String(b.timestamp_from / 1000), '-t', String((b.timestamp_to - b.timestamp_from) / 1000), '-i', url, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', basmalahFile]);
        }
      }
    }
    if (fs.existsSync(basmalahFile)) {
      const withBasmalah = path.join(previewDir, `wb_s${s}_${f}-${t}_${recKey}.mp3`);
      if (!fs.existsSync(withBasmalah)) {
        await runFfmpegAsync([
          '-y', '-v', 'error',
          '-i', basmalahFile,
          '-i', mainAudioFile,
          '-filter_complex',
          '[0:a]aformat=sample_rates=44100:channel_layouts=mono[a0];anullsrc=r=44100:cl=mono,atrim=0:0.4[g];[1:a]aformat=sample_rates=44100:channel_layouts=mono[a1];[a0][g][a1]concat=n=3:v=0:a=1[out]',
          '-map', '[out]', '-c:a', 'libmp3lame', '-q:a', '3',
          withBasmalah,
        ]);
      }
      stagedFile = withBasmalah;
    }
  }

  // 4) دمج الصوت البيئي إذا طُلب
  if (ambientMode === 'none') {
    fs.copyFileSync(stagedFile, outFile);
  } else {
    let filter = '';
    if (ambientMode === 'rain') filter = 'anoisesrc=c=pink:r=44100,lowpass=f=1200,highpass=f=200,volume=0.035';
    else if (ambientMode === 'sea' || ambientMode === 'ocean') filter = 'anoisesrc=c=brown:r=44100,lowpass=f=800,highpass=f=100,volume=0.045';
    else if (ambientMode === 'breeze') filter = 'anoisesrc=c=pink:r=44100,lowpass=f=600,highpass=f=150,volume=0.025';
    await runFfmpegAsync([
      '-y', '-v', 'error',
      '-i', stagedFile,
      '-f', 'lavfi', '-i', filter,
      '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=first:dropout_transition=2[out]',
      '-map', '[out]', '-c:a', 'libmp3lame', '-q:a', '3',
      outFile,
    ]);
  }

  return {fileName, truncated};
}

let recitersCache = null;
async function reciters() {
  if (recitersCache) return recitersCache;
  const r = await fetch(`${API}/resources/chapter_reciters?language=ar`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  recitersCache = j.reciters.map((x) => ({id: x.id, name: x.translated_name && x.translated_name.name ? x.translated_name.name : x.name, style: x.style && (x.style.name || x.style) || ''}));
  return recitersCache;
}

function buildArgs(p) {
  const surah = parseInt(p.surah, 10), from = parseInt(p.from, 10), to = parseInt(p.to || p.from, 10);
  if (!(surah >= 1 && surah <= 114) || !(from >= 1) || !(to >= from)) throw new Error('أرقام السورة/الآيات غير صحيحة');
  const rid = /^\d+$/.test(String(p.reciterId || '')) ? parseInt(p.reciterId, 10) : null;
  const reciter = rid ? `r${rid}` : RECITER_KEYS.includes(p.reciter) ? p.reciter : 'alafasy';
  const tr = Object.prototype.hasOwnProperty.call(TR_IDS, p.translation) ? p.translation : 'none';
  const args = [path.join(ROOT, 'make.js'), '--surah', String(surah), '--from', String(from), '--to', String(to)];
  if (rid) args.push('--reciter-id', String(rid)); else args.push('--reciter', reciter);
  if (p.handle) args.push('--handle', String(p.handle));
  if (p.outroText) args.push('--outro-text', String(p.outroText));
  if (tr !== 'none') args.push('--translation', tr);
  if (p.sceneMode === 'custom' && p.customBg) args.push('--scenes', String(p.customBg));
  else if (p.sceneMode === 'pexels' && p.scenes) args.push('--scenes', String(p.scenes));
  else args.push('--scenes', BACKGROUNDS.some((b) => b.key === p.sceneMode) ? p.sceneMode : 'black');
  if (p.waveform === false) args.push('--no-waveform');
  if (p.textEffect) args.push('--text-effect', String(p.textEffect));
  if (p.theme) args.push('--theme', String(p.theme));
  if (p.textPosition) args.push('--text-pos', String(p.textPosition));
  if (p.ambient && p.ambient !== 'none') args.push('--ambient', String(p.ambient));
  if (p.align) args.push('--align', String(p.align));
  if (p.basmalahMode && p.basmalahMode !== 'none') args.push('--basmalah', p.basmalahMode);
  else if (p.showBasmalah) args.push('--basmalah', 'audio');
  if (p.isLong || p.long) args.push('--long');
  if (p.preset === '720p' || p.preview) args.push('--preview');
  return args;
}

function startJob(p, extra = []) {
  const args = [...buildArgs(p), ...extra];
  const env = {...process.env, ELECTRON_RUN_AS_NODE: '1'};
  if (p.sceneMode === 'pexels' && p.pexelsKey) env.PEXELS_API_KEY = String(p.pexelsKey).trim();
  const subFolder = (p.isLong || p.long) ? 'long' : 'reels';
  fs.mkdirSync(HOME, {recursive: true});
  job = {log: '', done: false, code: null, dry: extra.includes('--dry'), subFolder, isLong: !!(p.isLong || p.long)};
  const child = spawn(process.execPath, args, {cwd: HOME, env});
  const add = (d) => { job.log += d.toString(); };
  child.stdout.on('data', add);
  child.stderr.on('data', add);
  child.on('error', (e) => { job.log += '\n✖ ' + e.message; job.done = true; job.code = 1; });
  child.on('close', (c) => { job.done = true; job.code = c; });
}

function findFileInDirs(filename) {
  const dirs = [
    path.join(VIDEOS_ROOT, 'reels'),
    path.join(VIDEOS_ROOT, 'long'),
    path.join(VIDEOS_ROOT, 'covers'),
    path.join(VIDEOS_ROOT, 'seo'),
    VIDEOS_ROOT,
    path.join(HOME, 'out'),
  ];
  for (const d of dirs) {
    const target = path.join(d, filename);
    if (fs.existsSync(target)) return target;
  }
  return null;
}

function serveFileWithRange(req, res, f) {
  if (!f || !fs.existsSync(f)) return send(res, 404, 'not found', 'text/plain');
  const size = fs.statSync(f).size;
  let type = 'application/octet-stream';
  if (f.endsWith('.mp4')) type = 'video/mp4';
  else if (f.endsWith('.mp3')) type = 'audio/mpeg';
  else if (f.endsWith('.jpg') || f.endsWith('.jpeg')) type = 'image/jpeg';
  else if (f.endsWith('.png')) type = 'image/png';
  else if (f.endsWith('.woff2')) type = 'font/woff2';
  else if (f.endsWith('.webp')) type = 'image/webp';
  else if (f.endsWith('.webm')) type = 'video/webm';
  else if (f.endsWith('.json')) type = 'application/json; charset=utf-8';
  else if (f.endsWith('.txt')) type = 'text/plain; charset=utf-8';

  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m) {
    const start = m[1] ? parseInt(m[1], 10) : 0;
    const end = m[2] ? parseInt(m[2], 10) : size - 1;
    res.writeHead(206, {'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1});
    return fs.createReadStream(f, {start, end}).pipe(res);
  }
  res.writeHead(200, {'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes'});
  fs.createReadStream(f).pipe(res);
}

function serveOut(req, res, name) {
  serveFileWithRange(req, res, findFileInDirs(path.basename(name)));
}

// الخادم محلي: نرفض أي طلب قادم من موقع آخر (CSRF / DNS rebinding)
function isLocalRequest(req) {
  const port = server.address().port;
  const host = req.headers.host;
  if (host !== `localhost:${port}` && host !== `127.0.0.1:${port}`) return false;
  const origin = req.headers.origin;
  if (origin && origin !== `http://${host}`) return false;
  const site = req.headers['sec-fetch-site'];
  return !(req.url.startsWith('/api/') && (site === 'cross-site' || site === 'same-site'));
}

// حزمة المشغّل الحي تُبنى مرة واحدة عند أول طلب
let playerCache = null;
async function playerBundle() {
  if (!playerCache) {
    const r = await require('esbuild').build({
      entryPoints: [path.join(ROOT, 'src', 'player.jsx')], bundle: true, write: false, minify: true,
      format: 'iife', jsx: 'automatic', define: {'process.env.NODE_ENV': '"production"'},
    });
    playerCache = Buffer.from(r.outputFiles[0].contents);
  }
  return playerCache;
}

const server = http.createServer(async (req, res) => {
  if (!isLocalRequest(req)) return send(res, 403, {error: 'forbidden'});
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/') return send(res, 200, fs.readFileSync(path.join(ROOT, 'ui.html')), 'text/html; charset=utf-8');
    if (url.pathname === '/api/chapters') {
      try { return send(res, 200, await chapters()); } catch (e) { return send(res, 200, []); }
    }
    if (url.pathname === '/api/verses') {
      const s = url.searchParams.get('surah');
      const f = url.searchParams.get('from');
      const t = url.searchParams.get('to');
      try {
        const verses = await fetchVersesRange(s, f, t);
        return send(res, 200, {verses});
      } catch (e) {
        return send(res, 200, {verses: [], error: e.message});
      }
    }
    if (url.pathname === '/api/duration') {
      try {
        const d = await estimateDuration({
          surah: url.searchParams.get('surah'),
          from: url.searchParams.get('from'),
          to: url.searchParams.get('to'),
          reciter: url.searchParams.get('reciter') || (url.searchParams.get('reciterId') ? '' : 'alafasy'),
          reciterId: url.searchParams.get('reciterId') || '',
          basmalah: url.searchParams.get('basmalah') || 'none',
        });
        return send(res, 200, d || {error: 'unavailable'});
      } catch (e) {
        return send(res, 200, {error: e.message});
      }
    }
    if (url.pathname === '/api/preview-audio') {
      try {
        const result = await preparePreviewAudio({
          surah: url.searchParams.get('surah'),
          from: url.searchParams.get('from'),
          to: url.searchParams.get('to'),
          reciter: url.searchParams.get('reciter') || (url.searchParams.get('reciterId') ? '' : 'alafasy'),
          reciterId: url.searchParams.get('reciterId') || '',
          basmalah: url.searchParams.get('basmalah') || 'none',
          ambient: url.searchParams.get('ambient') || 'none',
        });
        return send(res, 200, {ok: true, url: '/preview-audio/' + encodeURIComponent(result.fileName), truncated: result.truncated});
      } catch (e) {
        return send(res, 200, {ok: false, error: e.message});
      }
    }
    if (url.pathname.startsWith('/preview-audio/')) {
      const f = path.join(HOME, 'work', 'audio-preview', path.basename(decodeURIComponent(url.pathname.slice(15))));
      return serveFileWithRange(req, res, f);
    }
    if (url.pathname === '/api/reciters') {
      try { return send(res, 200, await reciters()); } catch (e) { return send(res, 200, []); }
    }
    if (url.pathname === '/api/search') {
      const q = url.searchParams.get('q');
      if (!q || q.trim().length < 2) return send(res, 200, {results: []});
      try {
        const apiRes = await fetch(`${API}/search?q=${encodeURIComponent(q.trim())}`);
        if (!apiRes.ok) return send(res, 200, {results: []});
        const j = await apiRes.json();
        const results = (j.search && j.search.results || []).slice(0, 10).map((r) => {
          const [s, a] = (r.verse_key || '1:1').split(':');
          return {
            key: r.verse_key,
            surah: parseInt(s, 10),
            ayah: parseInt(a, 10),
            text: (r.text || '').replace(/<[^>]+>/g, '').trim(),
          };
        });
        return send(res, 200, {results});
      } catch (e) {
        return send(res, 200, {results: []});
      }
    }
    if (url.pathname === '/api/upload-bg' && req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const buf = Buffer.concat(chunks);
      const origName = decodeURIComponent(req.headers['x-file-name'] || 'bg.mp4');
      const ext = path.extname(origName) || '.mp4';
      const bgDir = path.join(HOME, 'work', 'custom-bg');
      fs.mkdirSync(bgDir, {recursive: true});
      const dest = path.join(bgDir, `bg_${Date.now()}${ext}`);
      fs.writeFileSync(dest, buf);
      return send(res, 200, {ok: true, path: dest, name: path.basename(dest)});
    }
    if (url.pathname === '/api/run' && req.method === 'POST') {
      if (job && !job.done) return send(res, 409, {error: 'يوجد فيديو قيد الإنشاء الآن'});
      let body = '';
      for await (const c of req) body += c;
      startJob(JSON.parse(body || '{}'));
      return send(res, 200, {ok: true});
    }
    if (url.pathname === '/api/catalog') {
      return send(res, 200, {reciters: RECITER_LIST, translations: TRANSLATION_LIST, themes: THEMES, backgrounds: BACKGROUNDS});
    }
    if (url.pathname === '/api/prepare' && req.method === 'POST') {
      if (job && !job.done) return send(res, 409, {error: 'يوجد فيديو قيد الإنشاء الآن'});
      let body = '';
      for await (const c of req) body += c;
      startJob(JSON.parse(body || '{}'), ['--dry', '--work-id', 'live-preview']);
      return send(res, 200, {ok: true});
    }
    if (url.pathname === '/player') return send(res, 200, fs.readFileSync(path.join(ROOT, 'player.html')), 'text/html; charset=utf-8');
    if (url.pathname === '/player.js') return send(res, 200, await playerBundle(), 'text/javascript; charset=utf-8');
    if (url.pathname.startsWith('/preview-work/')) {
      const base = path.join(HOME, 'work', 'live-preview');
      const rel = decodeURIComponent(url.pathname.slice('/preview-work/'.length));
      const root = rel === 'props.json' ? base : path.join(base, 'public');
      const f = path.resolve(root, rel);
      if (!f.startsWith(root + path.sep)) return send(res, 404, 'not found', 'text/plain');
      return serveFileWithRange(req, res, f);
    }
    if (url.pathname === '/api/status') {
      if (!job) return send(res, 200, {idle: true});
      let file = null;
      let cover = null;
      let seo = null;
      let caption = '';
      let targetDir = job.subFolder || 'reels';

      // استخراج اسم الملف الفعلي أو مساره من الـ log عند الانتهاء
      if (job.done && job.code === 0) {
        const match = job.log.match(/تم:\s*(.+?\.mp4)/);
        if (match) {
          const fullPath = match[1].trim();
          if (fs.existsSync(fullPath)) {
            file = path.basename(fullPath);
            const baseNoExt = file.replace(/\.mp4$/, '');
            const coverPath = path.join(VIDEOS_ROOT, 'covers', `${baseNoExt}_cover.jpg`);
            if (fs.existsSync(coverPath)) cover = `${baseNoExt}_cover.jpg`;
            const seoPath = path.join(VIDEOS_ROOT, 'seo', `${baseNoExt}_seo.json`);
            if (fs.existsSync(seoPath)) {
              try { seo = JSON.parse(fs.readFileSync(seoPath, 'utf8')); } catch (e) {}
            }
            try { caption = fs.readFileSync(fullPath.replace(/\.mp4$/, '.txt'), 'utf8'); } catch (e) {}
          }
        }
      }
      return send(res, 200, {
        dry: job.dry,
        log: job.log,
        done: job.done,
        code: job.code,
        file,
        cover,
        seo,
        caption,
        subFolder: targetDir,
        videosRoot: VIDEOS_ROOT,
      });
    }
    if (url.pathname.startsWith('/out/')) return serveOut(req, res, decodeURIComponent(url.pathname.slice(5)));
    send(res, 404, 'not found', 'text/plain');
  } catch (e) {
    send(res, 400, {error: e.message});
  }
});

server.listen(PORT, '127.0.0.1', () => {
  const u = `http://localhost:${PORT}`;
  console.log(`واجهة وميض تعمل على ${u}  (أغلق هذه النافذة لإيقافها)`);
  if (process.env.WAMEED_NO_OPEN) return;
  const opener = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
  try { spawn(opener[0], opener[1], {stdio: 'ignore', detached: true}).on('error', () => {}).unref(); } catch (e) {}
});

module.exports = server;
