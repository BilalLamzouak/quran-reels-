# Quran Reels (وميض) — Automated Quran Video Generator

أداة مفتوحة المصدر لصناعة فيديوهات التلاوات القرآنية القصيرة (**9:16 Reels / Shorts / TikTok**) والطويلة (**16:9 YouTube**) تلقائياً باستخدام **Remotion** و**FFmpeg** و**Quran.com API** (مع **EveryAyah** كبديل).

An open-source, cross-platform (**Windows / macOS / Linux**) automated Quran recitation video generator built with **Remotion** and **FFmpeg**.

---

## المميزات / Features

- **18+ قارئاً مدمجاً** (+ جميع قرّاء Quran.com عبر `--reciter-id` أو الواجهة)
- **تزامن كلمة بكلمة** باستخدام خط **Amiri Quran** العثماني مع تأثير `glow` / `box` / `subtle`
- **وضعان للفيديو:** عمودي `9:16` (1080×1920) لـ Reels/Shorts/TikTok، وأفقي `16:9` (1920×1080) لـ YouTube (`--long`)
- **8 قوالب لونية:** `gold`، `emerald`، `midnight`، `minimal`، `rose`، `sand`، `violet`، `teal`
- **موجة صوتية متفاعلة** + خيار صوت طبيعي خافت بالخلفية (`rain` / `sea` / `breeze`)
- **خيارات البسملة:** صوت وكتابة (`audio`)، أو كتابة فقط (`text`)، أو بدون (`none`) — مع تعطيل تلقائي في سورة التوبة
- **واجهة ويب محلية + تطبيق سطح مكتب (Electron):**
  - بحث ذكي عن الآيات + **25 آية/سورة مختارة** بنقرة واحدة
  - قائمة السور مع أرقامها ونوع النزول وعدد الآيات ومواضع الصفحات في المصحف
  - معاينة **النص القرآني العثماني** + حساب **مدة التلاوة** + **سماع الصوت قبل التصيير**
  - رفع خلفية فيديو/صورة بالسحب والإفلات أو استخدام لقطات **Pexels**
- **تخزين منظّم + SEO تلقائي لكل فيديو:**
  ```text
  out/   (أو المسار المحدد في QURAN_VIDEOS_DIR أو --outdir)
  ├── reels/    # فيديوهات 9:16
  ├── long/     # فيديوهات 16:9
  ├── covers/   # صور الغلاف (Thumbnails)
  └── seo/      # بيانات SEO جاهزة لـ YouTube وInstagram وTikTok بصيغة JSON
  ```
- **ترجمة اختيارية** تحت الآيات (`en` / `fr` أو أي رقم ترجمة من Quran.com)

---

## المتطلبات / Requirements

