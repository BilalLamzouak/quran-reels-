// تقسيم الآية الطويلة إلى صفحات، مع تفضيل القطع عند علامات الوقف
const WAQF = /[\u06D6-\u06DB]/;

function paginate(words, maxWords = 22) {
  const pages = [];
  let start = 0;
  while (words.length - start > maxWords) {
    const left = words.length - start;
    const count = Math.ceil(left / maxWords);
    const ideal = Math.ceil(left / count);
    const min = Math.max(1, Math.floor(ideal * 0.6));
    let cut = ideal;
    let best = Infinity;
    for (let n = min; n <= maxWords; n++) {
      if (WAQF.test(words[start + n - 1].text) && Math.abs(n - ideal) < best) { best = Math.abs(n - ideal); cut = n; }
    }
    pages.push(words.slice(start, start + cut));
    start += cut;
  }
  pages.push(words.slice(start));
  return pages;
}

// لكل صفحة زمن بداية ونهاية (نسبةً إلى الصوت)
function pagesOf(verse, maxWords) {
  const pages = paginate(verse.words, maxWords);
  return pages.map((words, i) => ({
    words,
    start: i === 0 ? verse.start : words[0].start,
    end: i === pages.length - 1 ? verse.end : pages[i + 1][0].start,
  }));
}

module.exports = {paginate, pagesOf};
