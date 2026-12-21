#!/usr/bin/env bash
#
# Deploy PSSP Node.js ke server Linux (systemd + nginx).
#
# Kenapa skrip ini ada: `npm ci` dan `prisma generate` pernah dilewatkan saat
# deploy, sehingga `npm run build` gagal ratusan TS2307/TS2694. Urutan di bawah
# adalah urutan yang benar, dan `npm ci` dari root menjalankan postinstall yang
# men-generate Prisma Client.
#
# Pakai:  bash deploy/deploy.sh
#
set -euo pipefail

# Akar repo = folder induk dari skrip ini (deploy/ ada di dalam repo).
# Di server: repo di /var/www/psspnode  ->  skrip di /var/www/psspnode/deploy/deploy.sh
AKAR_REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$AKAR_REPO"

echo "==> Deploy dari $AKAR_REPO"

# 1. Dependensi SEMUA workspace + Prisma Client (lewat postinstall root).
#    JANGAN `npm ci` di dalam server/ atau web/ — node_modules jadi parsial
#    (modul hoist ke root tak terpasang => TS2307 'recharts').
echo "==> npm ci (root, semua workspace)"
npm ci

# 2. Prisma Client. Postinstall sudah mengurusnya; ulangi sebagai jaring aman
#    bila .env baru saja diisi. Tanpa ini client tetap stub throw => TS2694.
echo "==> prisma generate"
npm run db:generate --workspace=server

# 3. Sinkronkan skema PostgreSQL.
#    Proyek tak menyimpan folder prisma/migrations — skema dikelola lewat DDL
#    idempoten. Tanpa langkah ini, server yang basis datanya di-restore sebelum
#    commit terakhir akan gagal 500 di setiap endpoint yang menyentuh DB
#    (mis. kolom users.must_change_password belum ada).
echo "==> sinkronisasi skema"
npm run db:ensure-schema --workspace=server

# 4. Build: shared -> server -> web (urutan penting).
echo "==> npm run build"
npm run build

# 5. Muat ulang layanan.
if command -v systemctl >/dev/null 2>&1; then
  echo "==> restart pssp.service"
  sudo systemctl restart pssp.service
  sudo systemctl --no-pager --lines=5 status pssp.service || true
else
  echo "!! systemctl tidak ada — jalankan layanan secara manual."
fi

echo "==> Deploy selesai."
