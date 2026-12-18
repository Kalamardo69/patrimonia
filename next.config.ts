import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Servidor autosuficiente (.next/standalone/server.js) para despliegues:
  // incluye solo los node_modules necesarios en producción.
  output: "standalone",
  // La vista previa se sirve tras un gateway con otro dominio: permitir
  // ese origen para HMR/recursos en desarrollo.
  allowedDevOrigins: ["*.space-z.ai"],
  // Autenticación por cookies en server components ⇒ rutas dinámicas
  // (cacheComponents/partialPrefetching del scaffold se desactivan).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
          { key: "X-DNS-Prefetch-Control", value: "on" },
        ],
      },
    ];
  },
};

export default nextConfig;
