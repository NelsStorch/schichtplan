/**
 * Versuchsbremsen (gleitendes Zeitfenster pro Schlüssel).
 *
 * Im Betrieb laufen mehrere Backend-Instanzen hinter Traefik, Anfragen landen abwechselnd auf allen.
 * Deshalb zählen die Bremsen in Postgres (`rate_limit_hits`), sonst gälte jedes Limit pro Instanz und
 * damit mehrfach. Gespeichert wird nur «Bremse:SHA-256(Schlüssel)», nie E-Mail oder IP im Klartext.
 * Alte Einträge räumt der Job `shared-state-cleanup` weg (services/sharedStateCleanup.ts).
 *
 * Ohne Datenbank (Unit-Tests) zählt dieselbe Bremse im Speicher (`createMemoryRateLimiter`).
 */
import { createHash } from 'node:crypto';
import type { PrismaClient } from '../db.js';

export interface RateLimiter {
  /** Zählt einen Versuch und meldet, ob damit das Limit überschritten ist */
  hit(key: string): Promise<boolean>;
  /** Ist das Limit schon erreicht (ohne zu zählen)? */
  isBlocked(key: string): Promise<boolean>;
  /** Versuche eines Schlüssels vergessen (z. B. nach erfolgreichem Login) */
  reset(key: string): Promise<void>;
  /**
   * Den zuletzt gezählten Versuch zurücknehmen. Für «zuerst zählen, dann prüfen»: So kommen auch
   * gleichzeitige Anfragen nicht an der Bremse vorbei, ein erfolgreicher Versuch zählt danach nicht.
   */
  undo(key: string): Promise<void>;
}

/** Dieselben Operationen synchron im Speicher eines Prozesses */
export interface MemoryRateLimiter {
  hit(key: string): boolean;
  isBlocked(key: string): boolean;
  reset(key: string): void;
  undo(key: string): void;
}

/**
 * Faktor für die Limits, nur für End-to-End-Tests: Dort melden sich viele Testkonten in kurzer Zeit
 * von derselben IP an. Mit NODE_ENV=production (Prod und Dev-Server) wirkt er nie.
 */
function testLimitFactor(): number {
  if (process.env.NODE_ENV === 'production') return 1;
  const factor = Number(process.env.E2E_RATE_LIMIT_FACTOR);
  return Number.isFinite(factor) && factor >= 1 ? factor : 1;
}

/* ------------------------------------------------------------------ gemeinsamer Speicher */

let store: PrismaClient | null = null;

/** Wird vom Prisma-Plugin gesetzt; null = nur im Speicher zählen */
export function setRateLimitStore(prisma: PrismaClient | null): void {
  store = prisma;
}

export function getRateLimitStore(): PrismaClient | null {
  return store;
}

const usedNames = new Set<string>();

/**
 * Bremse, die alle Backend-Instanzen teilen. `name` muss pro Bremse eindeutig sein (Teil des Schlüssels).
 */
export function createRateLimiter(name: string, windowMs: number, configuredMax: number): RateLimiter {
  if (usedNames.has(name) && process.env.NODE_ENV !== 'test') {
    throw new Error(`Versuchsbremse «${name}» ist doppelt definiert`);
  }
  usedNames.add(name);
  const max = Math.floor(configuredMax * testLimitFactor());
  const windowSeconds = windowMs / 1000;
  const memory = createMemoryRateLimiter(windowMs, configuredMax);
  const dbKey = (key: string) => `${name}:${createHash('sha256').update(key).digest('base64url')}`;

  const count = async (prisma: PrismaClient, k: string): Promise<number> => {
    const rows = await prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM rate_limit_hits
      WHERE key = ${k} AND hit_at > CURRENT_TIMESTAMP - ${windowSeconds}::double precision * interval '1 second'`;
    return rows[0]?.n ?? 0;
  };

  return {
    async hit(key) {
      const prisma = store;
      if (!prisma) return memory.hit(key);
      const k = dbKey(key);
      // Zuerst eintragen, dann zählen: Gleichzeitige Anfragen (auch auf anderen Instanzen) sehen sich
      // gegenseitig. Wer schon deutlich drüber ist, wird nicht mehr eingetragen (begrenzt die Tabelle).
      await prisma.$executeRaw`
        INSERT INTO rate_limit_hits (key)
        SELECT ${k}
        WHERE (SELECT count(*) FROM rate_limit_hits
               WHERE key = ${k} AND hit_at > CURRENT_TIMESTAMP - ${windowSeconds}::double precision * interval '1 second') <= ${max}`;
      return (await count(prisma, k)) > max;
    },
    async isBlocked(key) {
      const prisma = store;
      if (!prisma) return memory.isBlocked(key);
      return (await count(prisma, dbKey(key))) >= max;
    },
    async reset(key) {
      const prisma = store;
      if (!prisma) return memory.reset(key);
      await prisma.$executeRaw`DELETE FROM rate_limit_hits WHERE key = ${dbKey(key)}`;
    },
    async undo(key) {
      const prisma = store;
      if (!prisma) return memory.undo(key);
      const k = dbKey(key);
      await prisma.$executeRaw`
        DELETE FROM rate_limit_hits
        WHERE id = (SELECT id FROM rate_limit_hits WHERE key = ${k} ORDER BY id DESC LIMIT 1)`;
    },
  };
}

/** Grösstes Zeitfenster aller Bremsen (24 h) plus Reserve: ältere Einträge zählen nie mehr */
export const RATE_LIMIT_RETENTION_MS = 25 * 60 * 60 * 1000;

/** Abgelaufene Versuche löschen (Job shared-state-cleanup) */
export async function purgeExpiredRateLimitHits(prisma: PrismaClient): Promise<number> {
  return prisma.$executeRaw`
    DELETE FROM rate_limit_hits
    WHERE hit_at < CURRENT_TIMESTAMP - ${RATE_LIMIT_RETENTION_MS / 1000}::double precision * interval '1 second'`;
}

/* ------------------------------------------------------------------ nur im Speicher */

export function createMemoryRateLimiter(
  windowMs: number,
  configuredMax: number,
  now: () => number = Date.now,
  maxKeys = 10_000
): MemoryRateLimiter {
  const max = Math.floor(configuredMax * testLimitFactor());
  const attempts = new Map<string, number[]>();
  let lastCleanup = now();

  function cleanup(t: number) {
    for (const [k, times] of attempts) {
      if (times.every((time) => t - time >= windowMs)) attempts.delete(k);
    }
    lastCleanup = t;
  }

  function recent(key: string, t: number): number[] {
    if (t - lastCleanup > windowMs) {
      cleanup(t);
    }
    return (attempts.get(key) ?? []).filter((time) => t - time < windowMs);
  }

  return {
    hit(key) {
      const t = now();
      const times = recent(key, t);

      // Verhindere unbegrenztes Speicherwachstum bei Denial-of-Service-Angriffen
      if (attempts.size >= maxKeys && !attempts.has(key)) {
        cleanup(t);
        if (attempts.size >= maxKeys) {
          const oldestKey = attempts.keys().next().value;
          if (oldestKey !== undefined) attempts.delete(oldestKey);
        }
      }

      times.push(t);
      attempts.set(key, times);
      return times.length > max;
    },
    isBlocked(key) {
      return recent(key, now()).length >= max;
    },
    reset(key) {
      attempts.delete(key);
    },
    undo(key) {
      const times = attempts.get(key);
      if (!times) return;
      times.pop();
      if (times.length === 0) attempts.delete(key);
    },
  };
}
