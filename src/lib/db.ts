import { PrismaClient } from '@prisma/client';
import path from 'path';

// Ruta por defecto: prisma/dev.db relativa al directorio del proyecto.
// Se usa cuando no hay DATABASE_URL definida (p. ej. clon nuevo sin .env).
// En despliegue, el start.sh exporta una ruta absoluta bajo $DATA_DIR y
// esta línea no aplica.
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = `file:${path.join(process.cwd(), 'prisma', 'dev.db')}`;
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['error', 'warn'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;
