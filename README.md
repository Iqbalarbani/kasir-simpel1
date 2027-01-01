# Kasir Simpel

Aplikasi kasir cafe berbasis web yang sederhana menggunakan HTML, CSS, dan JavaScript murni (tanpa framework, tanpa npm, tanpa build), terhubung ke Supabase (`supabase-js` v2 dari CDN).

## Fitur
- Login kasir (email & password via Supabase Auth, tanpa halaman daftar).
- Kelola menu (tambah, ubah, hapus = `aktif: false`, unggah foto kamera/galeri yang dikompres maks lebar 600px ke bucket `menu`).
- Kasir: grid menu bergambar, filter kategori, keranjang, ubah jumlah, catatan per item, total, uang diterima, kembalian, validasi kurang bayar, dan cegah klik ganda saat simpan.
- Cetak struk 58mm (32 karakter/baris): ESC/POS via `rawbt:base64,...` di Android, `window.print()` di selain Android, plus tombol **Tes Cetak**.
- Riwayat harian zona `Asia/Jakarta` (daftar transaksi, total penjualan, cetak ulang).

## Teknologi & Struktur File
- `index.html` â€” kerangka halaman dan pemuat modul.
- `style.css` â€” tata letak responsif dan aturan `@media print` 58mm.
- `config.js` â€” konfigurasi publik (`supabaseUrl`, `supabasePublishableKey`, `namaCafe`, `alamatCafe`).
- `manifest.json` â€” metadata PWA sederhana.
- `schema.sql` â€” tabel `menus`, `orders`, bucket `menu`, dan RLS untuk user `authenticated`.
- `app.js` â€” auth, CRUD menu + resize/upload foto, kasir, simpan transaksi, riwayat hari ini.
- `print.js` â€” formatter teks 58mm, ESC/POS RawBT, dan `window.print()`.
- `README.md` â€” dokumentasi singkat proyek.

## Keamanan
- `config.js` hanya memakai publishable key; jangan pernah menaruh secret key atau `service_role` di sisi klien.
- RLS aktif pada `menus` dan `orders` agar hanya user yang login yang dapat membaca/menulis.

## Tes Lokal dengan Docker (`nginx:alpine`)
Jalankan di folder `D:\Vibes code\kasir simpel`:
```bash
docker run --rm -p 8080:80 -v "%cd%:/usr/share/nginx/html:ro" nginx:alpine
```
(Di PowerShell: ganti `"%cd%"` dengan `${PWD}`.) Lalu buka `http://localhost:8080`.

## Hosting di Cloudflare Pages
1. Push repo ke GitHub (publik, sesuai rencana Anda).
2. Di Cloudflare Dashboard â†’ **Workers & Pages** â†’ **Create** â†’ **Pages** â†’ **Connect to Git**.
3. Pilih repository, kosongkan **Build command**, set **Build output directory** ke `/` (atau `.`), lalu deploy.

## Panduan Commit & Push Manual (GitHub Publik)
Saya tidak menjalankan Git otomatis. Jika Anda sudah menyetujui commit dan push:
1. Buat repository **Public** baru di GitHub (misalnya `kasir-simpel`).
2. Di terminal workspace:
```bash
git init
git branch -M main
git remote add origin [https://github.com/Iqbalarbani/](https://github.com/Iqbalarbani/)<NAMA_REPO_PUBLIK>.git
git add index.html style.css config.js manifest.json schema.sql app.js print.js README.md
git commit -m "feat: kasir simpel cafe pos tahap 1-6"
git push -u origin main
```
