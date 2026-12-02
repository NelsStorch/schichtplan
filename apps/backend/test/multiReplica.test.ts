/**
 * Zustand, den mehrere Backend-Instanzen teilen: Versuchsbremsen, Cevi.DB-Verknüpfungen und
 * Signale über LISTEN/NOTIFY (Live-Events, Cache). Läuft gegen die Test-DB.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRateLimiter, purgeExpiredRateLimitHits } from '../src/services/rateLimit.js';
import {
  consumePendingLink,
  createPendingLink,
  readPendingLink,
  recordFailedLinkAttempt,
} from '../src/services/authSession.js';
import { CLUSTER_CHANNEL, INSTANCE_ID, onClusterMessage } from '../src/services/clusterBus.js';
import { cleanupSharedState } from '../src/services/sharedStateCleanup.js';
import { createTestApp, createUser, hasTestDb, resetDb } from './helpers.js';

describe.skipIf(!hasTestDb)('Mehrere Backend-Instanzen', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });
  beforeEach(async () => {
    await resetDb(app);
  });
  afterAll(async () => {
    await app?.close();
  });

  describe('Versuchsbremsen in der DB', () => {
    it('zählt über «Instanzen» hinweg und speichert keine Klartext-Schlüssel', async () => {
      // Zwei Bremsen mit gleichem Namen = dieselbe Bremse auf zwei Instanzen
      const podA = createRateLimiter('test.login', 60_000, 3);
      const podB = createRateLimiter('test.login', 60_000, 3);
      expect(await podA.hit('anna@example.ch')).toBe(false);
      expect(await podB.hit('anna@example.ch')).toBe(false);
      expect(await podA.hit('anna@example.ch')).toBe(false);
      expect(await podB.isBlocked('anna@example.ch')).toBe(true);
      expect(await podB.hit('anna@example.ch')).toBe(true);
      expect(await podA.hit('bruno@example.ch')).toBe(false);

      const keys = await app.prisma.rateLimitHit.findMany({ select: { key: true } });
      expect(keys.every((k) => k.key.startsWith('test.login:') && !k.key.includes('@'))).toBe(true);
    });

    it('lässt gleichzeitige Versuche nicht an der Bremse vorbei', async () => {
      const limiter = createRateLimiter('test.parallel', 60_000, 5);
      const results = await Promise.all(Array.from({ length: 20 }, () => limiter.hit('ip')));
      expect(results.filter((blocked) => !blocked).length).toBeLessThanOrEqual(5);
      // Wer weit drüber ist, füllt die Tabelle nicht weiter
      expect(await app.prisma.rateLimitHit.count()).toBeLessThan(20);
    });

    it('nimmt mit undo den letzten Versuch zurück und vergisst mit reset alles', async () => {
      const limiter = createRateLimiter('test.undo', 60_000, 1);
      await limiter.hit('k');
      expect(await limiter.isBlocked('k')).toBe(true);
      await limiter.undo('k');
      expect(await limiter.isBlocked('k')).toBe(false);
      await limiter.hit('k');
      await limiter.reset('k');
      expect(await limiter.isBlocked('k')).toBe(false);
    });

    it('vergisst Versuche ausserhalb des Zeitfensters, der Aufräum-Job löscht sie', async () => {
      const limiter = createRateLimiter('test.window', 60_000, 1);
      await limiter.hit('k');
      await app.prisma.$executeRaw`UPDATE rate_limit_hits SET hit_at = hit_at - interval '2 minutes'`;
      expect(await limiter.isBlocked('k')).toBe(false);
      await app.prisma.$executeRaw`UPDATE rate_limit_hits SET hit_at = hit_at - interval '26 hours'`;
      expect(await purgeExpiredRateLimitHits(app.prisma)).toBe(1);
    });
  });

  describe('Cevi.DB-Verknüpfung in der DB', () => {
    it('ist auf jeder Instanz lesbar, speichert nur den Token-Hash und wird genau einmal eingelöst', async () => {
      const user = await createUser(app, { email: 'link@example.ch' });
      const token = await createPendingLink(app.prisma, {
        profile: { id: 42, email: 'link@example.ch' },
        returnTo: '/start',
        tenantSlug: 'wetzikon',
        userId: user.id,
        provider: 'CEVI',
        invite: null,
      });
      const rows = await app.prisma.pendingAccountLink.findMany();
      expect(rows).toHaveLength(1);
      expect(rows[0].tokenHash).not.toBe(token);

      const link = await readPendingLink(app.prisma, token);
      expect(link).toMatchObject({ userId: user.id, returnTo: '/start', profile: { id: 42 }, failedAttempts: 0 });

      expect(await recordFailedLinkAttempt(app.prisma, token)).toBe(1);
      expect(await recordFailedLinkAttempt(app.prisma, token)).toBe(2);

      const [a, b] = await Promise.all([consumePendingLink(app.prisma, token), consumePendingLink(app.prisma, token)]);
      expect([a, b].filter(Boolean)).toHaveLength(1);
      expect(await readPendingLink(app.prisma, token)).toBeNull();
    });

    it('läuft ab und wird vom Aufräum-Job gelöscht', async () => {
      const user = await createUser(app, { email: 'alt@example.ch' });
      const token = await createPendingLink(app.prisma, {
        profile: {},
        returnTo: null,
        tenantSlug: null,
        userId: user.id,
      });
      await app.prisma.pendingAccountLink.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      expect(await consumePendingLink(app.prisma, token)).toBe(false);
      expect(await cleanupSharedState(app.prisma)).toMatchObject({ pendingLinks: 1 });
    });
  });

  describe('Cluster-Bus über LISTEN/NOTIFY', () => {
    it('stellt Nachrichten einer anderen Instanz zu', async () => {
      const received: unknown[] = [];
      const off = onClusterMessage('cache', (message) => received.push(message));
      // Die Test-App hört wie im Betrieb über ihr Cluster-Bus-Plugin mit (eigene Verbindung mit LISTEN)
      try {
        await new Promise((r) => setTimeout(r, 500)); // Listener sicher verbunden
        const other = JSON.stringify({ from: 'andere-instanz', kind: 'cache', org: 'CEVI', slug: 'x' });
        const own = JSON.stringify({ from: INSTANCE_ID, kind: 'cache', org: 'CEVI', slug: 'eigen' });
        await app.prisma.$executeRaw`SELECT pg_notify(${CLUSTER_CHANNEL}, ${other})`;
        await app.prisma.$executeRaw`SELECT pg_notify(${CLUSTER_CHANNEL}, ${own})`;
        await new Promise((r) => setTimeout(r, 500));
        expect(received).toEqual([{ kind: 'cache', org: 'CEVI', slug: 'x' }]);
      } finally {
        off();
      }
    });
  });
});
