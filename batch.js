#!/usr/bin/env node
/*
 * batch.js — إنتاج عدة فيديوهات متتالية: node batch.js jobs.json
 * الملف: {"defaults": {"reciter": "alafasy"}, "jobs": [{"surah": 112, "from": 1, "to": 4}, {"curated": "kursi"}]}
 * كل مفتاح هو اسم خيار من خيارات make.js. يُكتب التقرير في batch-report.json
 */
const fs = require('fs');
const path = require('path');
const {spawn} = require('child_process');

function toArgs(job) {
  const args = [];
  for (const [k, v] of Object.entries(job)) {
    if (!/^[a-z][a-z0-9-]*$/i.test(k)) throw new Error(`اسم خيار غير صالح: ${k}`);
    if (v === false || v === null || v === undefined || v === '') continue;
    args.push(`--${k}`);
    if (v !== true) args.push(String(v));
  }
  return args;
}

function loadJobs(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const jobs = Array.isArray(data) ? data : data.jobs;
  if (!Array.isArray(jobs) || !jobs.length) throw new Error('لا توجد مهام في الملف');
  return jobs.map((j) => {
    const job = {...(data.defaults || {}), ...j};
    if (!job.curated && !job.surah) throw new Error('كل مهمة تحتاج surah أو curated');
    return job;
  });
}

function runOne(job) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(__dirname, 'make.js'), ...toArgs(job)], {env: {...process.env, ELECTRON_RUN_AS_NODE: '1'}});
    let log = '';
    const add = (stream) => (d) => { log += d; stream.write(d); };
    child.stdout.on('data', add(process.stdout));
    child.stderr.on('data', add(process.stderr));
    child.on('close', (code) => {
      const m = log.match(/تم:\s*(.+?\.mp4)/);
      resolve({job, ok: code === 0, file: m ? m[1].trim() : null, error: code === 0 ? null : (log.match(/✖.*/g) || [`exit ${code}`]).pop()});
    });
  });
}

async function main(file) {
  if (!file) throw new Error('الاستخدام: node batch.js jobs.json');
  const jobs = loadJobs(file);
  const results = [];
  for (let i = 0; i < jobs.length; i++) {
    console.log(`\n=== ${i + 1}/${jobs.length} ===`);
    results.push(await runOne(jobs[i])); // فشل مهمة لا يوقف الباقي
    fs.writeFileSync('batch-report.json', JSON.stringify(results, null, 2));
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\nنجح ${results.length - failed} من ${results.length}. التقرير: batch-report.json`);
  if (failed) process.exitCode = 1;
}

module.exports = {toArgs, loadJobs};
if (require.main === module) main(process.argv[2]).catch((e) => { console.error('✖', e.message); process.exit(1); });
