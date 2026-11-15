# WFD Project 2

Aplikasi bounty hunter dengan backend Fastify, frontend Next.js, Prisma ORM 7, dan MySQL 8.

## Menjalankan dengan Docker (disarankan)

Pastikan Docker Desktop aktif. Perintah berikut menyiapkan secret lokal, membangun aplikasi, menerapkan migrasi database, dan menjalankan backend serta frontend. Jalankan dari PowerShell:

```powershell
cd D:\CODING\Node\rewrite\wfd-project-2

$JWT_SECRET = node -p "require('node:crypto').randomBytes(48).toString('hex')"
$COOKIE_SECRET = node -p "require('node:crypto').randomBytes(48).toString('hex')"
Set-Content -Path .env -Encoding ascii -Value "JWT_SECRET=$JWT_SECRET`nCOOKIE_SECRET=$COOKIE_SECRET"

docker compose up --build -d --wait
docker compose exec be npx prisma migrate status
docker compose exec be npm run db:seed
docker compose ps
```

Buka aplikasi melalui Caddy di [http://localhost](http://localhost). API tersedia di [http://localhost/api](http://localhost/api), dan dokumentasi API di [http://localhost/docs](http://localhost/docs). Jika port 80 sedang dipakai, tambahkan `CADDY_HTTP_PORT=8080` ke file `.env`, lalu buka `http://localhost:8080`.

Akun contoh: `admin1@bounty.com` / `admin123` dan `alice@bounty.com` / `user123`.

Lihat log backend:

```powershell
docker compose logs -f be
```

Tekan `Ctrl+C` untuk keluar dari tampilan log; container tetap berjalan. Untuk menghentikan aplikasi: `docker compose down`.

Secret disimpan dalam `.env` di root proyek dan tidak masuk Git. Jika MySQL volume sudah pernah dibuat dengan password berbeda dan muncul error P1000, password pada volume harus disamakan dengan `MYSQL_ROOT_PASSWORD` di Compose. Menghapus volume akan menghapus database lokal.

## Menjalankan lokal tanpa Docker

Gunakan Node.js 22.18+, npm, dan MySQL 8+. Buat database bernama `bounty_hunter`, lalu dari PowerShell jalankan:

```powershell
cd D:\CODING\Node\rewrite\wfd-project-2

mysql -u root -e "CREATE DATABASE IF NOT EXISTS bounty_hunter;"

$JWT_SECRET = node -p "require('node:crypto').randomBytes(48).toString('hex')"
$COOKIE_SECRET = node -p "require('node:crypto').randomBytes(48).toString('hex')"

cd be
npm install
npx prisma generate
npx prisma migrate dev
npm run db:seed
npm run dev
```
Backend berjalan di http://localhost:4000; dokumentasi API ada di http://localhost:4000/docs. Biarkan terminal backend tetap terbuka.

Jika npm melaporkan script dependency lain diblokir, setujui hanya paket yang tercantum di pesannya, lalu jalankan `npm install` lagi.

Untuk menjalankan backend dalam mode build:

```powershell
npm run build
npm start
```

Buka **PowerShell kedua** untuk frontend:

```powershell
cd D:\wfd-project-2\fe
Copy-Item .env.example .env.local
npm install
npm run dev
```
Untuk menjalankan frontend dalam mode build:

```powershell
npm run build
npm start
```

Buka [http://localhost:3000](http://localhost:3000). Backend berjalan di port `4000`.

## Prisma

Schema ada di `be/prisma/schema.prisma`; konfigurasi database CLI ada di `be/prisma.config.ts`.

```powershell
cd be
npx prisma generate       # generate Prisma Client
npx prisma migrate dev    # migrasi development
npx prisma migrate deploy # migrasi untuk deployment
npm run db:seed           # akun dan bounty contoh
npx prisma studio         # buka GUI database
```

Saat Docker dijalankan, backend otomatis menjalankan `prisma migrate deploy`. Untuk produksi, gunakan secret sendiri dan `migrate deploy`; jangan gunakan akun contoh.

## API

Semua endpoint menggunakan prefix `/api`. Login tetap memakai `login` (email atau username) dan `password`. Endpoint kompatibilitas mempertahankan format respons sukses `{ status, message, data }` dan error `{ status, message, errors }`.

| Akses | Method | Endpoint | Fungsi |
|---|---|---|---|
| Publik | GET | `/api/home` | Ringkasan halaman utama |
| Publik | POST | `/api/login`, `/api/register` | Login dan pendaftaran |
| User/Admin | POST | `/api/logout` | Keluar atau cabut bearer token |
| User/Admin | GET, PATCH | `/api/profile` | Lihat dan ubah profil |
| User/Admin | PUT | `/api/profile/password` | Ubah password |
| User | GET | `/api/bounties`, `/api/bounties/:id` | Jelajahi dan lihat bounty |
| User | POST | `/api/bounties` | Buat bounty dengan upload foto |
| Pemilik | PATCH, DELETE | `/api/bounties/:id` | Ubah atau hapus bounty sendiri |
| User | GET | `/api/my/bounties`, `/api/claims` | Bounty dan klaim milik sendiri |
| User | POST | `/api/bounties/:id/claim` | Klaim bounty terbuka |
| Admin | GET | `/api/admin/claims?status=pending` | Daftar dan filter klaim |
| Admin | POST | `/api/admin/claims/:id/approve`, `/api/admin/claims/:id/reject` | Verifikasi klaim |
| Admin | GET, DELETE | `/api/admin/bounties`, `/api/admin/bounties/:id` | Kelola semua bounty |
| User | GET, POST | `/api/withdrawals` | Riwayat dan pengajuan penarikan |

Endpoint privat menerima cookie sesi frontend atau header `Authorization: Bearer <token>`.
