<div align="center">

<img src="icon.png" width="120" alt="Wameed">

# وميض — Quran Reels

**اصنع فيديو تلاوة قرآنية بتزامن الكلمات، جاهزاً للنشر، من واجهة بسيطة.**

Automated Quran recitation videos (9:16 & 16:9) built with Remotion and FFmpeg.

[البدء السريع](#البدء-السريع) • [المميزات](#المميزات) • [سطر الأوامر](#سطر-الأوامر) • [النشر على YouTube](#النشر-المجدول-على-youtube) • [حل المشاكل](#حل-المشاكل)

</div>

---

## المميزات

| | |
|---|---|
| 🎙️ **التلاوة** | 18 قارئاً مدمجاً، وقرّاء Quran.com الإضافيون، مع البسملة (صوتاً أو كتابة) |
| ✨ **النص** | خط Amiri Quran، تظليل الكلمة المقروءة، وتقسيم الآيات الطويلة إلى صفحات |
| 🎨 **المظهر** | 8 قوالب لونية، خلفيات مولَّدة أو فيديو من جهازك أو من Pexels، وموجة تتحرك مع الصوت |
| 🌍 **الترجمة** | English, Français, Español, Deutsch, Türkçe, Indonesia, Русский, اردو, বাংলা |
| 👁️ **المعاينة** | معاينة حية للفيديو وسماع التلاوة قبل التصيير |
| 📦 **الإنتاج** | دفعة فيديوهات متتالية، صور غلاف، ونصوص SEO لكل منصة |
| 📅 **النشر** | رفع وجدولة على YouTube |

## البدء السريع

**المتطلبات:** [Node.js](https://nodejs.org) 18 أو أحدث، وFFmpeg، واتصال بالإنترنت.

| النظام | تثبيت FFmpeg |
|---|---|
| Ubuntu / Mint | `sudo apt install -y ffmpeg` |
| macOS | `brew install ffmpeg` |
| Windows | `winget install -e --id Gyan.FFmpeg` |

```bash
git clone https://github.com/BilalLamzouak/quran-reels-.git
cd quran-reels-
npm install
npm run ui
```

افتح `http://localhost:3777`، ثم:

1. اختر السورة والآيات والقارئ (أو آية من "آيات مختارة").
2. اضبط القالب والخلفية، واضغط **معاينة حية**.
3. اضغط **اصنع الفيديو**. تجده في مجلد `out/`.

> أول تصيير أبطأ، لأن Remotion قد ينزّل متصفحاً للتصيير.

### طرق تشغيل أخرى

| الطريقة | الأمر |
|---|---|
| تطبيق سطح المكتب | `npm run app` (على Linux: `npm run app:linux`) |
| إضافته إلى قائمة Linux Mint | `./install-linux.sh` |
| Windows بنقرتين | `start-ui.bat` |

## سطر الأوامر

```bash
# ريلز عمودي
node make.js --surah 86 --from 1 --to 3 --reciter alafasy --handle "@your_handle"

# آية مختارة بقالب وخلفية
node make.js --curated kursi --reciter dussary --theme emerald --scenes aurora

# فيديو أفقي طويل لـ YouTube
node make.js --surah 67 --from 1 --to 30 --long

# ترجمة ومعاينة سريعة بنصف الدقة
node make.js --surah 112 --from 1 --to 4 --translation en --preview
```

<details>
<summary><b>كل الخيارات</b></summary>

| الخيار | القيم |
|---|---|
| `--surah` `--from` `--to` | رقم السورة ونطاق الآيات |
| `--curated` | `kursi`, `baqarah_end`, `hashr`, `dhuha`, `sharh`, `zumar`, `ibadi`, `rad`, `rahman`, `mulk`, `ikhlas`, `falaq`, `nas`, `tin`, `qadr`, `kawthar` |
| `--reciter` | `alafasy`, `husary`, `sudais`, `minshawi`, `abdulbasit`, `abdulbasit_mujawwad`, `shatri`, `rifai`, `dussary`, `shuraym`, `muaiqly`, `qatami`, `ghamdi`, `ajmi`, `fares`, `jaber`, `ayyoub`, `juhaynee` |
| `--reciter-id` | رقم قارئ من Quran.com (اعرضها بـ `--list-reciters`) |
| `--basmalah` | `audio` \| `text` \| `none` (معطلة في سورة التوبة) |
| `--theme` | `gold` \| `emerald` \| `midnight` \| `minimal` \| `rose` \| `sand` \| `violet` \| `teal` |
| `--scenes` | `stars` \| `aurora` \| `geometric` \| `black` \| مسار ملف أو مجلد \| عبارات Pexels مفصولة بـ `\|` |
| `--text-effect` | `glow` \| `box` \| `subtle` |
| `--text-pos` | `center` \| `top` \| `bottom` |
| `--align` | `pauses` (افتراضي) \| `whisper` \| `none` |
| `--ambient` | `none` \| `rain` \| `sea` \| `breeze` |
| `--translation` | `none` \| `en` `fr` `es` `de` `tr` `id` `ru` `ur` `bn` \| رقم ترجمة |
| `--handle` `--outro-text` | معرّف الحساب ونص الخاتمة |
| `--long` | أفقي 16:9 |
| `--no-waveform` | دون موجة صوتية |
| `--preview` | نصف الدقة |
| `--dry` | تجهيز الملفات دون تصيير |
| `--outdir` | مجلد الفيديو |
| `--browser` | مسار Chrome عند الحاجة |

</details>

## الإنتاج بالدفعة

```bash
cp jobs.example.json jobs.json   # عدّل المهام
npm run batch jobs.json
```

فشل مهمة لا يوقف البقية، والنتيجة في `batch-report.json`.

## تزامن الكلمات

بعض التلاوات لا توفر توقيتاً لكل كلمة، فيُقدَّر التوقيت مع مراعاة وقفات القارئ. لمحاذاة آلية (اختيارية، تنزّل نموذج Whisper):

```bash
pip install stable-ts
node make.js --surah 36 --from 1 --to 5 --reciter ghamdi --align whisper
```

## النشر المجدول على YouTube

1. في Google Cloud فعّل **YouTube Data API v3**، وأنشئ OAuth Client من نوع *Desktop app*.
2. اربط حسابك مرة واحدة:

```bash
export YOUTUBE_CLIENT_ID="..."
export YOUTUBE_CLIENT_SECRET="..."
npm run youtube auth
```

3. جرّب بـ `--dry`، ثم احذفه للرفع الفعلي (غيّر التاريخ إلى موعد قادم):

```bash
node youtube.js schedule --dir out/reels --start 2027-01-02T18:00:00+01:00 --every-hours 24 --dry
```

> ⚠️ الفيديوهات المرفوعة من مشروع API غير مدقَّق تبقى **خاصة** ولن تُنشر في موعدها. راجع [توثيق Google](https://developers.google.com/youtube/v3/docs/videos/insert).

## الإعدادات

متغيرات بيئة اختيارية (تُضبط في الطرفية، فملف `.env` لا يُقرأ تلقائياً):

| المتغير | وظيفته |
|---|---|
| `QURAN_VIDEOS_DIR` | مجلد الإخراج (افتراضياً `./out`) |
| `PEXELS_API_KEY` | [مفتاح مجاني](https://www.pexels.com/api/) لجلب الخلفيات |
| `PORT` | منفذ الواجهة (3777) |
| `BROWSER_EXECUTABLE` | مسار Chrome |
| `WHISPER_MODEL` | نموذج المحاذاة (`small`) |

```text
out/
├── reels/    # فيديوهات 9:16
├── long/     # فيديوهات 16:9
├── covers/   # صور الغلاف
└── seo/      # العناوين والأوصاف (JSON)
```

## حل المشاكل

| المشكلة | الحل |
|---|---|
| `Could not read package.json` أو `not a git repository` | ادخل إلى مجلد المشروع: `cd quran-reels-` |
| خطأ `ffmpeg` أو `ffprobe` | ثبّت FFmpeg من الجدول أعلاه |
| المنفذ 3777 مشغول | `PORT=4000 npm run ui` |
| فشل تنزيل متصفح التصيير | استعمل `--browser /usr/bin/google-chrome` |
| بيانات قديمة أو ناقصة | أضف `--refetch` |

## للمطورين

```bash
npm test              # الاختبارات
npm run dist:linux    # أو dist:win / dist:mac على نظامه
```

| المسار | المحتوى |
|---|---|
| `make.js` | جلب النص والصوت والتصيير |
| `ui.js`, `ui.html` | الواجهة المحلية |
| `src/` | تصميم الفيديو (Remotion) |
| `lib/` | القرّاء، القوالب، التقسيم، المحاذاة |

## التراخيص

الكود برخصة [MIT](LICENSE). تحقق قبل النشر من حقوق تسجيلات القرّاء ومصادر الفيديو، ومن [رخصة Remotion](https://www.remotion.dev/license). وراجع النص والتشكيل والتزامن في كل فيديو قبل نشره.
