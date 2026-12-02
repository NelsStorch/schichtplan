import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { claimJob, runExclusive } from '../src/services/jobLock.js';
import { createTestApp, hasTestDb, resetDb } from './helpers.js';

describe.skipIf(!hasTestDb)('Job-Sperre zwischen Backend-Instanzen', () => {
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

  it('lässt einen Job nicht doppelt laufen, andere Jobs aber schon', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const first = runExclusive(app.prisma, 'test-job', async () => {
      await gate;
      return 'fertig';
    });
    await new Promise((r) => setTimeout(r, 300)); // erste Sperre sicher gesetzt

    const second = await runExclusive(app.prisma, 'test-job', async () => 'doppelt');
    const other = await runExclusive(app.prisma, 'anderer-job', async () => 'andere');
    expect(second).toEqual({ ran: false });
    expect(other).toEqual({ ran: true, value: 'andere' });

    release();
    expect(await first).toEqual({ ran: true, value: 'fertig' });
    // Danach ist die Sperre wieder frei
    expect(await runExclusive(app.prisma, 'test-job', async () => 'wieder')).toEqual({ ran: true, value: 'wieder' });
  });

  it('gibt die Sperre auch bei einem Fehler im Job frei', async () => {
    await expect(
      runExclusive(app.prisma, 'fehler-job', async () => {
        throw new Error('kaputt');
      })
    ).rejects.toThrow('kaputt');
    expect(await runExclusive(app.prisma, 'fehler-job', async () => 'ok')).toEqual({ ran: true, value: 'ok' });
  });

  it('läuft im ganzen Cluster nur einmal pro Intervall', async () => {
    const hour = 60 * 60 * 1000;
    expect(await runExclusive(app.prisma, 'stuendlich', async () => 1, { intervalMs: hour })).toEqual({ ran: true, value: 1 });
    // Zweite Instanz (oder derselbe Ticker eine Minute später): noch nicht fällig
    expect(await runExclusive(app.prisma, 'stuendlich', async () => 2, { intervalMs: hour })).toEqual({ ran: false });

    // Letzter Start vor über einer Stunde: wieder fällig
    await app.prisma.$executeRaw`UPDATE job_runs SET last_started_at = last_started_at - interval '61 minutes' WHERE name = 'stuendlich'`;
    expect(await runExclusive(app.prisma, 'stuendlich', async () => 3, { intervalMs: hour })).toEqual({ ran: true, value: 3 });
  });

  it('nur eine von vielen gleichzeitigen Anfragen bekommt den Lauf', async () => {
    const claims = await Promise.all(
      Array.from({ length: 10 }, () => claimJob(app.prisma, 'gleichzeitig', { intervalMs: 60 * 60 * 1000 }))
    );
    expect(claims.filter(Boolean)).toHaveLength(1);
  });

  it('übernimmt einen Lauf, dessen Lease abgelaufen ist (abgestürzte Instanz)', async () => {
    expect(await claimJob(app.prisma, 'absturz', { leaseMs: 60 * 1000 })).toBe(true);
    expect(await claimJob(app.prisma, 'absturz', { leaseMs: 60 * 1000 })).toBe(false);
    await app.prisma.$executeRaw`UPDATE job_runs SET locked_until = locked_until - interval '2 minutes' WHERE name = 'absturz'`;
    expect(await claimJob(app.prisma, 'absturz', { leaseMs: 60 * 1000 })).toBe(true);
  });
});
