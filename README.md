# DepotKu - Galon Air Minum Haradin

Aplikasi web responsif untuk depot air minum isi ulang. Mendukung pesanan pelanggan melalui halaman pemesanan dan input pesanan oleh admin/kasir, dashboard penjualan, status pesanan real-time, katalog produk, pelanggan, stok sederhana, dan riwayat transaksi.

## Teknologi
- React + Vite
- Supabase Database + Auth + Realtime
- Recharts
- Lucide React

## 1. Jalankan lokal
```bash
npm install
cp .env.example .env
npm run dev
```
Isi `.env` dengan URL dan anon key dari Supabase Project Settings → API.

Jika Supabase belum dikonfigurasi, aplikasi tetap bisa dibuka dalam **mode demo lokal**. Data demo tersimpan di browser perangkat tersebut dan tidak tersinkron antarperangkat. Untuk data sungguhan dan realtime, konfigurasi Supabase. Pesanan pelanggan online memakai fungsi database yang memvalidasi produk dan harga dari database, bukan mempercayai harga dari browser.

## 2. Siapkan database Supabase
1. Buat project di https://supabase.com
2. Buka SQL Editor.
3. Salin seluruh isi `supabase-schema.sql`, lalu jalankan.
4. Buka Authentication → Users, buat akun admin.
5. Salin UUID akun admin dari Authentication → Users.
6. Jalankan SQL berikut dengan mengganti UUID:
```sql
update public.profiles
set role = 'admin'
where id = 'UUID-AKUN-ADMIN';
```
7. Masukkan URL dan anon key ke `.env`.

**Penting:** Jangan pernah memasukkan `service_role` key ke frontend atau GitHub. Gunakan hanya anon/publishable key.

## 3. Upload ke GitHub
Buat repository baru, ekstrak ZIP ini, lalu upload seluruh isi folder (bukan folder ZIP-nya). Atau:
```bash
git init
git add .
git commit -m "Initial DepotKu - Galon Air Minum Haradin app"
git branch -M main
git remote add origin https://github.com/USERNAME/depot-habibi.git
git push -u origin main
```

## 4. Deploy ke Vercel
1. Import repository GitHub ke Vercel.
2. Framework preset: Vite.
3. Tambahkan Environment Variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_DEPOT_NAME` (opsional)
   - `VITE_DEPOT_PHONE` (opsional)
   - `VITE_DEPOT_ADDRESS` (opsional)
4. Deploy.

## Fitur yang tersedia
- Halaman pelanggan: lihat produk, isi nama, nomor WhatsApp, alamat/catatan, jumlah, metode pengantaran/ambil sendiri, lalu kirim pesanan.
- Admin/kasir: login, dashboard KPI, grafik omzet, daftar pesanan realtime, ubah status, input pesanan manual, produk, pelanggan, riwayat transaksi.
- Status: Baru, Dikonfirmasi, Diproses, Siap Diantar, Selesai, Dibatalkan.
- Realtime: pesanan baru dan perubahan status dipantau melalui Supabase Realtime.
- Filter tanggal pada riwayat.
- Mode demo jika Supabase belum disiapkan.

## Catatan operasional
- Nilai omzet dihitung dari pesanan berstatus selain `Dibatalkan`; laporan penjualan yang sudah terealisasi menggunakan status `Selesai`.
- Kolom stok merupakan stok kemasan/produk yang dapat diperbarui admin. Ini bukan sistem inventaris bahan baku otomatis.
- Integrasi WhatsApp gateway, pembayaran online, printer struk, ongkir otomatis, dan multi-cabang belum diaktifkan pada versi awal.


## Struktur repository
Semua file aplikasi sengaja diletakkan langsung pada root repository agar mudah diunggah dan tidak perlu masuk ke folder `src`, `lib`, atau `supabase`.


## Toko online dan foto produk
- Menu **Toko Online** menyediakan katalog foto, pencarian, filter kategori, keranjang, dan checkout pelanggan.
- Admin mengunggah foto JPG/PNG/WEBP maksimal 5 MB dari menu **Produk & Stok**.
- Dengan Supabase, foto disimpan pada Storage bucket `product-images`. Jalankan file `supabase-schema.sql` pada SQL Editor.
- Mode demo menyimpan foto di browser yang sama dan tidak menyinkronkan data ke perangkat lain.

## Harga awal
- Air isi ulang: Rp7.000 per galon.
- Galon baru: Rp35.000 (tersedia sebagai produk demo).


## Mode pembeli dan admin
- Saat aplikasi dibuka, pengunjung langsung melihat katalog produk saja.
- Pengunjung tidak melihat dashboard, data pelanggan, transaksi, tombol input pesanan, atau tombol tambah/edit produk.
- Tombol **Akses Admin** meminta password `Admin123`. Setelah benar, menu pengelolaan depot dibuka.
- Tombol ikon bulan/matahari di bagian atas mengganti mode siang dan malam. Pilihan tema tersimpan di browser.
- Kategori produk: Air Minum, Makanan, Minuman, Aksesoris Galon, dan Lainnya.

**Catatan keamanan:** password `Admin123` pada versi ini adalah kunci tampilan di sisi browser (front-end), bukan autentikasi server yang aman; orang yang memahami kode aplikasi dapat melewatinya. Jangan gunakan sebagai satu-satunya pengamanan untuk data dan transaksi produksi. Untuk penggunaan online, aktifkan Supabase Authentication + Row Level Security dan batasi perubahan data di server. Password ini membuka antarmuka admin, tetapi bukan pengganti login Supabase untuk operasi tulis database. Upload foto di Supabase Storage juga tetap memerlukan sesi akun staf yang sah.


## Pembaruan E-commerce
- Pembeli dapat melihat katalog, memilih produk melalui tombol **Beli**, mengisi data penerima, lalu memilih pembayaran QRIS atau COD.
- Admin membuka dashboard melalui tombol **Akses Admin** dengan password demo `Admin123`.
- Admin dapat membuka menu **Pengaturan Pembayaran**, mengunggah gambar barcode QRIS, mengaktifkan QRIS, dan mengatur nama merchant.
- Katalog mendukung berbagai jenis barang; kategori bawaan dapat dipilih saat menambahkan produk.
- Logo DepotKu tersedia di `depotku-logo.png`.

### Catatan penting sebelum produksi
1. Password `Admin123` di aplikasi ini adalah gerbang tampilan sisi-klien, bukan autentikasi aman. Jangan gunakan untuk melindungi data sensitif atau operasi produksi. Aktifkan Supabase Auth dan role admin untuk keamanan sebenarnya.
2. Foto QRIS pada paket ini disimpan di `localStorage` browser admin, sehingga belum otomatis tersinkron ke perangkat pelanggan lain. Untuk penggunaan online multi-perangkat, buat bucket Supabase Storage `payment-assets` dan tabel pengaturan pembayaran dengan kebijakan akses admin yang benar.
3. Pesanan QRIS berstatus menunggu verifikasi; aplikasi tidak memverifikasi pembayaran otomatis. Admin perlu memeriksa mutasi/merchant sebelum menandai lunas. COD dibayar saat barang diterima.
4. Jalankan ulang `supabase-schema.sql` pada proyek Supabase yang digunakan agar RPC menerima metode pembayaran yang dipilih.
