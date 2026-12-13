# 🏗️ ساخت APK بدون Netlify (کاملاً آفلاین/محلی)

اگر Netlify مشکل دارد، سه راه جایگزین داری. **هیچ‌کدام به Netlify نیاز ندارند.**

---

## 🥇 راه ۱ — Capacitor (توصیه می‌شود، کاملاً محلی)

APK مستقیم روی کامپیوتر خودت ساخته می‌شود. هیچ سروری در کار نیست.

### پیش‌نیازها
1. **Node.js LTS** → [nodejs.org](https://nodejs.org) → نصب + ری‌استارت
2. **Android Studio** → [developer.android.com/studio](https://developer.android.com/studio)
   - موقع نصب Wizard پیش‌فرض را قبول کن
   - SDK را هم نصب می‌کند (چند گیگ)

### ساخت APK — فقط یک کلیک
روی فایل **`setup-capacitor.bat`** در ریشه پروژه دوبار کلیک کن.

اسکریپت به‌طور خودکار:
- `npm init`
- نصب Capacitor
- `npx cap add android`
- `npx cap sync android`
- باز کردن Android Studio

وقتی Android Studio باز شد:

1. صبر کن **Gradle sync** تمام شود (نوار پایین → `Sync: OK`)
2. از منوی بالا: **Build → Build Bundle(s) / APK(s) → Build APK(s)**
3. صبر کن ۲-۵ دقیقه
4. Notification پایین → **locate** → فایل `app-debug.apk`

مسیر فایل:
```
android\app\build\outputs\apk\debug\app-debug.apk
```

این را به گوشی منتقل کن (USB، تلگرام، Google Drive) و نصب کن (اجازه «Install unknown apps»).

### بعد از هر تغییر در کد بازی
فقط این را اجرا کن (یا دوباره `setup-capacitor.bat`):
```bat
npx cap sync android
```

### تنظیمات مهم در `capacitor.config.json`
```json
{
  "appId": "com.noayan.app",
  "appName": "Noayan",
  "webDir": "."
}
```

---

## 🥈 راه ۲ — GitHub Pages + PWABuilder (بدون Netlify)

PWABuilder نیاز به HTTPS دارد. GitHub Pages رایگان HTTPS می‌دهد.

### مراحل
1. یک ریپو جدید در [github.com](https://github.com) بساز (مثلاً `noayan`)
2. **همه فایل‌های پروژه** را آپلود کن (نه پوشه والد — محتوای داخل را)
3. در ریپو: **Settings → Pages**
4. Source: **Deploy from a branch**
5. Branch: `main`, Folder: `/ (root)` → **Save**
6. صبر کن ۱-۲ دقیقه. آدرس می‌شود:
   ```
   https://USERNAME.github.io/noayan/
   ```
7. این URL را در PWABuilder بزن → APK بگیر

> 💡 URL ریشه باید باز شود + manifest.json باید باز شود. اگر هر دو ✅، PWABuilder قبول می‌کند.

---

## 🥉 راه ۳ — Median.co یا GoNative (بدون هیچ ابزاری، ولی پولی)

اگر نمی‌خواهی هیچ‌چیز نصب کنی:

### Median.co (رایگان با لوگو)
1. یک URL عمومی (مثلاً GitHub Pages) بساز
2. به [median.co](https://median.co) برو
3. URL را وارد کن → APK / IPA بساز
4. نسخه رایگان لوگو Median را نشان می‌دهد؛ نسخه پولی ندارد

### GoNative
مشابه؛ پلن رایگان محدود دارد.

---

## 🎯 مقایسه سریع

| | Capacitor | GitHub Pages + PWABuilder | Median.co |
|---|---|---|---|
| APK می‌دهد؟ | ✅ | ✅ | ✅ |
| نیاز به Node.js؟ | ✅ | ❌ | ❌ |
| نیاز به Android Studio؟ | ✅ | ❌ | ❌ |
| نیاز به هاست؟ | ❌ | ✅ (GitHub) | ✅ |
| کنترل کامل؟ | ✅ | متوسط | کم |
| مناسب Google Play؟ | ✅ | ✅ | ⚠️ محدود |
| هزینه | رایگان | رایگان | رایگان با لوگو |

---

## 🧪 تست سریع روی گوشی (بدون APK)

اگر فقط می‌خواهی ببینی بازی روی گوشی کار می‌کند، حتی بدون APK:

1. فایل **`serve.bat`** را دوبار کلیک کن
2. IP نمایش داده‌شده را در Chrome گوشی باز کن
3. همان IP را در تنظیمات «Add to Home screen» کن

این روش هیچ نیازی به APK ندارد.

---

## ⚠️ نکات مهم Capacitor

### ۱) بعد از تغییر فایل‌های بازی
باید `npx cap sync android` بزنی، وگرنه تغییرات به APK منتقل نمی‌شوند.

### ۲) اگر Gradle sync خطا داد
- مطمئن شو Android Studio نسخه جدید است
- در SDK Manager → **SDK Platforms → Android 13 (Tiramisu)** نصب باشد
- در SDK Manager → **SDK Tools → Android SDK Build-Tools** و **Android Emulator** نصب باشد

### ۳) فایل صوتی بزرگ
IndexedDB در WebView هم کار می‌کند. اما اگر فایل ۵۰MB+ داری، بهتر است آن را در `android/app/src/main/assets/` بگذاری و از URL نسبی لود کنی.

### ۴) آیکون APK
برای آیکون سفارشی در Android Studio:
- `android/app/src/main/res/mipmap-*/ic_launcher.png` را با آیکون خودت جایگزین کن
- یا در `Image Asset Studio` (راست‌کلیک روی res) آیکون جدید بساز

---

## 📁 فایل‌های مربوطه
| فایل | نقش |
|---|---|
| `setup-capacitor.bat` | نصب خودکار Capacitor |
| `capacitor.config.json` | تنظیمات Capacitor |
| `serve.bat` | تست روی گوشی بدون APK |
| `icons/` | آیکون‌های PWA و اپ |

---

ساخته شده برای **نوایان** 🎵
