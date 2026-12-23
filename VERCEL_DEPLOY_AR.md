# رفع ثابت (THABIT v4.0) على Vercel — نسخة سريعة ومنقحة وجاهزة

هذه النسخة مُحسّنة بالكامل للرفع المباشر على **Vercel**:
- **`public/`**: نسخة الإنتاج النهائية فقط (**~17.5 MB** بعد إزالة ملفات التصحيح والمحركات غير المستخدمة) وتعمل بدون أي طلبات خارجية (الخط العربي `IBM Plex Sans Arabic` و`Mono` و`CanvasKit` جميعها مضمّنة محلياً!).
- **`api/v1/`**: دوال **Vercel Serverless** جاهزة لمسارات `/v1/health`، `/v1/generation-jobs`، `/v1/assets/source-upload`، `/v1/device-capability/reference`، و`/v1/models/[id]/convert`.
- **`vercel.json`**: يضبط **HTTPS** و**CSP** و**`Permissions-Policy: camera=(self), xr-spatial-tracking=(self)`** وأنواع **MIME** الدقيقة لملفات `.glb` و`.gltf` و`.usdz` و`.wasm` وتخزين **CDN `immutable`** فائق السرعة مع ضغط **Brotli** التلقائي من Vercel!

---

## طريقة الرفع (اختر الأسهل لك)

### الطريقة 1: عبر Vercel CLI (الأسرع — 30 ثانية)
افتح PowerShell داخل مجلد `C:\Users\Rawabi\Desktop\THABIT_Vercel` ونفّذ:
```powershell
npm i -g vercel
vercel login
vercel --prod
```
- عند السؤال عن الإعدادات اضغط `Enter` لقبول `vercel.json` تلقائياً (لا يحتاج Framework Preset أو Build Command لأن الملفات مبنية مسبقاً في `public/`).

### الطريقة 2: عبر موقع Vercel + GitHub
1. ارفع محتويات مجلد **`THABIT_Vercel`** (أو فك ضغط **`THABIT_Vercel.zip`**) إلى مستودع GitHub جديد.
2. افتح https://vercel.com/new واستورد المستودع.
3. تأكد أن **Framework Preset = `Other`** وأن **Output Directory = `public`** (يُقرأ تلقائياً من `vercel.json`).
4. اضغط **Deploy**!

---

## تفعيل التوليد الحقيقي من الصور (اختياري)
1. من لوحة تحكم المشروع في Vercel: **Settings → Environment Variables**.
2. أضف المتغير `MESHY_API_KEY` بقيمته الحقيقية (للخادم فقط — لا يظهر أبداً في المتصفح).
3. نفّذ **Redeploy**، وعندها ستتحول حالة المزوّد تلقائياً من `غير مُعد` إلى `متصل`!

---

## الميزة الكبرى بعد الرفع على Vercel
ستحصل تلقائياً على رابط **`https://your-project.vercel.app`** — وهو رابط آمن معتمد يتيح لك فتح التطبيق مباشرة على **هاتف Android + Chrome (ARCore)** لتجربة جلسة **`WebXR immersive-ar`** وتثبيت المراسي المكانية الحقيقية (`XRAnchor`) في غرفتك بدون إعداد شهادات SSL يدوية!
