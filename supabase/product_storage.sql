-- Jalankan file ini di Supabase SQL Editor untuk mengaktifkan unggah foto produk.
-- Berkas publik dapat ditampilkan di katalog; staf yang login hanya dapat mengunggah
-- ke folder products/<user-id>/ miliknya.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "staff can upload product images" on storage.objects;
create policy "staff can upload product images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-images'
  and (storage.foldername(name))[1] = 'products'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);
