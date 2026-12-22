# PRD — CMS Portfolio Sederhana

## 1. Ringkasan

Website portfolio saat ini adalah satu halaman statis (`index.html`, `styles.css`, `script.js`) yang seluruh isinya ditulis manual di dalam HTML. Perubahan sekecil mengganti nama, menambah project, atau menghapus tech stack harus dilakukan dengan mengedit markup, sehingga rawan kesalahan dan tidak nyaman untuk pemilik yang ingin memperbarui konten dengan cepat.

Produk yang dibangun adalah **CMS (Content Management System) sederhana** yang:

- Menyimpan seluruh konten website dalam satu file JSON (`data/content.json`) sebagai *single source of truth*.
- Menyediakan antarmuka admin berbasis browser untuk mengubah konten dari bagian paling atas (nama, judul hero) hingga paling bawah (footer), dengan **live preview**.
- Menghasilkan kembali `index.html` secara otomatis dari JSON menggunakan renderer yang sama dengan preview.
- Tetap **zero-dependency**: hanya Node.js bawaan, tanpa framework, tanpa build step, tanpa database, agar selaras dengan filosofi situs saat ini dan mudah di-deploy ke hosting statis.

## 2. Latar Belakang & Masalah

| Masalah | Dampak |
| --- | --- |
| Konten tersebar di HTML, CSS, dan JS (mis. daftar kata typewriter di `script.js`, teks marquee judul di `script.js`) | Perubahan kecil menyentuh beberapa file |
| Daftar 47 ikon tech stack dan 10 project ditulis manual sebagai markup berulang | Menambah/menghapus item rawan lupa menutup tag, salah `data-category`, atau salah hitung |
| Tidak ada pratinjau sebelum publish | Perubahan baru terlihat setelah commit & deploy |
| Tidak ada riwayat perubahan konten | Salah hapus sulit dikembalikan |

## 3. Tujuan & Non-Tujuan

### Tujuan

1. Satu tempat untuk mengedit **semua** konten yang tampil di situs, dari atas hingga bawah.
2. Perubahan dapat dilihat langsung lewat live preview sebelum disimpan.
3. Menyimpan = memvalidasi, membackup versi sebelumnya, dan meregenerasi `index.html`.
4. Output tetap berupa situs statis murni yang kompatibel dengan Cloudflare Pages.
5. Tidak menambah dependensi runtime (hanya Node.js ≥ 18).

### Non-Tujuan (untuk versi ini)

- Multi-user, role/permission, atau audit log per pengguna.
- Database eksternal (MySQL/PostgreSQL/headless CMS SaaS).
- Manajemen media library lanjutan (resize, crop, optimasi gambar).
- Multi-bahasa (i18n) dan versi draf/terjadwal.
- Edit tema warna/tipografi lewat UI (tetap di `styles.css`).
- Mengubah struktur/urutan section halaman.

## 4. Pengguna

| Persona | Kebutuhan |
| --- | --- |
| **Pemilik portfolio (admin)** — developer yang nyaman dengan terminal | Mengubah konten dengan cepat, preview, simpan, commit `data/content.json` + `index.html` |
| **Pengunjung situs** | Tetap mendapatkan situs statis cepat, aksesibel, dan identik secara visual dengan sebelumnya |

## 5. Ruang Lingkup Konten

CMS harus dapat mengatur seluruh konten berikut:

| Bagian | Field yang dapat diedit |
| --- | --- |
| **Site / Meta** | Judul halaman, meta description, author, URL situs, OG/Twitter title & description, OG image, theme color, favicon, teks title marquee, bahasa |
| **Navigation** | Logo prompt, logo name, aria-label logo, daftar link menu (label + href, urut) |
| **Hero** | Eyebrow, judul (highlight + rest), daftar frasa typewriter, deskripsi, tombol primer & sekunder (label + href), social links (title, URL, ikon, aria-label), foto avatar + alt, floating badge (maks. 4 ikon), nama lengkap, role tag |
| **About** | Eyebrow, judul, paragraf, interests (ikon + label), stats (angka, suffix, label), terminal card (judul, command, baris output) |
| **Tech Stack** | Eyebrow, judul, subtitle, placeholder pencarian, teks empty state, kategori (id + label), item teknologi (nama, kategori, URL, ikon, aria-label, kata kunci pencarian) — tambah, hapus, duplikat, urutkan |
| **Projects** | Eyebrow, judul, subtitle, teks empty state, kategori (id + label), project (judul, kategori, deskripsi dengan dukungan `code` & `[link](url)`, screenshot + alt + dimensi, ikon placeholder, tech tags, daftar link) — tambah, hapus, duplikat, urutkan |
| **Contact** | Eyebrow, judul, subtitle, email (dapat dikosongkan untuk menyembunyikan kartu email), contact links (title, display text, URL, ikon), CTA (judul, teks, label tombol, href) |
| **Footer** | Nama pemilik, prefix "Hosted with", label + URL hosting, subtext |

