#!/usr/bin/env bash
# Arranca Patrimonia en producción (servidor standalone de Next.js).
set -e
cd /home/z/my-project/patrimonia

pkill -f 'next start' 2>/dev/null || true
pkill -f 'next-server' 2>/dev/null || true
pkill -f 'next dev' 2>/dev/null || true
pkill -f 'standalone/server.js' 2>/dev/null || true
sleep 2

# La base de datos local (ruta absoluta; el servidor standalone no lee .env).
export DATABASE_URL="file:/home/z/my-project/patrimonia/prisma/dev.db"

setsid nohup node .next/standalone/server.js > dev.log 2>&1 < /dev/null &

for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 http://localhost:3000/ || true)
  [ "$code" = "200" ] && echo "OK: servidor de producción listo en el puerto 3000" && exit 0
  sleep 1
done
echo "ERROR"; tail -20 dev.log; exit 1
