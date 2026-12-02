/**
 * Aufräumen des Zustands, den alle Backend-Instanzen teilen: abgelaufene Versuche der Versuchsbremsen
 * (services/rateLimit.ts) und abgelaufene Cevi.DB-Verknüpfungen (services/authSession.ts, enthalten
 * Profildaten aus der Cevi.DB und sollen nicht liegen bleiben). Läuft stündlich (server.ts).
 */
import type { PrismaClient } from '../db.js';
import { purgeExpiredPendingLinks } from './authSession.js';
import { purgeExpiredRateLimitHits } from './rateLimit.js';

export const SHARED_STATE_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

export async function cleanupSharedState(prisma: PrismaClient): Promise<{ rateLimitHits: number; pendingLinks: number }> {
  const rateLimitHits = await purgeExpiredRateLimitHits(prisma);
  const pendingLinks = await purgeExpiredPendingLinks(prisma);
  return { rateLimitHits, pendingLinks };
}