## 6. Kebutuhan Fungsional

### 6.1 Editor Admin

- **FR-1** Admin tersedia di `/admin/` pada server CMS.
- **FR-2** Sidebar berisi navigasi section: Site, Navigation, Hero, About, Tech Stack, Projects, Contact, Footer.
- **FR-3** Form dihasilkan dari struktur `data/content.json`; setiap field menampilkan label dan, bila perlu, deskripsi.
- **FR-4** Daftar (link, socials, interests, stats, kategori, tech stack, projects, tags, links) mendukung **tambah, hapus, duplikat, dan ubah urutan** (naik/turun).
- **FR-5** Field gambar memiliki tombol pemilih aset dan preview thumbnail.
- **FR-6** Status di top bar: `Loading…`, `Saved`, `Unsaved changes`, `Saving…`, `Save failed`.
- **FR-7** Tombol **Save** (atau `Ctrl+S`) dan **Discard** (kembali ke versi tersimpan) tersedia; ada peringatan `beforeunload` bila ada perubahan belum disimpan.
- **FR-8** Validasi server dijalankan sebelum menyimpan; pesan error ditampilkan dalam daftar di atas editor.

### 6.2 Live Preview

- **FR-9** Preview dirender di iframe menggunakan renderer yang sama dengan build (`cms/render.js`) melalui `POST /api/preview`.
- **FR-10** Preview diperbarui otomatis (debounce ±350 ms) setiap ada perubahan input.
- **FR-11** Preview dapat disembunyikan/ditampilkan dan memiliki pilihan lebar: desktop, tablet (820px), mobile (390px).
- **FR-12** Preview tidak menyimpan apa pun ke disk.

### 6.3 Penyimpanan & Publishing

- **FR-13** `PUT /api/content` memvalidasi konten, membuat backup `data/content.json` sebelumnya, menulis `data/content.json` secara atomik, lalu meregenerasi `index.html` secara atomik.
- **FR-14** `index.html` yang dihasilkan harus lolos escaping HTML (mencegah XSS dari konten) dan tetap mempertahankan struktur, class, dan atribut yang dibutuhkan `styles.css` dan `script.js`.
- **FR-15** URL yang tidak aman (mis. `javascript:`) dinormalisasi menjadi `#`; URL `http(s):`, `mailto:`, `tel:`, dan path relatif diizinkan.
- **FR-16** Renderer mendukung markup ringan pada deskripsi project: `` `code` `` dan `[label](url)`.
- **FR-17** Deskripsi typewriter dan teks title marquee dibaca dari HTML yang dihasilkan (bukan hardcoded di `script.js`), sehingga dapat diubah dari CMS.

### 6.4 Backup, Import, Export

- **FR-18** Setiap penyimpanan membuat snapshot di `data/backups/content-<timestamp>.json`; maksimal 20 backup terbaru disimpan.
- **FR-19** Dialog **Backups** menampilkan daftar backup; memilih salah satu memuat isinya ke editor (belum dipublish sampai Save).
- **FR-20** **Export** mengunduh `data/content.json`; **Import** memuat file JSON ke editor.

### 6.5 Manajemen Aset

- **FR-21** `GET /api/assets` mengembalikan daftar gambar di `assets/`, `assets/icons/`, `assets/projects/`.
- **FR-22** `POST /api/upload?dir=<root|icons|projects>&name=<file>` mengunggah gambar (png, jpg, jpeg, svg, webp, gif, ico), maksimal 10 MB.
- **FR-23** Nama file disanitasi, ekstensi divalidasi, dan nama duplikat diberi akhiran `-1`, `-2`, dst. Path traversal ditolak.
- **FR-24** Setelah upload, path file langsung dipilih ke field gambar yang sedang diedit.

