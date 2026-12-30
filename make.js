#!/usr/bin/env node
/*
 * make.js — يصنع فيديو تلاوة (9:16 أو 16:9) تلقائياً:
 *   node make.js --surah 2 --from 28 --to 30 --reciter alafasy
 *   node make.js --curated ikhlas --long              ← فيديو طويل 16:9
 * المصادر: Quran.com API (النص + التوقيت لكل كلمة) ثم EveryAyah كبديل.
 */
const fs = require('fs');
const path = require('path');
const {spawnSync} = require('child_process');
const crypto = require('crypto');
const os = require('os');

const API = process.env.QURAN_API || 'https://api.quran.com/api/v4';
const EVERYAYAH = process.env.EVERYAYAH_BASE || 'https://everyayah.com/data';
const PEXELS = process.env.PEXELS_BASE || 'https://api.pexels.com';
const ROOT = __dirname;

const {RECITERS, RECITER_KEYS, TRANSLATIONS, BACKGROUNDS} = require('./lib/catalog');
const {THEMES} = require('./lib/themes');
const {letters, alignByPauses, alignByWhisper} = require('./lib/align');

// مجلد البيانات القابل للكتابة (يختلف عن مجلد البرنامج في التطبيق المثبّت)
const HOME = process.env.WAMEED_HOME || ROOT;
// مجلد الإخراج الرئيسي (يمكن تغييره بمتغير البيئة QURAN_VIDEOS_DIR أو --outdir)
const VIDEOS_ROOT = process.env.QURAN_VIDEOS_DIR || path.join(HOME, 'out');
function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2);
    const nxt = argv[i + 1];
    if (nxt === undefined || nxt.startsWith('--')) o[k] = true;
    else { o[k] = nxt; i++; }
  }
  return o;
}
const log = (...a) => console.log('•', ...a);
const warn = (...a) => console.warn('⚠', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchRetry(url, opts = {}, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, opts);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      return res;
    } catch (e) {
      last = e;
      await sleep(800 * (i + 1));
    }
  }
  throw last;
}
const getJSON = async (url, opts) => (await fetchRetry(url, opts)).json();
async function download(url, dest) {
  const res = await fetchRetry(url);
  fs.mkdirSync(path.dirname(dest), {recursive: true});
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, {encoding: 'utf8', ...opts});
  if (r.status !== 0) throw new Error(`${cmd} فشل:\n${(r.stderr || '').split('\n').slice(-12).join('\n')}`);
  return r.stdout;
}
const probeDuration = (file) =>
  parseFloat(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).trim());
