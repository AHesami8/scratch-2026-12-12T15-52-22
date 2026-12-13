# 🚀 راهنمای دیپلوی روی Netlify (رفع خطای PWA)

## 🔴 مشکل الان

سایت در مرورگر باز نمی‌شود یعنی فایل `index.html` در **ریشه سایت** نیست. علت ۹۰٪ مواقع این است که **پوشه را همراه با نامش** آپلود کرده‌ای، نه محتوای داخل آن را.

مثال اشتباه:
```
netlify-drop/
└── my-project/        ← این پوشه آپلود شده
    ├── index.html
    └── ...
```
نتیجه: سایت می‌شود `https://site.netlify.app/my-project/` و ریشه ۴۰۴ است.

مثال صحیح:
```
netlify-drop/
├── index.html       ← مستقیماً در ریشه
├── manifest.json
├── sw.js
├── css/
├── js/
└── icons/
```

---

## ✅ روش درست آپلود (drag & drop)

### ۱) یک پوشه جدید خالی بساز
مثلاً روی دسکتاپ: `noayan-deploy`

### ۲) فقط محتوای پروژه را کپی کن
همه فایل‌ها و پوشه‌های زیر را داخل `noayan-deploy` بریز:
- `index.html`
- `manifest.json`
- `sw.js`
- `netlify.toml`
- `css/`
- `js/`
- `icons/`

> ⚠️ **پوشه والد را کپی نکن.** فقط خودِ فایل‌ها را.

### ۳) Drag & Drop
پوشه `noayan-deploy` را (خودِ پوشه، نه محتوایش) بکش و روی [app.netlify.com/drop](https://app.netlify.com/drop) رها کن.

این بار Netlify محتوای پوشه را در ریشه می‌گذارد.

### ۴) بررسی کن
آدرس سایت را باز کن:
- `https://site.netlify.app/` → باید صفحه «نوایان» بیاید
- `https://site.netlify.app/manifest.json` → باید JSON خام ببینی
- `https://site.netlify.app/sw.js` → باید کد JS ببینی
- `https://site.netlify.app/icons/icon-192.png` → باید آیکون لود شود

اگر این چهار آدرس کار کرد → PWABuilder هم قبول می‌کند ✅

---

## 🔧 روش جایگزین: Deploy از طریق Git

اگر پوشه آپلود مستقیم کار نکرد:

1. یک ریپازیتوری در GitHub بساز
2. فایل‌های پروژه را push کن (نه پوشه والد)
3. در Netlify: **Add new site → Import from Git**
4. Netlify با `netlify.toml` خودکار تنظیم می‌شود

---

## 🧹 پاک‌سازی کش بعد از هر آپلود

Netlify کش CDN دارد. اگر تغییرات را نمی‌بینی:

1. در Netlify → **Deploys** → **Clear cache and deploy site**
2. در Chrome → `Ctrl+Shift+R`
3. DevTools → Application → Service Workers → **Unregister**
4. Reload

---

## 📦 آماده برای PWABuilder

وقتی سایت باز شد:

1. آدرس را در [pwabuilder.com](https://www.pwabuilder.com) وارد کن
2. باید این‌ها سبز باشند:
   - ✅ Web App Manifest
   - ✅ Service Worker
   - ✅ Icon 192 / 512 / maskable
   - ✅ HTTPS
3. Android → **Generate Package** → APK

---

## 🧪 اگر آدرس manifest.json باز نشد

اگر `https://site.netlify.app/manifest.json` را زدی و ۴۰۴ گرفتی، یعنی فایل آپلود نشده. دوباره مرحله ۲ را چک کن و `manifest.json` را در ریشه بگذار.

اگر با MIME type اشتباه لود شد (به‌جای `application/manifest+json`، `application/json` دیدی)، `netlify.toml` این را درست می‌کند — فقط مطمئن شو آپلود شده.

---

ساخته شده برای **نوایان** 🎵
