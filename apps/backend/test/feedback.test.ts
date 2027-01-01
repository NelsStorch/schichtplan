import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mails: { to: string; messageHtml: string }[] = [];
vi.mock('../src/services/email.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/email.js')>();
  return {
    ...actual,
    sendGenericEmail: vi.fn(async (mail: { to: string; messageHtml: string }) => {
      mails.push(mail);
      return true;
    }),
  };
});

import { runDataRetention } from '../src/services/dataRetention.js';
import { authCookie, createTestApp, createUser, hasTestDb, inject, resetDb } from './helpers.js';

const encode = (data: unknown) => Buffer.from(JSON.stringify(data)).toString('base64url');

describe.skipIf(!hasTestDb)('Feedback', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    process.env.FEEDBACK_EMAIL = 'betrieb@example.com';
    process.env.PRIVACY_CONTACT_EMAIL = 'datenschutz@example.com';
    app = await createTestApp();
  });
  afterAll(async () => {
    delete process.env.FEEDBACK_EMAIL;
    delete process.env.PRIVACY_CONTACT_EMAIL;
    await app?.close();
  });
  beforeEach(async () => {
    mails.length = 0;
    await resetDb(app);
  });

  const submit = (data: unknown, cookie?: string) =>
    inject(app, { method: 'POST', url: '/api/feedback', payload: { payload: encode(data) }, cookie });

  it('speichert Feedback ohne Anmeldung und schickt eine Hinweis-Mail mit maskiertem HTML', async () => {
    const res = await submit({ type: 'BUG', message: '<script>x</script> für Zoë', location: 'Startseite', email: '' });
    expect(res.statusCode).toBe(201);
    const row = await app.prisma.feedback.findFirstOrThrow();
    expect(row).toMatchObject({
      type: 'BUG',
      status: 'NEW',
      message: '<script>x</script> für Zoë',
      location: 'Startseite',
      email: null,
      userId: null,
    });
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    expect(mails[0].to).toBe('betrieb@example.com');
    expect(mails[0].messageHtml).toContain('&lt;script&gt;');
    expect(mails[0].messageHtml).not.toContain('<script>');
  });

  it('verknüpft das Konto nur, wenn eine Antwort-Adresse angegeben ist', async () => {
    const user = await createUser(app);
    const cookie = authCookie(app, user);
    await submit({ type: 'IDEA', message: 'Mit Adresse', email: user.email }, cookie);
    await submit({ type: 'IDEA', message: 'Ohne Adresse', email: '' }, cookie);
    const rows = await app.prisma.feedback.findMany({ orderBy: { message: 'asc' } });
    expect(rows.map((r) => r.userId)).toEqual([user.id, null]);
    // Die Mails gehen im Hintergrund raus: abwarten, sonst landen sie im nächsten Test
    await vi.waitFor(() => expect(mails).toHaveLength(2));
  });

  it('lehnt ungültige Eingaben ab und verwirft Bots still', async () => {
    expect((await submit({ type: 'BUG', message: ' ' })).statusCode).toBe(400);
    expect((await submit({ type: 'XY', message: 'Hallo' })).statusCode).toBe(400);
    expect((await submit({ type: 'BUG', message: 'Hallo', email: 'keine-adresse' })).statusCode).toBe(400);
    expect((await submit(null)).statusCode).toBe(400);
    expect((await submit({ type: 'PRAISE', message: 'Spam', website: 'https://spam.example' })).statusCode).toBe(201);
    expect(await app.prisma.feedback.count()).toBe(0);
    expect(mails).toHaveLength(0);
  });

  it('bremst nach 10 Einsendungen pro Stunde', async () => {
    for (let i = 0; i < 10; i++) expect((await submit({ type: 'IDEA', message: `Idee ${i}` })).statusCode).toBe(201);
    expect((await submit({ type: 'IDEA', message: 'Idee 11' })).statusCode).toBe(429);
    expect(await app.prisma.feedback.count()).toBe(10);
  });

  it('zeigt und ändert Feedback nur für globale Admins', async () => {
    await submit({ type: 'QUESTION', message: 'Wie geht das?', email: 'a@example.com' });
    const { id } = await app.prisma.feedback.findFirstOrThrow();
    const helper = authCookie(app, await createUser(app));
    const url = `/api/admin/feedback/${id}`;
    expect((await inject(app, { method: 'GET', url: '/api/admin/feedback' })).statusCode).toBe(401);
    expect((await inject(app, { method: 'GET', url: '/api/admin/feedback', cookie: helper })).statusCode).toBe(403);
    expect((await inject(app, { method: 'PATCH', url, payload: { status: 'DONE' }, cookie: helper })).statusCode).toBe(403);
    expect((await inject(app, { method: 'DELETE', url, cookie: helper })).statusCode).toBe(403);

    const admin = authCookie(app, await createUser(app, { isGlobalAdmin: true }));
    expect((await inject(app, { method: 'PATCH', url, payload: { status: 'DONE' }, cookie: admin })).statusCode).toBe(200);
    const list = (await inject(app, { method: 'GET', url: '/api/admin/feedback?status=DONE', cookie: admin })).json();
    expect(list).toMatchObject({ total: 1, counts: { NEW: 0, IN_PROGRESS: 0, DONE: 1 } });
    expect(list.items[0]).toMatchObject({ id, email: 'a@example.com', user: null, status: 'DONE' });
    expect((await inject(app, { method: 'DELETE', url, cookie: admin })).statusCode).toBe(204);
    expect(await app.prisma.feedback.count()).toBe(0);
    // Das Protokoll lebt länger als das Feedback: weder Text noch Adresse
    const logs = await app.prisma.adminAuditLog.findMany();
    expect(logs).toHaveLength(2);
    expect(JSON.stringify(logs)).not.toMatch(/Wie geht das|a@example\.com/);
  });

  it('entfernt Konto und Adresse bei der Kontolöschung und löscht nach einem Jahr', async () => {
    const user = await createUser(app, { passwordHash: 'x' });
    const cookie = authCookie(app, user);
    await submit({ type: 'IDEA', message: 'Bleibt vorerst', email: 'andere@example.com' }, cookie);
    expect((await inject(app, { method: 'DELETE', url: '/api/auth/me', cookie })).statusCode).toBe(200);
    expect(await app.prisma.feedback.findFirstOrThrow()).toMatchObject({ userId: null, email: null });

    const day = 24 * 60 * 60 * 1000;
    expect((await runDataRetention(app.prisma, undefined, new Date(Date.now() + 364 * day))).feedback).toBe(0);
    expect((await runDataRetention(app.prisma, undefined, new Date(Date.now() + 366 * day))).feedback).toBe(1);
  });
});