### 6.6 Build CLI

- **FR-25** `node cms/build.js` meregenerasi `index.html` dari `data/content.json`.
- **FR-26** `node cms/build.js --check` memeriksa apakah `index.html` sinkron dengan JSON (exit code 1 bila tidak).

### 6.7 Autentikasi & Rate Limit

- **FR-27** Kredensial admin dibaca dari file `.env` di root project (`ADMIN_USER`, `ADMIN_PASS`), dengan variabel environment proses tetap diprioritaskan. File `.env` tidak pernah disajikan lewat HTTP dan sudah masuk `.gitignore`.
- **FR-28** Tersedia halaman login di `/login` (username + password, tombol tampilkan/sembunyikan password, pesan error, tombol kembali ke situs).
- **FR-29** Membuka `/admin/` atau `/admin/*.html` tanpa sesi diarahkan ke `/login?next=…`; aset admin dan endpoint `/api/*` tanpa sesi mengembalikan `401`. Parameter `next` hanya menerima path internal (mencegah open redirect).
- **FR-30** Login yang berhasil membuat sesi 8 jam dan cookie `cms_session` dengan atribut `HttpOnly` dan `SameSite=Strict`; sesi disimpan di memori server.
- **FR-31** Login dibatasi **5 percobaan per IP per 15 menit**. Percobaan ke-6 (bahkan dengan kredensial benar) ditolak dengan HTTP `429` + `Retry-After` sampai jendela waktu berakhir. Respons gagal menyertakan `attemptsLeft`; login berhasil mereset penghitung.
- **FR-32** Halaman login menampilkan sisa percobaan dan hitung mundur saat terkunci; tombol submit dinonaktifkan selama terkunci.
- **FR-33** Tersedia tombol **Logout** di top bar admin (dengan konfirmasi bila ada perubahan belum disimpan); logout menghapus sesi di server dan cookie.
- **FR-34** Bila `ADMIN_USER`/`ADMIN_PASS` tidak diisi, CMS berjalan dalam mode lokal tanpa login dan mencetak peringatan bila di-bind ke host non-lokal.
- **FR-35** Dialog (pemilih gambar, backup) hanya tampil saat dibuka, dapat ditutup lewat tombol ×, tombol Escape, atau klik area luar (backdrop).

## 7. Kebutuhan Non-Fungsional

| Kategori | Kebutuhan |
| --- | --- |
| **Dependensi** | Hanya modul bawaan Node.js (`http`, `fs`, `path`, `crypto`). Tanpa `npm install`. |
| **Kompatibilitas** | Node.js ≥ 18; browser modern (Chrome, Edge, Firefox, Safari). |
| **Keamanan** | Server default bind ke `127.0.0.1`. Write API menolak request tanpa header `X-CMS-Request: 1` dan menolak `Origin` lintas host (mitigasi CSRF). Login admin berbasis sesi dari kredensial `.env` dengan rate limit 5 percobaan / 15 menit per IP. Cookie sesi `HttpOnly` + `SameSite=Strict`. Perbandingan kredensial memakai timing-safe compare. Server statis hanya melayani `index.html`, `styles.css`, `script.js`, dan `assets/` — `data/`, `cms/`, dan `.env` tidak pernah disajikan. |
| **Privasi** | Tidak ada telemetri atau request ke pihak ketiga dari CMS. |
| **Keandalan** | Penulisan file atomik (tulis ke file sementara lalu `rename`). Kegagalan validasi tidak mengubah file apa pun. |
| **Kinerja** | Preview < 300 ms untuk konten saat ini; halaman admin < 100 KB tanpa aset eksternal selain font/ikon CDN yang sudah dipakai situs. |
| **Aksesibilitas** | Form berlabel, tombol ber-`title`/`aria-label`, dialog memakai elemen `<dialog>`, toast ber-`aria-live`. |
| **Kompatibilitas situs** | Tampilan, perilaku, dan aksesibilitas situs publik tidak berubah setelah migrasi ke renderer. |

## 8. Arsitektur

