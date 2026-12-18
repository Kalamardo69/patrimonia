# Patrimonia · Tu patrimonio en tiempo real

Aplicación web (PC + móvil, instalable como app en iPhone/Android) para seguir
todas tus inversiones en un solo lugar: **criptomonedas, acciones, ETFs, fondos,
inmuebles y préstamos**, con precios en tiempo real vía Yahoo Finance.

---

## Requisitos

- **Node.js 20 o superior** — https://nodejs.org (descarga la versión "LTS")
- npm (viene incluido con Node.js)

## Puesta en marcha (3 pasos)

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar variables de entorno y crear la base de datos
cp .env.example .env        # opcional: si no creas .env, se usa prisma/dev.db
npx prisma db push

# 3. Construir y arrancar
npx next build
npx next start
```

Abre http://localhost:3000, crea tu cuenta y pulsa **"Cargar cartera de ejemplo"**
para ver la app en acción con 8 posiciones y precios reales.

> Alternativa rápida en desarrollo: `npm run dev`
> (en tu máquina local funciona sin problema; solo da problemas detrás de
> ciertos proxies/iframes).

### Servidor standalone (autocontenido)

`bash scripts/build-prod.sh` compila y deja en `.next/standalone/` un servidor
autosuficiente con solo los módulos necesarios. Se arranca con:

```bash
DATABASE_URL="file:/ruta/absoluta/a/tu.db" node .next/standalone/server.js
```

Es el formato que usan los despliegues (Docker, VPS, etc.): no necesita
`node_modules` completo ni `.env` (las variables se exportan al arrancar).

## Instalársela en el móvil (PWA)

1. Abre la URL donde tengas servida la app en Safari (iPhone) o Chrome (Android).
2. iPhone: botón Compartir → **"Añadir a pantalla de inicio"**.
   Android: menú ⋮ → **"Instalar aplicación"**.
3. Se abre a pantalla completa como una app nativa, con la interfaz respetando
   los bordes de la muesca y el indicador de inicio.

## Estructura del proyecto

```
patrimonia/
├── prisma/
│   └── schema.prisma        # Modelo de datos (usuarios, activos, movimientos)
├── public/
│   ├── manifest.webmanifest # Manifest de la PWA
│   └── icon-192.png, icon-512.png, apple-touch-icon.png
├── scripts/
│   └── start-prod.sh        # Reinicia el servidor de producción
├── src/
│   ├── app/
│   │   ├── (app)/           # Área privada (requiere sesión)
│   │   │   ├── page.tsx         # Inicio: KPIs, evolución, asignación
│   │   │   ├── cartera/         # Posiciones: alta, editar, comprar/vender
│   │   │   ├── transacciones/   # Historial de movimientos
│   │   │   └── ajustes/         # Perfil y contraseña
│   │   ├── login/           # Acceso y registro
│   │   ├── api/
│   │   │   ├── auth/        # register / login / logout / password
│   │   │   ├── assets/      # CRUD de activos + cartera de ejemplo
│   │   │   ├── transactions/# Movimientos
│   │   │   ├── performance/ # Serie histórica del valor (Hoy…Todo)
│   │   │   ├── search/      # Buscador de símbolos (Yahoo)
│   │   │   ├── quote/       # Cotización individual
│   │   │   ├── stream/      # Precios en tiempo real (SSE)
│   │   │   └── me/          # Sesión actual
│   │   ├── layout.tsx       # HTML raíz + viewport/safe-areas
│   │   └── globals.css      # Tema, componentes y utilidades
│   ├── components/          # UI: tablas, gráficos, diálogos, shell…
│   ├── hooks/
│   │   └── useLivePrices.ts # Conexión SSE con deduplicación de ticks
│   └── lib/                 # Auth, DB, valoración, motor de precios…
├── .env.example             # Variables de entorno (todas opcionales)
└── package.json
```

## Datos y almacenamiento

- **Base de datos**: SQLite. Por defecto en `prisma/dev.db` (se crea con
  `prisma db push`); configurable con `DATABASE_URL` en `.env`
  (usa rutas absolutas: la CLI de Prisma y el servidor compilado resuelven
  las relativas contra directorios distintos). Las contraseñas se guardan
  con hash scrypt.
- **Sesión**: cookie `HttpOnly` + token Bearer de respaldo en el navegador,
  para que funcione tanto en pestaña normal como embebida.
- **Precios**: Yahoo Finance (cripto, acciones, ETFs) con reconexión
  automática; los activos manuales (inmuebles, préstamos, fondos) mantienen
  el valor introducido.

## Por qué GitHub Pages no sirve para esta app

GitHub Pages solo sirve archivos estáticos. Patrimonia necesita un
**servidor Node.js** en marcha (las rutas `/api/*`, la base de datos y las
sesiones se ejecutan en el servidor). Para publicarla necesitas un hosting
que ejecute Node: Vercel (con base de datos externa), Render, Railway, un
VPS… o el modo standalone descrito arriba (`node .next/standalone/server.js`).

## Tecnologías

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 ·
Prisma + SQLite · Recharts · Lucide Icons.

## Scripts útiles

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compila para producción |
| `npm start` | Sirve la compilación de producción |
| `npx prisma studio` | Explora/edita la base de datos en el navegador |
| `bash scripts/start-prod.sh` | Recompila el flujo: mata el servidor previo y relanza `next start` |
