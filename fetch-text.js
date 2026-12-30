#!/usr/bin/env node
/*
 * fetch-text.js — الخطوة 1: اختر السورة والآيات والقارئ بالأرقام، فيحفظ نص الآيات في verses.txt
 * تشغيل تفاعلي:   node fetch-text.js
 * أو مباشرة:      node fetch-text.js --surah 2 --from 28 --to 30 --reciter 1
 * ثم أرسل ملف verses.txt إلى Claude ليخطط المشاهد ويعطيك أمر التصيير.
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const {spawnSync} = require('child_process');

const API = process.env.QURAN_API || 'https://api.quran.com/api/v4';
const RECITERS = [
  'alafasy', 'husary', 'sudais', 'minshawi', 'abdulbasit', 'shatri', 'rifai',
  'dussary', 'shuraym', 'muaiqly', 'qatami', 'ghamdi', 'ajmi', 'fares', 'jaber', 'ayyoub', 'juhaynee', 'abdulbasit_mujawwad'
];
const RECITER_NAMES = [
  'مشاري العفاسي', 'محمود خليل الحصري', 'عبدالرحمن السديس', 'محمد صديق المنشاوي', 'عبدالباسط عبدالصمد (مرتل)', 'أبو بكر الشاطري', 'هاني الرفاعي',
  'ياسر الدوسري', 'سعود الشريم', 'ماهر المعيقلي', 'ناصر القطامي', 'سعد الغامدي', 'أحمد العجمي', 'فارس عباد', 'علي جابر', 'محمد أيوب', 'عبدالله الجهني', 'عبدالباسط عبدالصمد (مجود)'
];

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const k = argv[i].slice(2);
    const n = argv[i + 1];
    if (n === undefined || n.startsWith('--')) o[k] = true; else { o[k] = n; i++; }
  }
  return o;
}

const rl = readline.createInterface({input: process.stdin, output: process.stdout});
const queue = [];
const waiters = [];
rl.on('line', (l) => (waiters.length ? waiters.shift()(l.trim()) : queue.push(l.trim())));
const ask = (q) => {
  process.stdout.write(q);
  return queue.length ? Promise.resolve(queue.shift()) : new Promise((r) => waiters.push(r));
};

async function getJSON(url) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) { last = e; await new Promise((r) => setTimeout(r, 800 * (i + 1))); }
  }
  throw new Error(`تعذر الاتصال بـ ${url} (${last.message}). تأكد من الإنترنت وحاول مرة أخرى.`);
}

(async () => {
  const o = parseArgs(process.argv.slice(2));
  let surah = parseInt(o.surah, 10);
  let from = parseInt(o.from, 10);
  let to = parseInt(o.to || o.from, 10);
  let rec = parseInt(o.reciter, 10);

  if (!surah) surah = parseInt(await ask('رقم السورة (1-114): '), 10);
  if (!(surah >= 1 && surah <= 114)) throw new Error('رقم سورة غير صحيح');
  const ch = (await getJSON(`${API}/chapters/${surah}?language=ar`)).chapter;
  if (!from) { console.log(`سورة ${ch.name_arabic} فيها ${ch.verses_count} آية`); from = parseInt(await ask('من الآية رقم: '), 10); }
  if (!o.to && !o.from) to = parseInt(await ask('إلى الآية رقم (نفس الرقم لآية واحدة): '), 10) || from;
  if (!(from >= 1 && to >= from && to <= ch.verses_count)) throw new Error(`نطاق غير صحيح. السورة فيها ${ch.verses_count} آية`);
  if (!rec) {
    console.log('\nالقرّاء:');
    RECITER_NAMES.forEach((n, i) => console.log(`  ${i + 1}) ${n}`));
    rec = parseInt(await ask('رقم القارئ (افتراضي 1): '), 10) || 1;
  }
  if (!(rec >= 1 && rec <= RECITERS.length)) throw new Error('رقم قارئ غير صحيح');
  rl.close();

  const out = [];
  for (let page = Math.ceil(from / 50); page <= Math.ceil(to / 50); page++) {
    const j = await getJSON(`${API}/verses/by_chapter/${surah}?fields=text_uthmani&words=false&per_page=50&page=${page}`);
    for (const v of j.verses) if (v.verse_number >= from && v.verse_number <= to) out.push(v);
  }
  out.sort((a, b) => a.verse_number - b.verse_number);
  if (out.length !== to - from + 1) throw new Error('عدد الآيات المستلمة لا يطابق المطلوب');

  const lines = [
    `سورة ${ch.name_arabic} | الآيات ${from}–${to} | القارئ ${rec}: ${RECITER_NAMES[rec - 1]}`,
    `SURAH=${surah} FROM=${from} TO=${to} RECITER=${rec} (${RECITERS[rec - 1]})`,
    '',
    ...out.map((v) => `[${surah}:${v.verse_number}] ${v.text_uthmani}`),
    '',
    `الأمر الأولي (قبل تحديد المشاهد):`,
    `node make.js --surah ${surah} --from ${from} --to ${to} --reciter ${rec} --handle "@your_handle"`,
  ];
  const file = path.resolve('verses.txt');
  fs.writeFileSync(file, '﻿' + lines.join('\n') + '\n', 'utf8');
  console.log('\n' + lines.slice(0, 3 + out.length).join('\n'));
  console.log(`\nتم حفظ النص في: ${file}`);

  if (o['text-only']) {
    console.log('تخطيت تنزيل الصوت (--text-only).');
  } else {
    console.log('\nتنزيل الصوت وتوقيت الكلمات…');
    const r = spawnSync(process.execPath, [path.join(__dirname, 'make.js'), '--surah', String(surah), '--from', String(from), '--to', String(to), '--reciter', String(rec), '--dry'], {stdio: 'inherit'});
    if (r.status === 0) console.log('\n✔ تم تنزيل الصوت. سيُستخدم تلقائياً عند التصيير دون إعادة تنزيل.');
    else console.log('\n⚠ فشل تنزيل الصوت. يمكنك المتابعة، وسيحاول make.js جلبه عند التصيير.');
  }
  console.log('\nأرسل verses.txt إلى Claude ليخطط المشاهد.');
})().catch((e) => { console.error('✖', e.message); process.exit(1); });