```text
data/content.json ──► cms/render.js ──► index.html
        ▲                  ▲
        │ GET/PUT          │ POST /api/preview
        │                  │
   cms/server.js ◄──── cms/admin/ (browser)
        │
        ├─ /            → situs statis (index.html, styles.css, script.js, assets/)
        ├─ /login       → halaman login admin
        ├─ /admin/      → editor (butuh sesi)
        └─ /api/*       → login, logout, me, content, preview, assets, upload, backups, restore
```

### Model Data (`data/content.json`)

```json
{
  "site": { "title": "", "description": "", "author": "", "url": "", "ogDescription": "", "ogImage": "", "themeColor": "", "favicon": "", "titleMarquee": "", "lang": "en" },
  "nav": { "logoPrompt": "~/", "logoName": "", "logoLabel": "", "links": [{ "label": "", "href": "" }] },
  "hero": {
    "eyebrow": "", "titleHighlight": "", "titleRest": "", "typedPhrases": [""],
    "description": "", "primaryButton": { "label": "", "href": "" }, "secondaryButton": { "label": "", "href": "" },
    "socials": [{ "title": "", "ariaLabel": "", "url": "", "icon": "" }],
    "avatar": { "src": "", "alt": "" }, "floatingBadges": [""], "name": "", "roleTag": ""
  },
  "about": {
    "eyebrow": "", "title": "", "paragraphs": [""],
    "interests": [{ "icon": "", "label": "" }],
    "stats": [{ "value": 0, "suffix": "+", "label": "" }],
    "terminal": { "title": "", "command": "", "lines": [""] }
  },
  "skills": {
    "eyebrow": "", "title": "", "subtitle": "", "searchPlaceholder": "", "emptyText": "",
    "categories": [{ "id": "languages", "label": "Languages" }],
    "items": [{ "name": "", "category": "languages", "url": "", "icon": "", "ariaLabel": "", "keywords": "" }]
  },
  "projects": {
    "eyebrow": "", "title": "", "subtitle": "", "emptyText": "",
    "categories": [{ "id": "web", "label": "Web" }],
    "items": [{
      "title": "", "category": "web", "description": "",
      "image": { "src": "", "alt": "", "width": 0, "height": 0 },
      "placeholderIcon": "", "tech": [""],
      "links": [{ "label": "", "url": "", "icon": "" }]
    }]
  },
  "contact": {
    "eyebrow": "", "title": "", "subtitle": "", "email": "",
    "links": [{ "title": "", "display": "", "url": "", "icon": "" }],
    "cta": { "title": "", "text": "", "buttonLabel": "", "buttonHref": "" }
  },
  "footer": { "owner": "", "hostedText": "", "hostedLabel": "", "hostedUrl": "", "subtext": "" }
}
```

### API

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| `POST` | `/api/login` | Login admin (`{ username, password }`), membuat sesi + cookie; dibatasi 5 percobaan / 15 menit per IP |
| `POST` | `/api/logout` | Menghapus sesi dan cookie |
| `GET` | `/api/me` | Status autentikasi & nama pengguna |
| `GET` | `/api/content` | Mengambil seluruh konten |
| `PUT` | `/api/content` | Validasi → backup → simpan JSON → regenerate `index.html` |
| `POST` | `/api/preview` | Merender HTML preview tanpa menyimpan |
| `GET` | `/api/assets` | Daftar gambar per folder |
| `POST` | `/api/upload?dir=&name=` | Upload gambar |
| `GET` | `/api/backups` | Daftar nama file backup |
| `POST` | `/api/restore` | Mengambil isi satu backup (`{ "file": "content-….json" }`) |

Semua endpoint `/api/*` (kecuali `/api/login`, `/api/logout`, `/api/me`) dan `/admin/*` memerlukan sesi login bila `ADMIN_USER` dan `ADMIN_PASS` diset di `.env`.

### Aturan Validasi

- Section `site`, `nav`, `hero`, `about`, `skills`, `projects`, `contact`, `footer` wajib ada dan berupa objek.
- Judul situs, nama hero, dan judul project wajib diisi.
- Setiap kategori punya `id` unik berformat `[a-z0-9-]+`, bukan `all` (reserved).
- Setiap tech stack wajib punya nama, ikon, dan kategori yang valid.
- Setiap project wajib punya kategori valid; setiap link project wajib punya URL.
- Email kontak (jika diisi) harus berformat alamat email valid.

## 9. Alur Pengguna

