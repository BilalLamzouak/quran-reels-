// تحسين توقيت الكلمات التقريبي: إما بتجنّب الوقفات الصامتة، أو بمحاذاة آلية (Whisper)
const {spawnSync} = require('child_process');
const fs = require('fs');
const path = require('path');

const letters = (s) => s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/g, '').length + 1;

function parseSilences(stderr) {
  const out = [];
  let start = null;
  for (const m of stderr.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    if (m[1] === 'start') start = Math.max(0, parseFloat(m[2]));
    else if (start !== null) { out.push([start, parseFloat(m[2])]); start = null; }
  }
  if (start !== null) out.push([start, Infinity]);
  return out;
}

function detectSilences(audio) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', audio, '-af', 'silencedetect=noise=-35dB:d=0.25', '-f', 'null', '-'], {encoding: 'utf8'});
  if (r.status !== 0) throw new Error('فشل كشف الصمت');
  return parseSilences(r.stderr);
}

// أجزاء الكلام داخل المجال [start, end]
function speechIntervals(start, end, silences) {
  const out = [];
  let t = start;
  for (const [a, b] of silences) {
    if (b <= t || a >= end) continue;
    if (a > t) out.push([t, a]);
    t = Math.min(end, b);
  }
  if (t < end) out.push([t, end]);
  return out.length ? out : [[start, end]];
}

// توزيع الكلمات على زمن الكلام فقط بالتناسب مع طولها
function distribute(words, intervals) {
  const total = intervals.reduce((s, [a, b]) => s + (b - a), 0);
  const weights = words.map((w) => letters(w.text));
  const sum = weights.reduce((a, b) => a + b, 0);
  // يحوّل موضعاً في "زمن الكلام" إلى الزمن الحقيقي
  const at = (x, isEnd) => {
    let acc = 0;
    for (const [a, b] of intervals) {
      const len = b - a;
      if (x < acc + len - 1e-9 || (isEnd && x <= acc + len + 1e-9)) return a + (x - acc);
      acc += len;
    }
    return intervals[intervals.length - 1][1];
  };
  let acc = 0;
  return words.map((w, i) => {
    const d = (weights[i] / sum) * total;
    const r = {text: w.text, start: at(acc, false), end: at(acc + d, true)};
    acc += d;
    return r;
  });
}

function alignByPauses(verses, audio) {
  const silences = detectSilences(audio);
  for (const v of verses) if (v.approx) v.words = distribute(v.words, speechIntervals(v.start, v.end, silences));
}

function alignByWhisper(verses, audio, workDir, python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')) {
  const input = path.join(workDir, 'align-in.json');
  const output = path.join(workDir, 'align-out.json');
  fs.writeFileSync(input, JSON.stringify({audio, verses: verses.map((v) => ({start: v.start, end: v.end, words: v.words.map((w) => w.text)}))}));
  const r = spawnSync(python, [path.join(__dirname, '..', 'align.py'), input, output], {encoding: 'utf8', stdio: ['ignore', 'inherit', 'pipe']});
  if (r.status !== 0) throw new Error((r.stderr || r.error?.message || 'تعذر تشغيل Python').trim().split('\n').pop());
  const result = JSON.parse(fs.readFileSync(output, 'utf8'));
  verses.forEach((v, i) => {
    const times = result[i];
    if (!times || times.length !== v.words.length) return; // نُبقي التوقيت السابق عند عدم التطابق
    v.words = v.words.map((w, k) => ({text: w.text, start: times[k][0], end: times[k][1]}));
    v.approx = false;
  });
}

module.exports = {letters, parseSilences, speechIntervals, distribute, alignByPauses, alignByWhisper};
