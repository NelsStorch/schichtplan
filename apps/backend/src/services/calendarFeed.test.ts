import { describe, expect, it } from 'vitest';
import {
  buildIcsFeed,
  decryptCalendarToken,
  encryptCalendarToken,
  escapeIcsText,
  foldIcsLine,
  formatIcsUtc,
  generateCalendarToken,
  type CalendarShiftItem,
} from './calendarFeed.js';

describe('calendarFeed', () => {
  it('formatIcsUtc formatiert Datum korrekt nach UTC', () => {
    const d = new Date('2026-10-25T14:30:00.000Z');
    expect(formatIcsUtc(d)).toBe('20261025T143000Z');
  });

  it('escapeIcsText maskiert Sonderzeichen korrekt', () => {
    const raw = 'Hallo, Welt; backslash \\ und \n neue Zeile';
    expect(escapeIcsText(raw)).toBe('Hallo\\, Welt\\; backslash \\\\ und \\n neue Zeile');
  });

  it('foldIcsLine bricht Zeilen über 75 Bytes mit Leerzeichen um', () => {
    const shortLine = 'SUMMARY:Kurzer Text';
    expect(foldIcsLine(shortLine)).toBe(shortLine);

    const longLine =
      'DESCRIPTION:Dies ist eine sehr lange Beschreibung fuer einen Einsatz beim Schichtplan, der definitiv ueber fuenfundsiebzig Bytes lang ist.';
    const folded = foldIcsLine(longLine);
    expect(folded).toContain('\r\n ');
    const lines = folded.split('\r\n');
    for (let i = 0; i < lines.length; i++) {
      expect(Buffer.byteLength(lines[i], 'utf8')).toBeLessThanOrEqual(75);
    }
  });

  it('generateCalendarToken generiert 48-stelligen Hex-String', () => {
    const token1 = generateCalendarToken();
    const token2 = generateCalendarToken();
    expect(token1).toHaveLength(48);
    expect(token2).toHaveLength(48);
    expect(token1).not.toBe(token2);
    expect(/^[0-9a-f]{48}$/.test(token1)).toBe(true);
  });

  it('Kalender-Token: verschlüsselt, wieder lesbar, auch wenn TOTP_ENCRYPTION_KEY später dazukommt', () => {
    const env = (extra: Record<string, string>) =>
      ({ NODE_ENV: 'production', JWT_SECRET: 'j'.repeat(40), ...extra }) as unknown as NodeJS.ProcessEnv;
    const withoutKey = env({});
    const withKey = env({ TOTP_ENCRYPTION_KEY: 'a1'.repeat(32) });
    const token = generateCalendarToken();

    const early = encryptCalendarToken(token, withoutKey);
    expect(early).not.toContain(token);
    expect(decryptCalendarToken(early, withoutKey)).toBe(token);
    expect(decryptCalendarToken(early, withKey)).toBe(token);

    const late = encryptCalendarToken(token, withKey);
    expect(decryptCalendarToken(late, withKey)).toBe(token);
    expect(() => decryptCalendarToken(late, withoutKey)).toThrow('entschlüsseln');
  });

  it('buildIcsFeed generiert valides iCal-Abonnement mit VEVENTs und VALARM', () => {
    const shifts: CalendarShiftItem[] = [
      {
        uid: 'shift-1-user-1@cevi-schichtplan.ch',
        shiftId: 'shift-1',
        title: 'Kuchenverkauf',
        category: 'Kiosk',
        description: 'Bitte Wechselgeld mitnehmen.',
        taskTitle: 'Kasse',
        startTime: new Date('2026-10-26T08:00:00.000Z'),
        endTime: new Date('2026-10-26T12:00:00.000Z'),
        eventId: 'evt-1',
        eventTitle: 'Chilbi 2026',
        eventSlug: 'chilbi-2026',
        departmentName: 'Cevi Illnau-Effretikon',
        departmentSlug: 'illnau',
        isResponsible: true,
        responsibleRole: 'Schichtleitung',
      },
    ];

    const ics = buildIcsFeed({
      userDisplayName: 'Inferno',
      shifts,
      domain: 'cevi-schichtplan.ch',
    });

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('VERSION:2.0');
    expect(ics).toContain('PRODID:-//Cevi Schichtplan//DE');
    expect(ics).toContain('X-WR-CALNAME:Cevi Schichtplan (Inferno)');
    expect(ics).toContain('REFRESH-INTERVAL;VALUE=DURATION:PT2H');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('UID:shift-1-user-1@cevi-schichtplan.ch');
    expect(ics).toContain('DTSTART:20261026T080000Z');
    expect(ics).toContain('DTEND:20261026T120000Z');
    expect(ics).toContain('SUMMARY:[Schichtleitung] Kuchenverkauf (Kasse) · Chilbi 2026');
    expect(ics).toContain('LOCATION:Cevi Illnau-Effretikon');
    expect(ics).toContain('https://illnau.cevi-schichtplan.ch/events/chilbi-2026');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('TRIGGER:-PT2H');
    expect(ics).toContain('END:VALARM');
    expect(ics).toContain('END:VEVENT');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics.endsWith('\r\n')).toBe(true);
  });

  it('buildIcsFeed unterstützt lokalisierte Feeds (z. B. Französisch)', () => {
    const shifts: CalendarShiftItem[] = [
      {
        uid: 'shift-fr-1@cevi-schichtplan.ch',
        shiftId: 'shift-fr-1',
        title: 'Stand crêpes',
        category: 'Kiosk',
        description: 'Apporter la monnaie.',
        taskTitle: 'Caisse',
        startTime: new Date('2026-10-26T08:00:00.000Z'),
        endTime: new Date('2026-10-26T12:00:00.000Z'),
        eventId: 'evt-1',
        eventTitle: 'Fête 2026',
        eventSlug: 'fete-2026',
        departmentName: 'Union Cadets Genève',
        departmentSlug: 'geneve',
        isResponsible: true,
        responsibleRole: 'Schichtleitung',
      },
    ];

    const ics = buildIcsFeed({
      userDisplayName: 'Inferno',
      shifts,
      domain: 'cevi-schichtplan.ch',
      locale: 'fr',
    });

    expect(ics).toContain('PRODID:-//Cevi Schichtplan//FR');
    expect(ics).toContain('SUMMARY:[Responsable de créneau] Stand crêpes (Caisse) · Fête 2026');
    expect(ics).toContain('Événement : Fête 2026');
    expect(ics).toContain('Section: Union Cade');
    expect(ics).toContain('https://geneve.cevi-schichtplan.ch/events/fete-2026');
  });
});

