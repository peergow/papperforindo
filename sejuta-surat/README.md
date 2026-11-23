# Sejuta Surat untuk Indonesia — paket rilis

Struktur: `public/index.html` (website) · `api/*.js` (server, Vercel; termasuk `plots`, `letters`, `ping`) · `supabase.sql` (database) · `.env.example`.

## 1. Database (Supabase, gratis)
1. Buat project di supabase.com → **SQL Editor** → tempel isi `supabase.sql` → **Run**.
2. Catat **Project URL** dan **service_role key** (Settings → API). Key ini rahasia, hanya untuk server.

## 2. Midtrans (mulai dari Sandbox)
1. Daftar di dashboard.midtrans.com (KTP + rekening BCA atas nama sendiri).
2. Settings → Access Keys: salin **Client Key**, buat **Server Key** (Snap Checkout: Write, Core API: Read), dan salin **Signature Secret Key** (variabel `MIDTRANS_SIGNATURE_KEY`, dipakai memverifikasi notifikasi).
3. Aktifkan metode pembayaran QRIS, GoPay/ShopeePay, dan Bank Transfer (VA) bila tersedia untuk akun perorangan Anda.
   Jika Midtrans menolak salah satu metode (error 402), hapus metode itu dari daftar `EW`/`VA` di `api/orders.js`.

## 3. Deploy (Vercel, gratis)
1. Taruh folder ini di repo GitHub → vercel.com → **Add New Project** → pilih repo. Framework Preset: **Other**.
2. Isi **Environment Variables** sesuai `.env.example` (ADMIN_PASSWORD dan ADMIN_SECRET buat sendiri, panjang dan acak).
3. Deploy. Sambungkan domain di Settings → Domains.
4. Di Midtrans: Settings → Payment → **Payment Notification URL** = `https://DOMAINMU/api/webhook`.

## 4. Uji di Sandbox
Beli 1 titik → bayar dengan simulator Midtrans (QRIS/GoPay simulator) → surat harus tayang otomatis.
Lalu coba kirim surat berisi tautan: harus masuk antrean moderator (tombol **Moderator**, login dengan ADMIN_PASSWORD).

## 5. Go live
Setelah akun Midtrans disetujui: ganti Server/Client Key ke versi **Production**, set `MIDTRANS_PRODUCTION=true`, redeploy,
dan pasang Notification URL di dashboard Production juga.

## Halaman Ketentuan & Kontak (v3)
- `public/ketentuan.html`: layanan & harga, pembayaran, pedoman konten, refund, privasi, kontak. Ditautkan dari tombol **Ketentuan & Kontak** di bar atas dan dari kotak persetujuan di form.
- Kontak di halaman ini memakai email sejutasuratuntukindonesia@gmail.com. Ganti langsung di `public/ketentuan.html` jika alamatnya berubah.
- Isinya adalah rancangan awal sesuai cara kerja sistem (refund penuh jika ditolak, tayang permanen selama website beroperasi). Baca dan sesuaikan dengan keputusan Anda; ini bukan nasihat hukum.

## Hemat data (v2)
- `/api/plots` hanya mengirim posisi, status, kota, dan penulis. **Isi surat** diambil per surat lewat `/api/letters` saat dibuka atau dibaca,
  dan pencarian kata di dalam surat dilakukan server (`/api/letters?q=`).
- Dinding di-cache CDN 5 menit. Pembeli dan moderator memakai `?fresh=` sehingga perubahan mereka langsung terlihat.
- Perkiraan: plan gratis Supabase (5 GB egress) nyaman sampai beberapa ribu surat. Di atas itu atau saat ramai, upgrade ke Pro.

## Pantau uptime & cegah Supabase pause
1. Daftar di StatusCake (atau HetrixTools), baca syarat pemakaian komersialnya.
2. Buat monitor **HTTP(S)** ke `https://DOMAINMU/api/ping`, interval 5 menit, alert email aktif.
`/api/ping` menjalankan satu query kecil ke database, jadi dihitung sebagai aktivitas. Jika database bermasalah, endpoint ini
mengembalikan error dan monitor mengirim email. Cara ini bukan jaminan dari Supabase; plan Pro tidak pernah di-pause.
Plan gratis tanpa backup otomatis: ekspor tabel `plots` (CSV) tiap minggu lewat Table Editor.

## Aturan pembayaran (di `api/orders.js`)
| Total | Metode |
|---|---|
| < Rp2 juta | QRIS + e-wallet |
| Rp2–10 juta | + transfer bank (VA), area ditahan 24 jam |
| > Rp10 juta | hanya transfer bank (VA), area ditahan 24 jam |
Order QRIS/e-wallet menahan area 15 menit; jika tidak dibayar, area otomatis kosong lagi.

## Yang perlu Anda tangani manual / ke depan
- **Refund**: surat yang ditolak moderator, atau order berstatus `perlu_refund`, dikembalikan dananya lewat dashboard Midtrans.
- **Limit akun baru**: Midtrans bisa membatasi nominal per transaksi untuk akun baru. Tanyakan saat aktivasi.
- **Anti-spam**: belum ada rate limit/captcha. Disarankan Cloudflare Turnstile di form dan rate limit pada `/api/orders` dan `/api/like` (orang bisa menahan area dengan order yang tidak dibayar, dan menambah "suka" berulang lewat skrip).
- Halaman syarat & ketentuan, kebijakan privasi (UU PDP), dan pedoman konten.
