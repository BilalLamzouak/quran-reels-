#!/usr/bin/env node
/*
 * youtube.js — رفع وجدولة الفيديوهات على YouTube
 *   node youtube.js auth                      ← مرة واحدة (يحتاج YOUTUBE_CLIENT_ID و YOUTUBE_CLIENT_SECRET)
 *   node youtube.js schedule --dir out/reels --start 2027-01-02T18:00:00+01:00 --every-hours 24 [--dry]
 *
 * تنبيه: مشاريع API غير المدقَّقة من Google تبقى فيديوهاتها خاصة حتى اجتياز التدقيق.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const crypto = require('crypto');

const HOME = process.env.WAMEED_HOME || __dirname;
const TOKEN_FILE = path.join(HOME, '.youtube-token.json');
const DONE_FILE = path.join(HOME, 'youtube-uploaded.json');
const OAUTH = process.env.GOOGLE_OAUTH_BASE || 'https://oauth2.googleapis.com';
const UPLOAD = process.env.YOUTUBE_UPLOAD_BASE || 'https://www.googleapis.com/upload/youtube/v3';
const SCOPE = 'https://www.googleapis.com/auth/youtube.upload';

const readJSON = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback);

function client() {
  const id = process.env.YOUTUBE_CLIENT_ID;
  const secret = process.env.YOUTUBE_CLIENT_SECRET;
  if (!id || !secret) throw new Error('اضبط YOUTUBE_CLIENT_ID و YOUTUBE_CLIENT_SECRET');
  return {client_id: id, client_secret: secret};
}

async function token(params) {
  const res = await fetch(`${OAUTH}/token`, {method: 'POST', body: new URLSearchParams({...client(), ...params})});
  const j = await res.json();
  if (!res.ok) throw new Error(`OAuth: ${j.error_description || j.error || res.status}`);
  return j;
}

async function auth() {
  client();
  const state = crypto.randomBytes(16).toString('hex');
  const verifier = crypto.randomBytes(32).toString('base64url');
  let redirect;
  const code = await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, redirect);
      if (url.searchParams.get('state') !== state) { res.writeHead(400); return res.end(); }
      res.end('OK - you can close this tab');
      server.close();
      url.searchParams.get('code') ? resolve(url.searchParams.get('code')) : reject(new Error('رُفض الإذن'));
    });
    server.listen(0, '127.0.0.1', () => {
      redirect = `http://127.0.0.1:${server.address().port}`;
      const q = new URLSearchParams({
        client_id: client().client_id, redirect_uri: redirect, response_type: 'code', scope: SCOPE,
        access_type: 'offline', prompt: 'consent', state,
        code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
      });
      console.log(`افتح هذا الرابط في متصفحك:\nhttps://accounts.google.com/o/oauth2/v2/auth?${q}`);
    });
  });
  const t = await token({grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier});
  fs.writeFileSync(TOKEN_FILE, JSON.stringify({refresh_token: t.refresh_token}), {mode: 0o600});
  console.log('✔ تم الربط');
}

// مواعيد متباعدة. يُشترط تحديد المنطقة الزمنية حتى لا يُنشر الفيديو في وقت خاطئ
function schedule(start, everyHours, count, now = Date.now()) {
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(String(start))) throw new Error('--start يحتاج منطقة زمنية، مثال: 2027-01-02T18:00:00+01:00');
  const t0 = Date.parse(start);
  if (!(t0 > now)) throw new Error('--start يجب أن يكون وقتاً صحيحاً في المستقبل');
  if (!(everyHours > 0)) throw new Error('--every-hours يجب أن يكون أكبر من صفر');
  return Array.from({length: count}, (_, i) => new Date(t0 + i * everyHours * 3600e3).toISOString());
}

// صورة طلب الرفع من ملف SEO الذي يصنعه make.js
function metadata(seo, fileName, publishAt) {
  const y = (seo && seo.youtube) || {};
  const clean = (s) => String(s || '').replace(/[<>]/g, '');
  const tags = [];
  let size = 0;
  for (const t of y.tags || []) {
    size += t.length + 3;
    if (size > 480) break;
    tags.push(clean(t));
  }
  return {
    snippet: {title: clean(y.title || fileName.replace(/\.mp4$/, '')).slice(0, 100), description: clean(y.description).slice(0, 4900), tags, categoryId: '22'},
    status: {privacyStatus: 'private', selfDeclaredMadeForKids: false, ...(publishAt ? {publishAt} : {})},
  };
}

async function upload(file, meta, accessToken) {
  const size = fs.statSync(file).size;
  const init = await fetch(`${UPLOAD}/videos?uploadType=resumable&part=snippet,status`, {
    method: 'POST',
    headers: {Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(size)},
    body: JSON.stringify(meta),
  });
  if (!init.ok) throw new Error(`فشل بدء الرفع: HTTP ${init.status} ${await init.text()}`);
  const res = await fetch(init.headers.get('location'), {method: 'PUT', headers: {'Content-Type': 'video/mp4'}, body: fs.readFileSync(file)});
  if (!res.ok) throw new Error(`فشل الرفع: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

function findSeo(video) {
  const name = path.basename(video).replace(/\.mp4$/, '_seo.json');
  return readJSON(path.join(path.dirname(video), '..', 'seo', name), null);
}

async function main(argv) {
  const [cmd, ...rest] = argv;
  if (cmd === 'auth') return auth();
  if (cmd !== 'schedule') throw new Error('الأوامر: auth | schedule');
  const o = {};
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--dry') o.dry = true;
    else if (rest[i].startsWith('--')) o[rest[i].slice(2)] = rest[++i];
  }
  const done = readJSON(DONE_FILE, {});
  let files = o.file ? [o.file] : fs.readdirSync(o.dir || path.join(HOME, 'out', 'reels')).filter((f) => f.endsWith('.mp4')).sort().map((f) => path.join(o.dir || path.join(HOME, 'out', 'reels'), f));
  files = files.filter((f) => !done[path.basename(f)]); // لا نرفع الفيديو مرتين
  if (!files.length) return console.log('لا جديد للرفع');
  const times = schedule(o.start, parseFloat(o['every-hours'] || 24), files.length);
  if (o.dry) return files.forEach((f, i) => console.log(times[i], '←', metadata(findSeo(f), path.basename(f)).snippet.title));
  const saved = readJSON(TOKEN_FILE, null);
  if (!saved) throw new Error('شغّل أولاً: node youtube.js auth');
  for (let i = 0; i < files.length; i++) {
    const {access_token} = await token({grant_type: 'refresh_token', refresh_token: saved.refresh_token});
    const video = await upload(files[i], metadata(findSeo(files[i]), path.basename(files[i]), times[i]), access_token);
    done[path.basename(files[i])] = {id: video.id, publishAt: times[i]};
    fs.writeFileSync(DONE_FILE, JSON.stringify(done, null, 2));
    console.log(`✔ ${video.id} — موعد النشر ${times[i]}`);
  }
}

module.exports = {schedule, metadata, main};
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error('✖', e.message); process.exit(1); });
