/**
 * Prisma-Client (Prisma 7): generiert nach src/generated/prisma, Verbindung über den pg-Treiber-Adapter.
 * Alle Importe von PrismaClient/Prisma laufen über diese Datei.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { RetryingPool } from './dbPool.js';
import { PrismaClient } from './generated/prisma/client.js';

export { Prisma, PrismaClient } from './generated/prisma/client.js';
export type { Department, Locale, OrganizationType } from './generated/prisma/client.js';

/** Ohne diese Grenzen warten Anfragen bei einer hängenden Datenbank unbegrenzt (Vorgabe des pg-Treibers: 0) */
const DB_CONNECTION_TIMEOUT_MS = 5_000;
const DB_STATEMENT_TIMEOUT_MS = 30_000;

export function createPrismaClient(options: { log?: ('warn' | 'error')[] } = {}) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL fehlt');
  // Eigener Pool: wiederholt den Verbindungsaufbau kurz, damit ein Switchover/Failover von pg-prod (einige Sekunden
  // ohne rw-Endpoint) nicht als P1001 bei den Nutzern ankommt
  const pool = new RetryingPool({
    connectionString,
    connectionTimeoutMillis: DB_CONNECTION_TIMEOUT_MS,
    statement_timeout: DB_STATEMENT_TIMEOUT_MS,
  });
  const adapter = new PrismaPg(pool, { disposeExternalPool: true });
  return new PrismaClient({ adapter, log: options.log });
}
