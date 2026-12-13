# نوایان 🎵

> قبلاً RhythmForge نام داشت.

یک بازی ریتمیک کاملاً در مرورگر با قابلیت ساخت مرحله.

## ویژگی‌ها
- 🎹 **انجین ساخت مرحله**: موسیقی را پلی کن و با کیبورد (Q W E R) نوت بذار.
- 🎮 **بازی ریتمیک**: دایره‌ها از بالا میان و باید در خط پایین دقیق بزنی.
- 🎨 **UI نئونی ریتمیک**: پس‌زمینه با BPM آهنگ پالس می‌زند.
- 📱 **موبایل‌فرندلی**: لمسی + کیبورد + responsive.
- 💾 **ذخیره محلی**: مراحل و رکوردها در `localStorage`.
- 📥 **Export / Import مرحله** به صورت JSON.

## اجرا (لوکال)
چون از `fetch` روی dataURL و Web Audio استفاده می‌شود، بهتر است روی یک سرور استاتیک باز کنی:

```bash
# با پایتون
python -m http.server 8080
# یا npx serve
npx serve .
```
سپس `http://localhost:8080` را باز کن.

## هاست روی سایت
پروژه هیچ build-step ندارد. تمام فایل‌ها را در هر هاست استاتیک آپلود کن:
- GitHub Pages
- Netlify (drag & drop)
- Vercel / Cloudflare Pages

## انتشار نسخه با مراحل از پیش ساخته
اگر می‌خواهی نسخه‌ای منتشر کنی که مراحل تو از قبل داخلش باشد:

1. در صفحه **مراحل**، دکمه 📦 (انتشار) را بزن.
2. فایل `builtin.js` دانلود می‌شود.
3. آن را در پوشه `js/` کنار بقیه فایل‌ها بگذار (فایل خالی موجود را جایگزین کن).
4. پروژه را هاست کن یا با Capacitor به APK تبدیل کن.

از این پس، هر بار کاربر بازی را باز کند، اگر مرحله‌ای با آن نام قبلاً ذخیره نشده باشد، به‌طور خودکار با صدا و نوت‌ها اضافه می‌شود.

> 💡 صدا داخل `builtin.js` به صورت Base64 است. فایل ممکن است بزرگ شود (چند مگابایت به ازای هر آهنگ)، ولی چون به صورت فایل JS است، محدودیت localStorage ندارد.

## محدودیت حجم فایل صوتی
نسخه جدید از **IndexedDB** برای ذخیره صدای مراحل استفاده می‌کند. به این ترتیب:
- محدودیت ۵ مگابایتی `localStorage` برداشته شد.
- آهنگ‌های چند ده مگابایتی هم قابل ذخیره هستند (تا سقف فضای دیسک مرورگر).
- `localStorage` فقط متادیتای سبک (نام، BPM، نوت‌ها) را نگه می‌دارد.

## ساخت آیکون‌های PWA (یک بار)
قبل از آپلود در PWABuilder:
1. در سایت، آدرس **`/icons/generate.html`** را باز کن.
2. روی هر ۴ دکمه «دانلود» کلیک کن:
   - `icon-192.png`
   - `icon-512.png`
   - `icon-maskable-192.png`
   - `icon-maskable-512.png`
3. همه را در پوشه `icons/` بگذار.
4. پروژه را دوباره در Netlify آپلود کن.

بدون این مرحله، PWABuilder مانیفست را رد می‌کند چون فایل‌های PNG وجود ندارند.

## تبدیل به APK

### روش ۱: Capacitor (توصیه شده)
```bash
npm init -y
npm i @capacitor/core @capacitor/cli @capacitor/android
npx cap init RhythmForge com.example.rhythmforge --web-dir=.
npx cap add android
npx cap sync
npx cap open android
```
سپس در Android Studio → Build APK.

### روش ۲: PWA (سریع‌ترین)
پروژه را روی یک HTTPS هاست کن، سپس با **PWABuilder** آن را به APK تبدیل کن:
https://www.pwabuilder.com

### روش ۳: WebView Wrapper
یک اپ اندروید ساده با `WebView` که `file:///android_asset/index.html` را لود کند.

## ساختار فایل‌ها
```
index.html
css/style.css
js/audio.js    ← Web Audio + دقت بالا در playback
js/storage.js  ← localStorage + import/export
js/ui.js       ← ناوبری صفحه، toast، pulse
js/engine.js   ← ادیتور نوت
js/game.js     ← منطق بازی
js/main.js     ← bootstrap
```

## نکته مهم درباره ذخیره صدا
فایل موسیقی به صورت Base64 در `localStorage` ذخیره می‌شود. `localStorage` معمولاً حدود ۵ مگابایت است. **آهنگ‌های کوتاه (< ۲ دقیقه) یا با bitrate پایین** توصیه می‌شود. برای فایل‌های بزرگ‌تر، از Export/Import JSON روی سرور خودت استفاده کن.

## کلیدهای بازی
| ستون | کلید |
|---|---|
| ۱ | Q |
| ۲ | W |
| ۳ | E |
| ۴ | R |
| ۵ | T |
| ۶ | Y |

## دقت
- Perfect: ±۳۰ms → ۱۰۰ امتیاز
- Good: ±۷۰ms → ۵۰ امتیاز
- Miss: از دست دادن → ریست combo
- کمی پس از ۱۲۰ms → Miss خودکار

## لایسنس
MIT — آزاد برای استفاده شخصی و تجاری.