const strip = (s) => s.replace(/<sup[^>]*>.*?<\/sup>/gi, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

// ---------- النص ----------
async function getChapter(surah) {
  const j = await getJSON(`${API}/chapters/${surah}?language=ar`);
  const c = j.chapter;
  return {name: c.name_arabic, count: c.verses_count};
}

async function getVerses(surah, from, to, translationId) {
  const out = [];
  let page = Math.ceil(from / 50);
  const lastPage = Math.ceil(to / 50);
  for (; page <= lastPage; page++) {
    let url = `${API}/verses/by_chapter/${surah}?words=true&word_fields=text_uthmani&fields=text_uthmani&per_page=50&page=${page}`;
    if (translationId) url += `&translations=${translationId}`;
    const j = await getJSON(url);
    for (const v of j.verses) {
      if (v.verse_number < from || v.verse_number > to) continue;
      let words = (v.words || [])
        .filter((w) => !w.char_type_name || w.char_type_name === 'word')
        .map((w, i) => ({pos: w.position || i + 1, text: w.text_uthmani || w.text}));
      if (!words.length) words = v.text_uthmani.split(/\s+/).map((t, i) => ({pos: i + 1, text: t}));
      out.push({
        n: v.verse_number,
        key: v.verse_key,
        words,
        translation: v.translations && v.translations[0] ? strip(v.translations[0].text) : '',
      });
    }
  }
  out.sort((a, b) => a.n - b.n);
  if (out.length !== to - from + 1) throw new Error(`عدد الآيات المستلمة ${out.length} لا يطابق المطلوب ${to - from + 1}`);
  return out;
}

// ---------- الصوت والتوقيت ----------
// توزيع زمن الآية على كلماتها بالتناسب مع طولها (تقريبي)
function proportionalWords(words, dur) {
  const w = words.map((x) => letters(x.text));
  const sum = w.reduce((a, b) => a + b, 0);
  let t = 0;
  return words.map((x, i) => {
    const d = (w[i] / sum) * dur;
    const r = {text: x.text, start: t, end: t + d};
    t += d;
    return r;
  });
}

async function audioFromQuranCom(verses, surah, reciterId, workDir) {
  const j = await getJSON(`${API}/chapter_recitations/${reciterId}/${surah}?segments=true`);
  const af = j.audio_file;
  if (!af || !af.audio_url || !af.timestamps) throw new Error('الاستجابة لا تحتوي توقيتات');
  const stamps = verses.map((v) => {
    const t = af.timestamps.find((x) => x.verse_key === v.key);
    if (!t) throw new Error(`لا توقيت للآية ${v.key}`);
    return t;
  });
  const base = stamps[0].timestamp_from;
  const endMs = stamps[stamps.length - 1].timestamp_to;
  const audioOut = path.join(workDir, 'audio.mp3');
  log(`قص التلاوة من ${af.audio_url}`);
  run('ffmpeg', ['-y', '-v', 'error', '-ss', String(base / 1000), '-t', String((endMs - base) / 1000), '-i', af.audio_url, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', audioOut]);

  verses.forEach((v, i) => {
    const t = stamps[i];
    v.start = (t.timestamp_from - base) / 1000;
    v.end = (t.timestamp_to - base) / 1000;
    const segs = {};
    for (const s of t.segments || []) {
      const [pos, a, b] = s.length >= 4 ? [s[1], s[2], s[3]] : [s[0], s[1], s[2]];
      segs[pos] = [(a - base) / 1000, (b - base) / 1000];
    }
    const prop = proportionalWords(v.words, v.end - v.start);
    let exact = 0;
    v.words = v.words.map((w, k) => {
      const s = segs[w.pos];
      if (s && s[1] > s[0]) { exact++; return {text: w.text, start: s[0], end: s[1]}; }
      return {text: w.text, start: v.start + prop[k].start, end: v.start + prop[k].end};
    });
    v.approx = exact < v.words.length;
    if (exact < v.words.length) warn(`الآية ${v.key}: ${v.words.length - exact} كلمة بتوقيت تقريبي`);
  });
  return {audio: audioOut, duration: (endMs - base) / 1000};
}

async function audioFromEveryAyah(verses, surah, folder, workDir) {
  const pad = (n) => String(n).padStart(3, '0');
  const files = [];
  for (const v of verses) {
    const f = path.join(workDir, `ayah_${v.n}.mp3`);
    log(`تنزيل الآية ${v.key} من EveryAyah`);
    await download(`${EVERYAYAH}/${folder}/${pad(surah)}${pad(v.n)}.mp3`, f);
    files.push(f);
  }
  const GAP = 0.5;
  const inputs = [];
  const filters = [];
  const labels = [];
  let t = 0;
  files.forEach((f, i) => {
    const d = probeDuration(f);
    inputs.push('-i', f);
    filters.push(`[${inputs.length / 2 - 1}:a]aformat=sample_rates=44100:channel_layouts=mono[a${i}]`);
    labels.push(`[a${i}]`);
    const v = verses[i];
    v.start = t; v.end = t + d; v.approx = true;
    const prop = proportionalWords(v.words, d);
    v.words = v.words.map((w, k) => ({text: w.text, start: t + prop[k].start, end: t + prop[k].end}));
    t += d;
    if (i < files.length - 1) {
      filters.push(`anullsrc=r=44100:cl=mono,atrim=0:${GAP}[g${i}]`);
      labels.push(`[g${i}]`);
      t += GAP;
    }
  });
  const audioOut = path.join(workDir, 'audio.mp3');
  run('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', `${filters.join(';')};${labels.join('')}concat=n=${labels.length}:v=0:a=1[out]`, '-map', '[out]', '-c:a', 'libmp3lame', '-q:a', '2', audioOut]);
  warn('توقيت الكلمات تقريبي (مصدر EveryAyah لا يوفر توقيت الكلمات)');
  return {audio: audioOut, duration: probeDuration(audioOut)};
}

// ---------- المشاهد ----------
const VIDEO_EXT = /\.(mp4|mov|webm|m4v)$/i;
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

async function pexelsVideo(query, cacheDir) {
  const key = process.env.PEXELS_API_KEY;
  const dest = path.join(cacheDir, `${slug(query) || 'q'}-${crypto.createHash('sha1').update(query).digest('hex').slice(0, 8)}.mp4`);
  if (fs.existsSync(dest)) return dest;
  const j = await getJSON(`${PEXELS}/videos/search?query=${encodeURIComponent(query)}&orientation=portrait&size=medium&per_page=8`, {headers: {Authorization: key}});
  for (const vid of j.videos || []) {
    const files = (vid.video_files || []).filter((f) => f.file_type === 'video/mp4' && f.height >= 1080).sort((a, b) => a.height - b.height);
    if (files.length) {
      await download(files[0].link, dest);
      log(`لقطة "${query}" ← Pexels (${vid.url})`);
      return dest;
    }
  }
  return null;
}

async function resolveScenes(opt, verses) {
  const spec = opt.scenes;
  if (!spec || spec === true) return verses.map(() => null);
  if (spec === 'black-bg' || BACKGROUNDS.some((b) => b.key === spec)) {
    const style = spec === 'black-bg' ? 'black' : spec;
    return verses.map(() => ({style}));
  }
  if (fs.existsSync(spec)) {
    const st = fs.statSync(spec);
    if (st.isFile()) return verses.map(() => spec);
    if (st.isDirectory()) {
      const files = fs.readdirSync(spec).filter((f) => VIDEO_EXT.test(f) || IMAGE_EXT.test(f)).sort().map((f) => path.join(spec, f));
      if (!files.length) { warn('مجلد المشاهد فارغ'); return verses.map(() => null); }
      return verses.map((_, i) => files[i % files.length]);
    }
  }
  const queries = String(spec).split('|').map((s) => s.trim()).filter(Boolean);
  if (!process.env.PEXELS_API_KEY) {
    warn('لم يُضبط PEXELS_API_KEY، سأستخدم خلفية النجوم المولّدة. (مفتاح مجاني من pexels.com/api)');
    return verses.map(() => null);
  }
  const cache = path.join(HOME, 'cache', 'pexels');
  const res = [];
  for (let i = 0; i < verses.length; i++) {
    try { res.push(await pexelsVideo(queries[i % queries.length], cache)); }
    catch (e) { warn(`تعذر جلب لقطة: ${e.message}`); res.push(null); }
  }
  return res;
}

function prepareScene(src, i, dur, publicDir, isLong = false) {
  if (!src) return null;
  if (src.style) return {type: 'generated', style: src.style};
  const scaleFilter = isLong
    ? 'scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p'
    : 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p';
  if (VIDEO_EXT.test(src)) {
    const name = `scenes/scene_${i}.mp4`;
    fs.mkdirSync(path.join(publicDir, 'scenes'), {recursive: true});
    run('ffmpeg', ['-y', '-v', 'error', '-stream_loop', '-1', '-i', src, '-t', dur.toFixed(2), '-an', '-vf', scaleFilter, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', path.join(publicDir, name)]);
    return {type: 'video', file: name};
  }
  const name = `scenes/scene_${i}${path.extname(src).toLowerCase()}`;
  fs.mkdirSync(path.join(publicDir, 'scenes'), {recursive: true});
  fs.copyFileSync(src, path.join(publicDir, name));
  return {type: 'image', file: name};
}

// قرّاء Quran.com الذين لا مجلد لهم في EveryAyah: نقص البسملة (1:1) من تلاوتهم للفاتحة
async function basmalahFromQuranCom(reciterId, dest) {
  const j = await getJSON(`${API}/chapter_recitations/${reciterId}/1?segments=true`);
  const af = j.audio_file;
  const t = af && af.timestamps && af.timestamps.find((x) => x.verse_key === '1:1');
  if (!t || !af.audio_url) throw new Error('لا يتوفر توقيت البسملة لهذا القارئ، استخدم --basmalah text');
  run('ffmpeg', ['-y', '-v', 'error', '-ss', String(t.timestamp_from / 1000), '-t', String((t.timestamp_to - t.timestamp_from) / 1000), '-i', af.audio_url, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', dest]);
}

async function attachBasmalahAudio(verses, audio, folder, reciterId, workDir) {
  const cacheDir = path.join(HOME, 'cache', 'basmalah');
  fs.mkdirSync(cacheDir, {recursive: true});
  const basmalahFile = path.join(cacheDir, `${folder || `qurancom_${reciterId}`}.mp3`);
  if (!fs.existsSync(basmalahFile)) {
    log('تنزيل صوت البسملة للقارئ…');
    if (folder) await download(`${EVERYAYAH}/${folder}/001001.mp3`, basmalahFile);
    else await basmalahFromQuranCom(reciterId, basmalahFile);
  }
  const basmalahDur = probeDuration(basmalahFile);
  const GAP = 0.4;
  const shift = basmalahDur + GAP;

  // إزاحة توقيت الآيات الأصلية
  verses.forEach((v) => {
    v.start += shift;
    v.end += shift;
    v.words.forEach((w) => {
      w.start += shift;
      w.end += shift;
    });
  });

  // إضافة كائن آية البسملة في المقدمة
  const basmalahWords = proportionalWords([
    {pos: 1, text: 'بِسْمِ'},
    {pos: 2, text: 'ٱللَّهِ'},
    {pos: 3, text: 'ٱلرَّحْمَٰنِ'},
    {pos: 4, text: 'ٱلرَّحِيمِ'},
  ], basmalahDur);

  const basmalahVerse = {
    n: 0,
    isBasmalah: true,
    key: '1:1',
    words: basmalahWords,
    start: 0,
    end: basmalahDur,
    translation: '',
  };
  verses.unshift(basmalahVerse);

  // دمج الملفين الصوتيين: البسملة + الصمت + التلاوة
  const combinedAudio = path.join(workDir, 'audio_with_basmalah.mp3');
  run('ffmpeg', [
    '-y', '-v', 'error',
    '-i', basmalahFile,
    '-i', audio.audio,
    '-filter_complex',
    `[0:a]aformat=sample_rates=44100:channel_layouts=mono[a0];anullsrc=r=44100:cl=mono,atrim=0:${GAP}[g];[1:a]aformat=sample_rates=44100:channel_layouts=mono[a1];[a0][g][a1]concat=n=3:v=0:a=1[out]`,
    '-map', '[out]',
    '-c:a', 'libmp3lame', '-q:a', '2',
    combinedAudio,
  ]);

  log(`تم دمج تلاوة البسملة بصوت القارئ (المدة: ${basmalahDur.toFixed(1)}ث)`);
  return {
    audio: combinedAudio,
    duration: audio.duration + shift,
  };
}

function applyAmbient(audioIn, ambientType, duration, audioOut) {
  if (!ambientType || ambientType === 'none') {
    fs.copyFileSync(audioIn, audioOut);
    return;
  }
  let filter = '';
  if (ambientType === 'rain') {
    filter = `anoisesrc=d=${duration.toFixed(2)}:c=pink:r=44100,lowpass=f=1200,highpass=f=200,volume=0.035`;
    log('دمج صوت مطر خافت في الخلفية');
  } else if (ambientType === 'sea' || ambientType === 'ocean') {
    filter = `anoisesrc=d=${duration.toFixed(2)}:c=brown:r=44100,lowpass=f=800,highpass=f=100,volume=0.045`;
    log('دمج صوت أمواج بحر خافتة في الخلفية');
  } else if (ambientType === 'breeze') {
    filter = `anoisesrc=d=${duration.toFixed(2)}:c=pink:r=44100,lowpass=f=600,highpass=f=150,volume=0.025`;
    log('دمج صوت نسيم عليل في الخلفية');
  } else {
    fs.copyFileSync(audioIn, audioOut);
    return;
  }
  try {
    run('ffmpeg', [
      '-y', '-v', 'error',
      '-i', audioIn,
      '-f', 'lavfi', '-i', filter,
      '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=first:dropout_transition=2[out]',
      '-map', '[out]',
      '-c:a', 'libmp3lame', '-q:a', '2',
      audioOut,
    ]);
  } catch (e) {
    warn(`فشل دمج الصوت البيئي (${e.message}) — استخدام الصوت الأصلي`);
    fs.copyFileSync(audioIn, audioOut);
  }
}

// ---------- الرئيسي ----------
async function listReciters() {
  const j = await getJSON(`${API}/resources/chapter_reciters`);
  for (const r of j.reciters) console.log(`${String(r.id).padStart(3)}  ${r.name}${r.style ? ' (' + (r.style.name || r.style) + ')' : ''}`);
}

const CURATED_VERSES = {
  kursi: {surah: 2, from: 255, to: 255, title: 'آية الكرسي'},
  baqarah_end: {surah: 2, from: 285, to: 286, title: 'خواتيم سورة البقرة'},
  hashr: {surah: 59, from: 21, to: 24, title: 'أواخر سورة الحشر'},
  dhuha: {surah: 93, from: 1, to: 8, title: 'سورة الضحى'},
  sharh: {surah: 94, from: 1, to: 8, title: 'سورة الشرح'},
  zumar: {surah: 39, from: 53, to: 54, title: 'قل يا عبادي الذين أسرفوا'},
  ibadi: {surah: 2, from: 186, to: 186, title: 'وإذا سألك عبادي عني'},
  rad: {surah: 13, from: 28, to: 28, title: 'ألا بذكر الله تطمئن القلوب'},
  rahman: {surah: 55, from: 1, to: 13, title: 'أول سورة الرحمن'},
  mulk: {surah: 67, from: 1, to: 5, title: 'أول سورة الملك'},
  ikhlas: {surah: 112, from: 1, to: 4, title: 'سورة الإخلاص'},
  falaq: {surah: 113, from: 1, to: 5, title: 'سورة الفلق'},
  nas: {surah: 114, from: 1, to: 6, title: 'سورة الناس'},
  tin: {surah: 95, from: 1, to: 8, title: 'سورة التين'},
  qadr: {surah: 97, from: 1, to: 5, title: 'سورة القدر'},
  kawthar: {surah: 108, from: 1, to: 3, title: 'سورة الكوثر'},
};

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help || o.h) {
    console.log(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8'));
    return;
  }
  if (o['list-reciters']) return listReciters();

  const curatedKey = o.curated || o.preset;
  if (curatedKey && CURATED_VERSES[curatedKey]) {
    const c = CURATED_VERSES[curatedKey];
    o.surah = c.surah;
    o.from = c.from;
    o.to = c.to;
    log(`تم اختيار: ${c.title} (سورة ${c.surah}: ${c.from}-${c.to})`);
  }

  const surah = parseInt(o.surah, 10);
  const from = parseInt(o.from, 10);
  const to = parseInt(o.to || o.from, 10);
  if (!surah || !from || to < from) {
    console.error('الاستخدام: node make.js --surah 2 --from 28 --to 30 [--reciter alafasy] [--translation en|fr|none] [--scenes "نجوم | بحر"] [--handle @name]');
    console.error('أو بالآيات المختارة: node make.js --curated kursi [--reciter dussary]');
    process.exit(1);
  }
  let reciterKey = String(o.reciter || 'alafasy').toLowerCase();
  if (/^\d+$/.test(reciterKey)) {
    reciterKey = RECITER_KEYS[parseInt(reciterKey, 10) - 1];
    if (!reciterKey) throw new Error(`رقم القارئ من 1 إلى ${RECITER_KEYS.length}`);
  }
  if (o['reciter-id'] && !o.reciter) reciterKey = `r${parseInt(o['reciter-id'], 10)}`;
  const rec = RECITERS[reciterKey] || {};
  const reciterId = o['reciter-id'] ? parseInt(o['reciter-id'], 10) : rec.qid;
  const folder = o['everyayah-folder'] || rec.folder;
  if (!reciterId && !folder) throw new Error(`قارئ غير معروف: ${reciterKey}. جرّب --list-reciters أو --reciter-id`);
  const trKey = String(o.translation || 'none');
  const translationId = /^\d+$/.test(trKey) ? parseInt(trKey, 10) : TRANSLATIONS[trKey];
  if (translationId === undefined) throw new Error(`--translation: ${Object.keys(TRANSLATIONS).join(' | ')} | رقم ترجمة`);

  // هل هو وضع الفيديو الطويل (16:9 لـ YouTube) ؟
  const isLong = o.long === true || o['aspect-ratio'] === '16:9';
  const aspectRatio = isLong ? '16:9' : '9:16';
  const reciterAR = rec.ar || reciterKey;

  // تاريخ اليوم للتسمية
  const today = new Date();
  const dateStr = `${today.getFullYear()}${String(today.getMonth()+1).padStart(2,'0')}${String(today.getDate()).padStart(2,'0')}`;

  const name = `s${surah}_${from}-${to}_${reciterKey}_${dateStr}`;
  const workId = typeof o['work-id'] === 'string' ? o['work-id'].replace(/[^\w-]/g, '') : `s${surah}_${from}-${to}_${reciterKey}`;
  const workDir = path.join(HOME, 'work', workId);
  const publicDir = path.join(workDir, 'public');
  fs.rmSync(workDir, {recursive: true, force: true});
  fs.mkdirSync(path.join(publicDir, 'fonts'), {recursive: true});

  // مجلدات الإخراج المنظّمة
  const subDir = isLong ? 'long' : 'reels';
  const outDir = o.outdir && o.outdir !== true ? o.outdir : path.join(VIDEOS_ROOT, subDir);
  const coverDir = path.join(VIDEOS_ROOT, 'covers');
  const seoDir = path.join(VIDEOS_ROOT, 'seo');
  fs.mkdirSync(outDir, {recursive: true});
  fs.mkdirSync(coverDir, {recursive: true});
  fs.mkdirSync(seoDir, {recursive: true});

  // خطوط محلية
  const fonts = {
    'amiri-quran.woff2': '@fontsource/amiri-quran/files/amiri-quran-arabic-400-normal.woff2',
    'inter-400.woff2': '@fontsource/inter/files/inter-latin-400-normal.woff2',
    'inter-600.woff2': '@fontsource/inter/files/inter-latin-600-normal.woff2',
    'inter-ext.woff2': '@fontsource/inter/files/inter-latin-ext-400-normal.woff2',
    'inter-cyrillic.woff2': '@fontsource/inter/files/inter-cyrillic-400-normal.woff2',
  };
  for (const [dst, src] of Object.entries(fonts)) fs.copyFileSync(require.resolve(src), path.join(publicDir, 'fonts', dst));

  // بيانات محمّلة مسبقاً (نص + صوت + توقيت) تُستعمل مباشرة دون إعادة تنزيل
  const dataDir = path.join(HOME, 'data', `${name}_${trKey}`);
  const dataJson = path.join(dataDir, 'data.json');
  const dataAudio = path.join(dataDir, 'audio.mp3');
  let chapter, verses, audio;
  if (!o.refetch && fs.existsSync(dataJson) && fs.existsSync(dataAudio)) {
    const d = JSON.parse(fs.readFileSync(dataJson, 'utf8'));
    chapter = d.chapter; verses = d.verses; audio = {audio: dataAudio, duration: d.duration};
    log(`استخدام البيانات المحمّلة سابقاً من ${dataDir} (أضف --refetch لإعادة التنزيل)`);
  } else {
    log(`جلب نص السورة ${surah} الآيات ${from}–${to}`);
    chapter = await getChapter(surah);
    if (to > chapter.count) throw new Error(`السورة فيها ${chapter.count} آية فقط`);
    verses = await getVerses(surah, from, to, translationId);

    // الصوت
    const source = String(o.source || 'auto');
    if (source !== 'everyayah' && reciterId) {
      try { audio = await audioFromQuranCom(verses, surah, reciterId, workDir); }
      catch (e) {
        if (source === 'quran') throw e;
        warn(`Quran.com للصوت فشل (${e.message.split('\n')[0]}) — أجرّب EveryAyah`);
      }
    }
    if (!audio) {
      if (!folder) throw new Error('لا يوجد مجلد EveryAyah لهذا القارئ، مرّر --everyayah-folder');
      audio = await audioFromEveryAyah(verses, surah, folder, workDir);
    }
    fs.mkdirSync(dataDir, {recursive: true});
    fs.copyFileSync(audio.audio, dataAudio);
    fs.writeFileSync(dataJson, JSON.stringify({chapter, verses, duration: audio.duration}, null, 2));
    audio = {audio: dataAudio, duration: audio.duration};
    log(`حُفظت البيانات في ${dataDir}`);
  }

  // توقيت الكلمات: pauses (افتراضي) | whisper | none
  const align = String(o.align || 'pauses');
  if (align === 'whisper') {
    try { alignByWhisper(verses, audio.audio, workDir); }
    catch (e) { warn(`المحاذاة الآلية فشلت (${e.message}) — أستعمل الوقفات`); }
  }
  if (align !== 'none') alignByPauses(verses, audio.audio);

  // خيارات البسملة: audio (صوت وكتابة) | text (كتابة فقط) | none (بدون)
  let basmalahMode = 'none';
  if (o['basmalah-audio'] || o.basmalah === 'audio') basmalahMode = 'audio';
  else if (o['basmalah-text'] || o.basmalah === 'text') basmalahMode = 'text';
  else if (o.basmalah === true || o['show-basmalah'] === true) basmalahMode = 'audio';

  // استثناء شرعي: سورة التوبة (9) لا بسملة فيها
  if (surah === 9 && basmalahMode !== 'none') {
    warn('سورة التوبة لا تبدأ بالبسملة شرعاً — تم تعطيل البسملة.');
    basmalahMode = 'none';
  }
  // إذا كانت التلاوة تبدأ أصلاً من الفاتحة الآية 1 فلا نكرر البسملة
  if (surah === 1 && from === 1 && basmalahMode === 'audio') {
    basmalahMode = 'none';
  }

  if (basmalahMode === 'audio') {
    audio = await attachBasmalahAudio(verses, audio, folder, reciterId, workDir);
  }

  applyAmbient(audio.audio, o.ambient, audio.duration, path.join(publicDir, 'audio.mp3'));

  // الخط الزمني
  const fps = 30;
  const intro = o.intro ? parseFloat(o.intro) : 1.8;
  const outro = o.outro ? parseFloat(o.outro) : 2.0;
  const totalSeconds = intro + audio.duration + outro;
  if (!isLong && totalSeconds > 90) warn(`مدة الفيديو ${totalSeconds.toFixed(0)}ث — أطول من 90ث (حد الـ Reels الآمن). استخدم --long لفيديو YouTube طويل.`);
  if (isLong) log(`وضع الفيديو الطويل (16:9 / YouTube) — المدة: ${totalSeconds.toFixed(1)}ث`);
  const XF = 0.6; // تداخل الانتقال
  verses.forEach((v, i) => {
    v.sceneStart = i === 0 ? 0 : intro + v.start - 0.3;
    const nextStart = i === verses.length - 1 ? totalSeconds : intro + verses[i + 1].start - 0.3;
    v.sceneDur = Math.min(totalSeconds - v.sceneStart, nextStart - v.sceneStart + XF);
  });

  // المشاهد
  const sceneSrc = await resolveScenes(o, verses);
  verses.forEach((v, i) => { v.scene = prepareScene(sceneSrc[i], i, v.sceneDur + 0.5, publicDir, isLong); });

  const props = {
    fps, totalSeconds, intro, outro,
    audioSrc: 'audio.mp3',
    surahName: `سورة ${chapter.name}`,
    rangeLabel: from === to ? `الآية ${from}` : `الآيات ${from} – ${to}`,
    handle: o.handle && o.handle !== true ? o.handle : '',
    outroText: o['outro-text'] && o['outro-text'] !== true ? o['outro-text'] : '',
    showTranslation: !!translationId,
    showWaveform: o.waveform !== 'false' && o['no-waveform'] !== true,
    textEffect: o['text-effect'] || 'glow',
    theme: THEMES[o.theme] ? o.theme : 'gold',
    translationLang: trKey,
    textPosition: o['text-pos'] || o['text-position'] || 'center',
    showBasmalah: basmalahMode === 'text',
    aspectRatio,
    verses,
  };
  const propsFile = path.join(workDir, 'props.json');
  fs.writeFileSync(propsFile, JSON.stringify(props, null, 2));
  log(`المدة الكلية ${totalSeconds.toFixed(1)}ث — الملفات في ${workDir}`);
  log(`مجلد الإخراج: ${outDir}`);
  if (o.dry) { log('--dry: توقفت قبل التصيير'); return; }

  // التصيير
  const {bundle} = require('@remotion/bundler');
  const {renderMedia, selectComposition} = require('@remotion/renderer');
  const browserExecutable = o.browser || process.env.BROWSER_EXECUTABLE || undefined;
  log('تجميع المشروع…');
  const serveUrl = await bundle({entryPoint: path.join(ROOT, 'src', 'index.jsx'), publicDir, enableCaching: HOME === ROOT});
  const composition = await selectComposition({serveUrl, id: 'QuranReel', inputProps: props, browserExecutable});
  const outFile = o.out && o.out !== true ? path.resolve(o.out) : path.join(outDir, `${name}.mp4`);
  let last = -1;
  await renderMedia({
    composition, serveUrl, inputProps: props, codec: 'h264', outputLocation: outFile,
    crf: o.crf ? parseInt(o.crf, 10) : 18,
    scale: o.preview ? 0.5 : 1,
    concurrency: Math.min(4, os.cpus().length),
    chromiumOptions: {
      enableMultiProcessOnLinux: true,
    },
    browserExecutable,
    onProgress: ({progress}) => {
      const p = Math.floor(progress * 10) * 10;
      if (p !== last) { last = p; process.stdout.write(`\r  تصيير ${p}%`); }
    },
  });
  console.log('');
  const ref = verses.map((v) => v.key).join('، ');
  fs.writeFileSync(outFile.replace(/\.mp4$/, '.txt'), `${props.surahName} — ${props.rangeLabel}\n(${ref})\n`);

  // توليد صورة الغلاف في مجلد covers/
  const coverBaseName = path.basename(outFile).replace(/\.mp4$/, '_cover.jpg');
  const coverFile = path.join(coverDir, coverBaseName);
  try {
    const snapTime = Math.max(0.5, intro + 1.2);
    run('ffmpeg', ['-y', '-v', 'error', '-ss', snapTime.toFixed(2), '-i', outFile, '-vframes', '1', '-q:v', '2', coverFile]);
    log(`صورة الغلاف: ${coverFile}`);
  } catch (e) {
    warn(`تعذر إنشاء صورة الغلاف: ${e.message}`);
  }

  // ملف SEO مخصّص لكل منصة
  const surahNameClean = chapter.name.replace(/\s+/g, '_');
  const platform = isLong ? 'youtube_long' : 'reels_shorts';
  const seoData = {
    platform,
    file: path.basename(outFile),
    cover: coverBaseName,
    surah: props.surahName,
    range: props.rangeLabel,
    reciter: reciterAR,
    created_at: new Date().toISOString(),
    youtube: {
      title: `${props.surahName} ﴿${props.rangeLabel}﴾ | ${reciterAR} | تلاوة خاشعة`,
      description: [
        `تلاوة خاشعة لـ${props.surahName}، ${props.rangeLabel}`,
        `بصوت القارئ ${reciterAR}`,
        '',
        '📖 استمع وتدبّر كلام الله',
        '',
        '#QuranRecitation #قرآن #تلاوة_خاشعة',
        `#${surahNameClean} #Quran #Islam #IslamicContent`,
        isLong ? '#YouTube #FullSurah' : '#Shorts #QuranShorts #قرآن_كريم',
      ].join('\n'),
      tags: ['قرآن', 'تلاوة', 'القرآن الكريم', surahNameClean, reciterAR, 'Quran', 'Recitation', 'Islam',
        isLong ? 'Full Surah' : 'Shorts', 'QuranRecitation', 'استماع', 'تدبر'],
    },
    instagram: {
      caption: [
        `${props.surahName} ﴿${props.rangeLabel}﴾`,
        `🎙 ${reciterAR}`,
        '',
        '📿 استمع وتدبّر',
        '',
        `#قرآن #القرآن_الكريم #تلاوة_خاشعة #سورة_${surahNameClean}`,
        `#${reciterAR.replace(/\s+/g, '_')} #quran #islam #reels #explore #foryou #quranrecitation`,
      ].join('\n'),
      hashtags: [
        '#قرآن', '#القرآن_الكريم', '#تلاوة_خاشعة',
        `#سورة_${surahNameClean}`, `#${reciterAR.replace(/\s+/g, '_')}`,
        '#quran', '#islam', '#reels', '#explore', '#foryou', '#quranrecitation',
        '#islamicreels', '#quranshorts', '#muslims',
      ],
    },
    tiktok: {
      caption: `${props.surahName} ${props.rangeLabel} 🎙 ${reciterAR} #قرآن #quran #تلاوة #fyp #foryoupage #islam`,
    },
  };
  const seoFile = path.join(seoDir, path.basename(outFile).replace(/\.mp4$/, '_seo.json'));
  fs.writeFileSync(seoFile, JSON.stringify(seoData, null, 2));
  log(`ملف SEO: ${seoFile}`);

  log(`✅ تم: ${outFile}`);
}

main().catch((e) => { console.error('✖', e.message); process.exit(1); });