- **Node.js 18+** — [nodejs.org](https://nodejs.org)
- **FFmpeg** (مع `ffprobe`)

### تثبيت FFmpeg حسب نظام التشغيل
- **Windows:**
  ```powershell
  winget install -e --id Gyan.FFmpeg
  ```
- **macOS:**
  ```bash
  brew install ffmpeg
  ```
- **Linux (Ubuntu / Debian / Mint):**
  ```bash
  sudo apt update && sudo apt install -y ffmpeg
  ```

---

## التثبيت والتشغيل / Installation & Usage

```bash
git clone https://github.com/BilalLamzouak/quran-reels-.git
cd quran-reels-
npm install
```

### 1. الواجهة الرسومية في المتصفح (Web UI)
- **Windows:** انقر مرتين على `start-ui.bat`
- **Linux / macOS:**
  ```bash
  chmod +x start-ui.sh
  ./start-ui.sh
  ```
- أو مباشرة من أي نظام:
  ```bash
  npm run ui
  ```
ثم افتح المتصفح على `http://localhost:3777`.

### 2. تطبيق سطح المكتب (Electron)
- **Windows / macOS:** `npm run app`
- **Linux:** `npm run app:linux` (أو `./install-linux.sh` لإضافته لقائمة التطبيقات)

### 3. من سطر الأوامر (CLI)
```bash
# فيديو ريلز عمودي 9:16
node make.js --surah 86 --from 1 --to 3 --reciter alafasy --handle "@your_handle"

# آية مختارة مع البسملة الصوتية وصوت مطر خافت وقالب زمردي
node make.js --curated ikhlas --reciter dussary --basmalah audio --ambient rain --theme emerald

# فيديو طويل أفقي 16:9 لـ YouTube
node make.js --surah 67 --from 1 --to 30 --reciter alafasy --long

# مع ترجمة إنجليزية ومعاينة سريعة (720p)
node make.js --surah 112 --from 1 --to 4 --translation en --preview
```

### أهم الخيارات / CLI Flags

| الخيار | المعنى |
|---|---|
| `--curated` | آيات مختارة (`kursi`, `baqarah_end`, `hashr`, `dhuha`, `sharh`, `zumar`, `ibadi`, `rad`, `rahman`, `mulk`, `ikhlas`, `falaq`, `nas`, `tin`, `qadr`, `kawthar`) |
| `--surah` `--from` `--to` | رقم السورة ونطاق الآيات |
| `--long` | وضع الفيديو الطويل الأفقي `16:9` (بدون تحذير حد 90 ثانية) |
| `--reciter` | `alafasy`, `husary`, `sudais`, `minshawi`, `abdulbasit`, `abdulbasit_mujawwad`, `shatri`, `rifai`, `dussary`, `shuraym`, `muaiqly`, `qatami`, `ghamdi`, `ajmi`, `fares`, `jaber`, `ayyoub`, `juhaynee` |
| `--reciter-id` | رقم قارئ من Quran.com (`node make.js --list-reciters`) |
| `--basmalah` | `audio` (صوت وكتابة) \| `text` (كتابة فقط) \| `none` |
| `--theme` | `gold` \| `emerald` \| `midnight` \| `minimal` \| `rose` \| `sand` \| `violet` \| `teal` |
| `--text-effect` | `glow` \| `box` \| `subtle` |
| `--text-pos` | `center` \| `top` \| `bottom` |
| `--ambient` | `none` \| `rain` \| `sea` \| `breeze` |
| `--no-waveform` | تعطيل الموجة الصوتية |
| `--translation` | `none` \| `en` `fr` `es` `de` `tr` `id` `ru` `ur` `bn` \| رقم ترجمة Quran.com |
| `--scenes` | مسار فيديو/صورة أو مجلد، أو عبارات بحث Pexels مفصولة بـ `\|` |
| `--handle` / `--outro-text` | معرّف الحساب / نص الخاتمة |
| `--outdir` | مجلد الحفظ المخصص (أو عبر متغير البيئة `QURAN_VIDEOS_DIR`) |
| `--align` | `pauses` (افتراضي) \| `whisper` \| `none` لتوقيت الكلمات التقريبي |
| `--preview` | معاينة بنصف الدقة (720p) |
| `--dry` | تجهيز الملفات دون تصيير |
| `--browser` | مسار Chrome/Chromium إن لزم |

---

## خلفيات ومعاينة حية / Backgrounds & live preview

`--scenes stars|aurora|geometric|black`. في الواجهة زر **معاينة حية** يعرض الفيديو قبل التصيير. الآيات الطويلة تُقسَّم تلقائياً إلى صفحات.

## محاذاة آلية (اختيارية)

```bash
pip install stable-ts
node make.js --surah 2 --from 282 --reciter ghamdi --align whisper
```

## الإنتاج بالدفعة / Batch

```bash
cp jobs.example.json jobs.json
node batch.js jobs.json
```

## النشر المجدول على YouTube

1. أنشئ مشروعاً في Google Cloud وفعّل **YouTube Data API v3**، ثم أنشئ OAuth Client من نوع *Desktop app*.
2. اضبط `YOUTUBE_CLIENT_ID` و`YOUTUBE_CLIENT_SECRET` في بيئة الطرفية، ثم `node youtube.js auth`.
3. جرّب أولاً بـ `--dry`:

```bash
node youtube.js schedule --dir out/reels --start 2027-01-02T18:00:00+01:00 --every-hours 24 --dry
```

> **مهم:** الفيديوهات المرفوعة من مشروع API غير مدقَّق تبقى خاصة، ولن تُنشر في موعدها قبل اجتياز [تدقيق Google](https://developers.google.com/youtube/v3/docs/videos/insert).

## ملفات التثبيت / Installers

`npm run dist:linux` أو `dist:win` أو `dist:mac` (كلٌّ على نظامه) والناتج في `dist/`. يلزم وجود FFmpeg على جهاز المستخدم.

## الاختبارات / Tests

`npm test`

## ملاحظات مهمة / Important Notes

- **مجلد الإخراج:** افتراضياً تُحفظ المخرجات داخل `./out`، ويمكن تغييره عبر متغير البيئة `QURAN_VIDEOS_DIR` (انظر `.env.example`).
- **التراخيص:** تحقق من شروط استخدام تسجيلات القرّاء ومصادر الفيديو قبل النشر التجاري أو العام.
- **المراجعة:** راجع التزامن والتشكيل دائماً قبل النشر، خصوصاً في الآيات الطويلة.

---

## License

[MIT](LICENSE)
