# devQ Web Pages

Satu repo untuk semua halaman web devQ: Kebijakan Privasi, Syarat Ketentuan, landing page, dan
halaman fungsional aplikasi.

- **Route baru:** `/<slug>.html` (contoh: `/qarib-privacy-policy.html`)
- **Route lama tetap hidup:** `/<slug>/` (contoh: `/qarib-privacy-policy/`) — di-generate sebagai alias
  `/<slug>/index.html` dengan konten yang sama, jadi link yang sudah terlanjur dicantumkan di Play
  Console / aplikasi tetap membuka halaman yang benar.
- **Index semua halaman:** `/index.html` (pengganti tracker `devq-url`)

## Standar & Checklist

Repo ini adalah **sumber tunggal** privacy policy & terms untuk semua aplikasi devQ. Kewajiban ini tercatat di:

- `new_base_project/docs/APP_STANDARDS_CHECKLIST.md` → **Group 5 — L. Kebijakan Privasi & Syarat Ketentuan Terpusat (`devq-web-pages`)**.
- `new_base_project/docs/KIDS_APP_STANDARDS_CHECKLIST.md` → **Group K5 — J. Privasi Anak, Data Safety & Clean Transitive SDK**.
- `game_q/docs/GAME_STANDARDS_CHECKLIST.md` → **Group G5 — I. Keamanan, Privasi & WebView Hardening**.
- `new_base_project/.agents/rules/app-standards-matrix.md` → guardrail **Centralized Privacy Policy & Terms**.

> Catatan deployment: `apps.json` → `site.baseUrl` saat ini diisi
> `https://devq.my.id/devq-web-pages` (posisi repo sebagai project page di bawah custom domain
> `devq.my.id` milik repo `rizkijuliansyaham.github.io`). Jika repo ini nanti dipasang di root domain
> (`https://devq.my.id/`), ubah `site.baseUrl` menjadi `https://devq.my.id` lalu jalankan
> `npm run build` lagi. Jangan pasang CNAME di repo ini tanpa memindahkan juga `app-ads.txt`,
> portfolio, `qarib-join`, `qarib-drive-picker`, dan `qamera-web` yang saat ini memakai root domain.

## Struktur

```
apps.json                  # sumber nilai: site, themes, daftar halaman (app, package, tanggal, theme)
content/<slug>.id.html     # isi kebijakan Bahasa Indonesia per halaman
content/<slug>.en.html     # isi kebijakan English per halaman
pages/<slug>.html          # halaman web mentah (landing page / endpoint fungsional, copy apa adanya)
src/page.html              # template halaman legal (header, toggle bahasa, footer)
src/hub.html               # template index.html (daftar semua halaman + search + copy URL)
src/styles.css             # CSS bersama (theme warna di-inject dari apps.json)
src/script.js              # toggle bahasa (ID/EN)
build.mjs                  # generator + validasi (tanpa dependency)
```

Output yang di-commit:

```
<slug>.html                # route utama
<slug>/index.html          # alias route lama
index.html                 # daftar semua halaman
sitemap.xml, robots.txt, .nojekyll
.build-manifest.json       # daftar file hasil generate (untuk bersih-bersih output lama)
```

## Cara pakai

```bash
npm run check   # validasi apps.json + konten, tidak menulis file
npm run build   # validasi + generate semua halaman
```

Butuh Node.js 18+ (tanpa `npm install`, tanpa dependency eksternal).

### Edit kebijakan yang sudah ada

1. Ubah teks di `content/<slug>.id.html` dan/atau `content/<slug>.en.html`
   (HTML fragmen, tanpa `<html>`/`<body>`/`<script>`).
2. Jika tanggal berubah, update `updated` di `apps.json` (format `YYYY-MM-DD`).
3. Jalankan `npm run build`, lalu commit source + hasil generate.

### Menambah halaman baru

1. Tambahkan entri di `apps.json`:

   ```json
   {
     "slug": "namaapp-privacy-policy",
     "type": "privacy",
     "app": "NamaApp",
     "packageId": "com.devq.namaapp",
     "updated": "2026-12-20",
     "theme": "default"
   }
   ```

2. Buat `content/namaapp-privacy-policy.id.html` dan `.en.html`.
3. Jalankan `npm run build`.

### Nilai yang dipakai bersama