describe('deriveCalendarUrls', () => {
  it('übernimmt valide Subdomains und fällt bei manipulierten Host-Headern auf die Root-Domain zurück', async () => {
    const { deriveCalendarUrls } = await import('../routes/calendar.js');

    // Valider Aufruf
    const valid = deriveCalendarUrls(
      { headers: { host: 'illnau.cevi-schichtplan.ch' }, protocol: 'https' },
      'tok123'
    );
    expect(valid.httpsUrl).toBe('https://illnau.cevi-schichtplan.ch/api/calendar/tok123.ics');
    expect(valid.webcalUrl).toBe('webcal://illnau.cevi-schichtplan.ch/api/calendar/tok123.ics');

    // X-Forwarded-Host wird nicht beachtet (Host Header Injection / Poisoning)
    const forwarded = deriveCalendarUrls(
      { headers: { 'x-forwarded-host': 'evil.com', host: 'illnau.cevi-schichtplan.ch' }, protocol: 'https' },
      'tok123'
    );
    expect(forwarded.httpsUrl).toBe('https://illnau.cevi-schichtplan.ch/api/calendar/tok123.ics');

    // Pfadi- und Jubla-Domains werden ebenfalls akzeptiert
    const pfadi = deriveCalendarUrls(
      { headers: { host: 'schleife.pfadi-schichtplan.ch' }, protocol: 'https' },
      'tok123'
    );
    expect(pfadi.httpsUrl).toBe('https://schleife.pfadi-schichtplan.ch/api/calendar/tok123.ics');
    expect(pfadi.webcalUrl).toBe('webcal://schleife.pfadi-schichtplan.ch/api/calendar/tok123.ics');

    // Fremder Host fällt sicher auf die Root-Domain zurück
    const poisoned = deriveCalendarUrls({ headers: { host: 'evil.com' }, protocol: 'https' }, 'tok123');
    expect(poisoned.httpsUrl).toBe('https://cevi-schichtplan.ch/api/calendar/tok123.ics');
    expect(poisoned.webcalUrl).toBe('webcal://cevi-schichtplan.ch/api/calendar/tok123.ics');
  });
});
