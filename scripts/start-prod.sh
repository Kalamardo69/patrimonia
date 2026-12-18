#!/usr/bin/env bash
# Arranca Patrimonia en modo PRODUCCIÓN en el puerto 3000 (para la vista previa).
# Producción = sin HMR ni bloqueos dev de Next.js: la hidratación del cliente
# funciona siempre, también a través del gateway de la vista previa.
# Uso: bash scripts/start-prod.sh   (tras `npx next build`)
set -e
cd /home/z/my-project/patrimonia

# detener cualquier servidor previo en el puerto 3000
pkill -f 'next start' 2>/dev/null || true
pkill -f 'next-server' 2>/dev/null || true
pkill -f 'next dev' 2>/dev/null || true
sleep 2

# servidor de producción separado de sesión (sobrevive al comando)
setsid nohup npx next start -H 0.0.0.0 -p 3000 > dev.log 2>&1 < /dev/null &

# esperar a que responda
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 http://localhost:3000/ || true)
  if [ "$code" = "200" ]; then
    echo "OK: servidor de producción listo en el puerto 3000"
    exit 0
  fi
  sleep 1
done
echo "ERROR: el servidor no respondió; últimas líneas del log:"
tail -20 dev.log
exit 1