- `site.contactEmail` → dipakai lewat placeholder `{{contactEmail}}` di file konten.
- `site.developer`, `site.year`, `site.baseUrl` → dipakai di header, footer, canonical, sitemap.
- `{{canonical}}` di konten → diganti URL absolut halaman tersebut.
- Label tanggal default `Terakhir diperbarui` / `Last updated`; bisa dioverride per halaman dengan
  `dateLabelId` / `dateLabelEn` (contoh: ResumeQ memakai `Berlaku sejak` / `Effective`).

### Validasi build

`build.mjs` gagal jika ada: slug duplikat/bentrok case, field wajib kosong, `packageId` tidak valid,
email tidak valid, tanggal tidak valid, theme tidak ada, file konten hilang, placeholder tidak
terganti, atau teks draft (`support@example.com`, `TODO`, `Replace the email`, dll).

## Daftar halaman

| Slug | App | Package |
|---|---|---|
| `qarib-privacy-policy` | Qarib | `com.devq.qarib_family_drive` |
| `qarib-terms-of-service` | Qarib | `com.devq.qarib_family_drive` |
| `qlipboard-privacy-policy` | QlipBoard | `com.devq.clipboard_q` |
| `micq-privacy-policy` | MicQ | `com.devq.micq_microphone_stream_audio` |
| `VolQ-privacy-policy` | VolQ | `com.devq.volq` |
| `qpadmote-privacy-policy` | Qpadmote | `com.devq.tv_remote_gamepad` |
| `sholatQ-privacy-policy` | SholatQ | `com.devq.sholatq` |
| `Quman-privacy-policy` | Quman | `com.devq.quman_kuman_germs` |
| `Qamera-privacy-policy` | Qamera | `com.devq.camera_qamera` |
| `montiq-privacy-policy` | MontiQ | `com.devq.montiq_montessori_kids` |
| `gistq-privacy-policy` | GistQ: Gist Notes | `com.devq.gistq_gist_notes` |
| `ResumeQ-privacy-policy` | ResumeQ | `com.devq.resumeq` |
| `MideaQ-privacy-policy` | MideaQ | `com.devq.mideaq` |
| `qube-privacy-policy` | Qube | `com.devq.qube_wooden_puzzle` |
| `foqus-privacy-policy` *(baru)* | foQus | `com.devq.focus_on_gaming_q` |
| `qboard-privacy-policy` *(baru)* | QBoard | `com.devq.keyboard_clipboard_q` |
| `usahaq-privacy-policy` *(baru)* | UsahaQ | `com.devq.usahaq_umkm_support` |

### Halaman web non-legal (dari tracker `my_url`)

| Slug | App | Jenis | Sumber |
|---|---|---|---|
| `qarib-app` | Qarib | Landing page | `pages/qarib-app.html` |
| `qarib-join` | Qarib | Halaman gabung Space (fungsional, `noindex`) | `pages/qarib-join.html` |
| `qarib-drive-picker` | Qarib | Google Drive Picker (fungsional) | `pages/qarib-drive-picker.html` |

Halaman `page` disalin apa adanya dari `pages/`, hanya canonical + token `{{url:<slug>}}` /
`{{contactEmail}}` yang diproses. `qarib-join` dan `qarib-drive-picker` sengaja tidak masuk
`sitemap.xml` karena halaman fungsional. Link di `qarib-app` diarahkan ke route `.html` baru
lewat token `{{url:...}}`.

Belum dimigrasi: Leqo (`leqo-privacy-policy`) — konten kebijakan belum tersedia di repo lokal,
tetapi `AppLinks.privacyPolicy` di aplikasi Leqo sudah mengarah ke
`https://devq.my.id/leqo-privacy-policy/`.

## Catatan migrasi dari repo lama

Repo lama (`qarib-privacy-policy`, `qlipboard-privacy-policy`, dst.) masih bisa dibiarkan hidup
selama masa transisi. Setelah halaman di repo ini terverifikasi, repo lama bisa diarsipkan/dihapus:

- Jika repo ini nanti dilayani di root `https://devq.my.id/`, folder `<slug>/index.html` di repo ini
  sudah menjadi pengganti route lama `/<slug>/`.
- Jika repo ini tetap di `/devq-web-pages/`, route lama `/<slug>/` belum bisa dihapus dari repo lama
  karena berada di root domain — atau pindahkan `baseUrl`/hosting ke root terlebih dahulu.

Repo non-legal yang **tidak boleh dihapus/dipindah** karena dipakai aplikasi:
`qarib-join`, `qarib-drive-picker`, `qamera-web`, dan `app-ads.txt` di root domain.