1. Jalankan `npm run cms`, buka `http://127.0.0.1:3000/admin/`.
2. Pilih section di sidebar, ubah field — preview di kanan ikut berubah.
3. Tambah/urutkan/hapus item pada daftar sesuai kebutuhan; upload gambar bila perlu.
4. Tekan **Save** (`Ctrl+S`). Status berubah menjadi `Saved`; `data/content.json` dan `index.html` diperbarui; backup versi sebelumnya tersimpan.
5. Commit `data/content.json` dan `index.html`, lalu deploy seperti biasa (Cloudflare Pages: `index.html`, `styles.css`, `script.js`, `assets/`).

## 10. Kriteria Penerimaan

- [ ] Menjalankan `node cms/server.js` lalu membuka `/admin/` menampilkan seluruh 8 section tanpa error console.
- [ ] Dengan `ADMIN_USER`/`ADMIN_PASS` di `.env`, membuka `/admin/` tanpa sesi diarahkan ke `/login`; login dengan kredensial benar masuk ke admin, kredensial salah ditolak.
- [ ] Percobaan login gagal ke-1 sampai ke-5 menampilkan sisa percobaan; percobaan ke-6 mendapat 429 dan halaman login menampilkan hitung mundur.
- [ ] Logout menghapus sesi sehingga `/admin/` kembali meminta login.
- [ ] Dialog "Choose image" dan "Backups" tidak tampil sebelum dibuka dan dapat ditutup lewat ×, Escape, atau klik backdrop.
- [ ] Mengubah nama di Hero dan menekan Save mengubah `data/content.json` dan `index.html`, dan nama baru tampil di situs publik.
- [ ] Mengubah tech stack / project (tambah, edit, hapus, urutkan) tercermin di `index.html` dan filter situs tetap berfungsi.
- [ ] Konten berisi karakter `<`, `>`, `&`, kutip, dan tag `<script>` ter-escape dengan aman di `index.html` dan preview.
- [ ] URL `javascript:` tidak pernah muncul sebagai `href` di output.
- [ ] Konten tidak valid (mis. judul kosong, kategori tidak dikenal) ditolak dengan pesan error dan tidak mengubah file.
- [ ] Setiap Save membuat backup; restore memuat konten lama ke editor.
- [ ] Upload gambar menolak ekstensi non-gambar dan nama file berbahaya, serta menyimpan file dengan nama aman.
- [ ] `data/content.json` dan `cms/` tidak dapat diakses lewat HTTP server.
- [ ] `node cms/build.js --check` mengembalikan exit code 0 setelah Save.
- [ ] Situs publik tetap identik secara visual dan fungsional dengan sebelum migrasi (tema, filter, pencarian, typewriter, counter, copy email, navigasi mobile).

## 11. Risiko & Mitigasi

| Risiko | Mitigasi |
| --- | --- |
| CMS diakses pihak lain saat dijalankan di host non-lokal | Default bind `127.0.0.1`; login wajib bila `ADMIN_USER`/`ADMIN_PASS` diset; peringatan saat bind non-lokal tanpa kredensial; rate limit login 5 percobaan / 15 menit |
| Brute-force password admin | Rate limit per IP (5 percobaan / 15 menit, blokir 429 dengan `Retry-After`), timing-safe compare, sesi 8 jam |
| CSRF dari situs lain ke API lokal | Wajib header `X-CMS-Request: 1` + pengecekan `Origin` |
| Path traversal lewat upload/restore/static | Sanitasi nama file, whitelist ekstensi, validasi pola nama backup, pembatasan direktori yang disajikan |
| XSS lewat konten yang diedit | Escaping di semua text/attribute; whitelist skema URL |
| Konten rusak/terhapus | Backup otomatis (20 terakhir), tombol Discard, import/export JSON, validasi sebelum simpan |
| `index.html` dan JSON tidak sinkron | Save selalu meregenerasi keduanya; `build.js --check` untuk verifikasi |

## 12. Rencana Pengembangan Berikutnya

- Optimasi gambar otomatis saat upload (resize/konversi WebP).
- Editor tema (warna, font) yang menulis CSS custom properties.
- Draf & publish terpisah, serta riwayat perubahan berbasis diff.
- Persistensi sesi ke penyimpanan eksternal agar login bertahan setelah restart dan bisa dipakai multi-instance.
- Mode multi-bahasa.
