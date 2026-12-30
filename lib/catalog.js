// المصدر الوحيد للقرّاء ولغات الترجمة (يستعمله make.js و ui.js و fetch-text.js والواجهة)
const R = (key, ar, qid, folder) => ({key, ar, qid, folder});

// الترتيب مهم: رقم القارئ في سطر الأوامر هو موضعه هنا (يبدأ من 1)
const RECITER_LIST = [
  R('alafasy', 'مشاري راشد العفاسي', 7, 'Alafasy_128kbps'),
  R('husary', 'محمود خليل الحصري', 6, 'Husary_128kbps'),
  R('sudais', 'عبد الرحمن السديس', 3, 'Abdurrahmaan_As-Sudais_192kbps'),
  R('minshawi', 'محمد صديق المنشاوي', 9, 'Minshawy_Murattal_128kbps'),
  R('abdulbasit', 'عبد الباسط عبد الصمد (مرتّل)', 2, 'Abdul_Basit_Murattal_192kbps'),
  R('shatri', 'أبو بكر الشاطري', 4, 'Abu_Bakr_Ash-Shaatree_128kbps'),
  R('rifai', 'هاني الرفاعي', 5, 'Hani_Rifai_192kbps'),
  R('dussary', 'ياسر الدوسري', 97, 'Yasser_Ad-Dussary_128kbps'),
  R('shuraym', 'سعود الشريم', 10, 'Saood_ash-Shuraym_128kbps'),
  R('muaiqly', 'ماهر المعيقلي', null, 'MaherAlMuaiqly128kbps'),
  R('qatami', 'ناصر القطامي', null, 'Nasser_Alqatami_128kbps'),
  R('ghamdi', 'سعد الغامدي', null, 'Ghamadi_40kbps'),
  R('ajmi', 'أحمد العجمي', null, 'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net'),
  R('fares', 'فارس عباد', null, 'Fares_Abbad_64kbps'),
  R('jaber', 'علي جابر', null, 'Ali_Jaber_64kbps'),
  R('ayyoub', 'محمد أيوب', null, 'Muhammad_Ayyoub_128kbps'),
  R('juhaynee', 'عبدالله عواد الجهني', null, 'Abdullaah_3awwaad_Al-Juhaynee_128kbps'),
  R('abdulbasit_mujawwad', 'عبد الباسط عبد الصمد (مجوّد)', 1, 'Abdul_Basit_Mujawwad_128kbps'),
];

// أرقام الترجمات في Quran.com
const TRANSLATION_LIST = [
  {key: 'en', label: 'English', id: 20},
  {key: 'fr', label: 'Français', id: 136},
  {key: 'es', label: 'Español', id: 83},
  {key: 'de', label: 'Deutsch', id: 27},
  {key: 'tr', label: 'Türkçe', id: 77},
  {key: 'id', label: 'Bahasa Indonesia', id: 134},
  {key: 'ru', label: 'Русский', id: 45},
  {key: 'ur', label: 'اردو', id: 234},
  {key: 'bn', label: 'বাংলা', id: 161},
];

const BACKGROUNDS = [
  {key: 'stars', label: 'نجوم متلألئة'},
  {key: 'aurora', label: 'شفق متموّج'},
  {key: 'geometric', label: 'زخرفة هندسية'},
  {key: 'black', label: 'سوداء هادئة'},
];

module.exports = {
  RECITER_LIST,
  RECITER_KEYS: RECITER_LIST.map((r) => r.key),
  RECITERS: Object.fromEntries(RECITER_LIST.map((r) => [r.key, r])),
  TRANSLATION_LIST,
  TRANSLATIONS: {none: null, ...Object.fromEntries(TRANSLATION_LIST.map((t) => [t.key, t.id]))},
  BACKGROUNDS,
};
