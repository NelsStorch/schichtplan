import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { encryptLegacyCalendarTokens, hashCalendarToken } from '../src/services/calendarFeed.js';
import { mergeUserInto } from '../src/services/mergeProfiles.js';
import {
  authCookie,
  createDepartment,
  createEvent,
  createShift,
  createTestApp,
  createUser,
  hasTestDb,
  inject,
  resetDb,
} from './helpers.js';

describe.skipIf(!hasTestDb)('Calendar Webcal Feed', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(async () => {
    await resetDb(app);
  });

  it('erzeugt und liefert Kalender-Token für angemeldeten Benutzer', async () => {
    const user = await createUser(app, { firstName: 'Robin', ceviName: 'Falk' });

    const res = await inject(app, {
      method: 'GET',
      url: '/api/calendar/token',
      cookie: authCookie(app, user),
    });

    expect(res.statusCode).toBe(200);
    const data = res.json();
    expect(data.token).toHaveLength(48);
    expect(data.webcalUrl).toContain(`webcal://`);
    expect(data.webcalUrl).toContain(`/api/calendar/${data.token}.ics`);
    expect(data.httpsUrl).toContain(`/api/calendar/${data.token}.ics`);

    // Bleibt beim erneuten Abruf gleich (lazy generated)
    const res2 = await inject(app, {
      method: 'GET',
      url: '/api/calendar/token',
      cookie: authCookie(app, user),
    });
    expect(res2.json().token).toBe(data.token);
  });

  it('speichert den Token nur als Hash und verschlüsselt', async () => {
    const user = await createUser(app, { firstName: 'Robin' });
    const res = await inject(app, { method: 'GET', url: '/api/calendar/token', cookie: authCookie(app, user) });
    const { token } = res.json();

    const stored = await app.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.calendarToken).toBeNull();
    expect(stored.calendarTokenHash).toBe(hashCalendarToken(token));
    expect(stored.calendarTokenEnc).toMatch(/^v1\./);
    expect(JSON.stringify(stored)).not.toContain(token);

    // Der Hash aus der DB ist kein gültiger Link
    const feed = await inject(app, { method: 'GET', url: `/api/calendar/${stored.calendarTokenHash}.ics` });
    expect(feed.statusCode).toBe(404);
  });

  it('stellt Klartext-Tokens um, Link und Abo bleiben gleich', async () => {
    const user = await createUser(app, { firstName: 'Robin' });
    const token = 'ab'.repeat(24);
    await app.prisma.user.update({ where: { id: user.id }, data: { calendarToken: token } });

    const expectWorking = async () => {
      const feed = await inject(app, { method: 'GET', url: `/api/calendar/${token}.ics` });
      expect(feed.statusCode).toBe(200);
      const shown = await inject(app, { method: 'GET', url: '/api/calendar/token', cookie: authCookie(app, user) });
      expect(shown.json().token).toBe(token);
    };
    await expectWorking();
    expect(await encryptLegacyCalendarTokens(app.prisma)).toBe(1);
    expect((await app.prisma.user.findUniqueOrThrow({ where: { id: user.id } })).calendarToken).toBeNull();
    await expectWorking();
    expect(await encryptLegacyCalendarTokens(app.prisma)).toBe(0);
  });

  it('übernimmt das Abo beim Zusammenführen zweier Konten', async () => {
    const source = await createUser(app, { firstName: 'Alt' });
    const target = await createUser(app, { firstName: 'Neu' });
    const res = await inject(app, { method: 'GET', url: '/api/calendar/token', cookie: authCookie(app, source) });
    const { token } = res.json();

    await mergeUserInto(app.prisma, source.id, target.id);

    const feed = await inject(app, { method: 'GET', url: `/api/calendar/${token}.ics` });
    expect(feed.statusCode).toBe(200);
    const shown = await inject(app, { method: 'GET', url: '/api/calendar/token', cookie: authCookie(app, target) });
    expect(shown.json().token).toBe(token);
  });

  it('kann Kalender-Token zurücksetzen', async () => {
    const user = await createUser(app, { firstName: 'Robin' });

    const first = await inject(app, {
      method: 'GET',
      url: '/api/calendar/token',
      cookie: authCookie(app, user),
    });
    const token1 = first.json().token;

    const resetRes = await inject(app, {
      method: 'POST',
      url: '/api/calendar/token/reset',
      cookie: authCookie(app, user),
    });
    expect(resetRes.statusCode).toBe(200);
    const token2 = resetRes.json().token;
    expect(token2).toHaveLength(48);
    expect(token2).not.toBe(token1);

    // Altes Token liefert 404
    const oldFeed = await inject(app, {
      method: 'GET',
      url: `/api/calendar/${token1}.ics`,
    });
    expect(oldFeed.statusCode).toBe(404);

    // Neues Token liefert 200
    const newFeed = await inject(app, {
      method: 'GET',
      url: `/api/calendar/${token2}.ics`,
    });
    expect(newFeed.statusCode).toBe(200);
  });

  it('liefert ics-Feed mit Schichten des Benutzers', async () => {
    const department = await createDepartment(app, { slug: 'illnau', name: 'Cevi Illnau-Effretikon' });
    const user = await createUser(app, { firstName: 'Tim', ceviName: 'Puma' });
    const event = await createEvent(app, department.id, { slug: 'chilbi-2026', title: 'Chilbi 2026' });

    const startTime = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    const endTime = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000);

    const shift = await createShift(app, event.id, {
      title: 'Kuchenverkauf',
      startTime,
      endTime,
    });

    await app.prisma.shiftSignup.create({
      data: {
        userId: user.id,
        shiftId: shift.id,
      },
    });

    const tokenRes = await inject(app, {
      method: 'GET',
      url: '/api/calendar/token',
      cookie: authCookie(app, user),
    });
    const token = tokenRes.json().token;

    const feedRes = await inject(app, {
      method: 'GET',
      url: `/api/calendar/${token}.ics`,
    });

    expect(feedRes.statusCode).toBe(200);
    expect(feedRes.headers['content-type']).toContain('text/calendar');
    expect(feedRes.payload).toContain('BEGIN:VCALENDAR');
    expect(feedRes.payload).toContain('X-WR-CALNAME:Cevi Schichtplan (Puma)');
    expect(feedRes.payload).toContain('SUMMARY:Kuchenverkauf · Chilbi');
    expect(feedRes.payload).toContain('LOCATION:Cevi Illnau-Effretikon');
    expect(feedRes.payload).toContain('END:VCALENDAR');
  });
});
