# Sejuta Surat untuk Indonesia — versi Cloudflare Pages

Isi: `public/` (website) · `functions/` (server, jalan di Cloudflare Pages Functions) · `supabase.sql` (database) · `.env.example`.
Tidak ada paket npm yang perlu dipasang.

## 1. Database (Supabase)
- Project baru: SQL Editor → tempel seluruh `supabase.sql` → Run.
- Project lama (sudah pernah menjalankan SQL sebelumnya): jalankan HANYA bagian paling bawah file, yaitu
  `create or replace view public_plots ...` dan baris `revoke ...` di bawahnya. Aman dijalankan ulang.

## 2. GitHub
Unggah isi folder ini (`functions`, `public`, `supabase.sql`, ...) ke repository. Folder `api/` dan `package.json` dari versi Vercel
tidak dipakai lagi; boleh dihapus.

## 3. Cloudflare Pages
1. dash.cloudflare.com → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → pilih repository.
2. Project name: misalnya `sejutasurat` (alamat jadi `sejutasurat.pages.dev`).
3. Framework preset: **None**. Build command: **kosongkan**. Build output directory: **`public`**.
4. Jika file Anda berada di dalam folder `sejuta-surat` di repository, buka **Root directory (advanced)** dan isi `sejuta-surat`.
5. **Environment variables** (Production), sama seperti `.env.example`. Tandai sebagai Secret: SUPABASE_SERVICE_KEY, MIDTRANS_SERVER_KEY,
   MIDTRANS_SIGNATURE_KEY, ADMIN_PASSWORD, ADMIN_SECRET.
6. **Save and Deploy**. Setelah deploy, jika mengubah variabel, lakukan deploy ulang agar terbaca.

## 4. Cek 
- `/api/ping` → `{"ok":true}` · `/api/config` → `clientKey` terisi · halaman utama menampilkan dinding.

## 5. Midtrans
Payment Notification URL = `https://ALAMATMU/api/webhook`. Beri tahu Midtrans jika alamat website berubah.

## Batas paket gratis Cloudflare (perlu diketahui)
- 100.000 permintaan fungsi per hari; file statis tidak dibatasi.
- CPU 10 ms per permintaan dan 50 permintaan keluar per panggilan. Daftar dinding dibatasi sekitar 49.000 surat dan disajikan
  dari cache memori 60 detik. Jika muncul error CPU (kode 1102) saat surat sudah ribuan, paket Workers berbayar mengangkat batas ini.
- Cache API tidak diandalkan; cache dilakukan di memori fungsi.
