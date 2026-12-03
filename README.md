# RAP Komputer POS

Sistem kasir sederhana untuk penjualan aksesori laptop dan pencatatan tiket service. Dibangun dengan TanStack Start, React, TypeScript, dan Supabase.

## Menjalankan aplikasi

1. Pasang Node.js 20 atau lebih baru.
2. Jalankan `npm install` lalu `npm run dev`.
3. Tanpa kredensial Supabase, aplikasi berjalan dalam mode demo dengan data produk contoh.

## Menghubungkan Supabase

1. Buat proyek Supabase, lalu jalankan isi `supabase/schema.sql` di SQL Editor.
2. Salin `.env.example` ke `.env` dan isi URL proyek serta anon/publishable key.
3. Buat akun staf melalui Authentication → Users di dashboard Supabase. Aplikasi hanya menerima login password untuk akun staf yang dibuat administrator.
4. Jalankan ulang dev server dan masuk dengan akun tersebut.

Kunci `service_role` tidak boleh dipasang di aplikasi browser. Skema mengaktifkan RLS dan memberi akses tabel hanya kepada pengguna terautentikasi. Batasi akses staf dan kebijakan tabel lebih lanjut sesuai kebutuhan cabang sebelum penggunaan produksi.

## Data yang disiapkan

- `products`: katalog produk dan stok.
- `sales` dan `sale_items`: transaksi penjualan beserta rinciannya.
- `service_tickets`: tiket service perangkat.

## Fitur operasional tambahan

Jalankan `supabase/operational_features.sql` paling akhir di Supabase SQL Editor, setelah `schema.sql` dan migrasi SQL lain yang dipakai proyek. Migrasi ini menambahkan audit stok, checkout stok transaksional, retur dengan pengembalian diskon proporsional, status waktu tiket, token pelacakan publik, dan peran staf. Jalankan migrasi ini sebelum memakai versi aplikasi terbaru. Akun yang belum diberi peran akan dianggap `kasir`; tetapkan administrator dari SQL Editor, misalnya:

```sql
insert into public.staff_roles (user_id, role)
select id, 'admin' from auth.users where email = 'admin@contoh.com'
on conflict (user_id) do update set role = excluded.role;
```

Menu Inventori menyediakan ambang stok minimum dan riwayat perubahan stok. Menu Pengaturan menyediakan ekspor cadangan JSON. Menu Laporan menyediakan ekspor CSV. Kasir mendukung diskon nominal dan invoice mendukung pencatatan retur. Pelanggan bisa mencari status dan posisi antrean dari nomor tiket di `/tracking`, atau membuka tautan QR langsung di `/tracking/{token}` tanpa login. Status diperbarui otomatis setiap menit.
