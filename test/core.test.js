const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const {RECITER_LIST, TRANSLATIONS} = require('../lib/catalog');
const {paginate, pagesOf} = require('../lib/split');
const {parseSilences, speechIntervals, distribute} = require('../lib/align');
const {toArgs, loadJobs} = require('../batch');
const {schedule, metadata} = require('../youtube');

const words = (n) => Array.from({length: n}, (_, i) => ({text: `ك${i}`, start: i, end: i + 1}));

test('القرّاء: مفاتيح فريدة وأرقام سطر الأوامر ثابتة', () => {
  assert.equal(new Set(RECITER_LIST.map((r) => r.key)).size, RECITER_LIST.length);
  assert.equal(RECITER_LIST[0].key, 'alafasy');
  assert.equal(RECITER_LIST[17].key, 'abdulbasit_mujawwad');
  assert.ok(RECITER_LIST.every((r) => r.ar && r.folder));
  assert.equal(TRANSLATIONS.none, null);
});

test('التقسيم: لا تضيع أي كلمة ولا تتجاوز صفحة الحد', () => {
  for (let n = 1; n <= 200; n++) {
    const pages = paginate(words(n), 22);
    assert.deepEqual(pages.flat(), words(n));
    assert.ok(pages.every((p) => p.length >= 1 && p.length <= 22), `n=${n}`);
  }
});

test('التقسيم: يفضّل علامة الوقف', () => {
  const w = words(30);
  w[12].text += '\u06DA';
  assert.equal(paginate(w, 22)[0].length, 13);
});

test('الصفحات متصلة زمنياً', () => {
  const pages = pagesOf({words: words(60), start: 0, end: 61}, 22);
  assert.equal(pages[0].start, 0);
  assert.equal(pages.at(-1).end, 61);
  pages.slice(1).forEach((p, i) => assert.equal(p.start, pages[i].end));
});

test('المحاذاة: الكلمات لا تقع داخل الوقفة', () => {
  const silences = parseSilences('silence_start: 4\nsilence_end: 6 | x');
  const intervals = speechIntervals(0, 10, silences);
  assert.deepEqual(intervals, [[0, 4], [6, 10]]);
  const out = distribute([{text: 'اب'}, {text: 'جد'}], intervals);
  assert.deepEqual(out.map((w) => [w.start, w.end]), [[0, 4], [6, 10]]);
});

test('الدفعة: تحويل المهام إلى خيارات', () => {
  assert.deepEqual(toArgs({surah: 1, long: true, preview: false}), ['--surah', '1', '--long']);
  assert.throws(() => toArgs({'bad key': 1}));
  assert.equal(loadJobs(path.join(__dirname, '..', 'jobs.example.json')).length, 3);
});

test('الجدولة: تتطلب منطقة زمنية ووقتاً مستقبلياً', () => {
  assert.throws(() => schedule('2027-01-02T18:00:00', 24, 1, 0), /منطقة/);
  assert.throws(() => schedule('2020-01-01T00:00:00Z', 24, 1), /المستقبل/);
  assert.deepEqual(schedule('2027-01-02T18:00:00+01:00', 24, 2, 0), ['2027-01-02T17:00:00.000Z', '2027-01-03T17:00:00.000Z']);
});

test('YouTube: العنوان محدود والفيديو خاص حتى موعده', () => {
  const m = metadata({youtube: {title: 'ع'.repeat(150), tags: ['قرآن']}}, 'a.mp4', '2027-01-02T17:00:00.000Z');
  assert.equal(m.snippet.title.length, 100);
  assert.equal(m.status.privacyStatus, 'private');
  assert.equal(m.status.publishAt, '2027-01-02T17:00:00.000Z');
});

test('الخطوط المطلوبة موجودة', () => {
  for (const f of ['inter/files/inter-cyrillic-400-normal.woff2', 'inter/files/inter-latin-ext-400-normal.woff2', 'amiri-quran/files/amiri-quran-arabic-400-normal.woff2']) {
    assert.ok(fs.existsSync(require.resolve(`@fontsource/${f}`)));
  }
});
