import { parseLocale, getTranslator, type Locale } from '@schichtplan/i18n';
import { getVocabulary } from '@schichtplan/shared';
import crypto from 'node:crypto';
import type { PrismaClient } from '../db.js';
import { resolveJwtSecret } from '../plugins/jwt.js';
import { decryptSecret, encryptSecret, resolveTotpKey } from './twoFactor.js';
import {
  businessDayKey,
  toZurichInput,
  getOrganization,
  getOrganizationByDbType,
  type OrganizationType,
} from '@schichtplan/shared';

export interface CalendarShiftItem {
  uid: string;
  shiftId: string;
  title: string | null;
  category: string | null;
  description: string | null;
  taskTitle: string | null;
  startTime: Date;
  endTime: Date;
  eventId: string;
  eventTitle: string;
  eventSlug: string;
  departmentName: string;
  departmentSlug: string;
  departmentOrganization?: OrganizationType;
  isResponsible: boolean;
  responsibleRole: string | null;
}

export interface BuildFeedOptions {
  userDisplayName?: string | null;
  shifts: CalendarShiftItem[];
  domain?: string;
  locale?: Locale | string | null;
}

/** Formatiert ein Date im iCal-UTC-Format YYYYMMDDTHHmmssZ */
export function formatIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Escaped Sonderzeichen für iCal-Textfelder gemäss RFC 5545 */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Faltet iCal-Zeilen auf maximal 75 Bytes gemäss RFC 5545 §3.1 */
export function foldIcsLine(line: string): string {
  const maxBytes = 75;
  if (Buffer.byteLength(line, 'utf8') <= maxBytes) return line;

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const char of line) {
    const charBytes = Buffer.byteLength(char, 'utf8');
    if (currentBytes + charBytes > maxBytes) {
      chunks.push(current);
      current = ' ' + char;
      currentBytes = 1 + charBytes;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }

  if (current) chunks.push(current);
  return chunks.join('\r\n');
}

/** Erzeugt einen sicheren, zufälligen Token für den persönlichen Kalenderfeed */
export function generateCalendarToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

/** Für die Suche in der DB. Der Token hat 192 Bit Zufall, ein einfacher SHA-256 genügt deshalb. */
export function hashCalendarToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Schlüssel für die Kalender-Tokens, abgeleitet und damit getrennt vom 2FA-Schlüssel. Der erste verschlüsselt,
 * entschlüsselt wird mit jedem: So bleiben Links lesbar, wenn `TOTP_ENCRYPTION_KEY` erst später gesetzt wird
 * (bis dahin dient das JWT-Secret).
 */
function calendarTokenKeys(env: NodeJS.ProcessEnv = process.env): Buffer[] {
  const derive = (base: Buffer | string) => crypto.createHmac('sha256', base).update('calendar-token-key').digest();
  const keys = [derive(resolveJwtSecret(env))];
  const totpKey = resolveTotpKey(env);
  if (totpKey) keys.unshift(derive(totpKey));
  return keys;
}

export function encryptCalendarToken(token: string, env: NodeJS.ProcessEnv = process.env): string {
  return encryptSecret(token, calendarTokenKeys(env)[0]);
}

export function decryptCalendarToken(stored: string, env: NodeJS.ProcessEnv = process.env): string {
  for (const key of calendarTokenKeys(env)) {
    try {
      return decryptSecret(stored, key);
    } catch {
      // nächster Schlüssel
    }
  }
  throw new Error('Kalender-Token lässt sich nicht entschlüsseln (TOTP_ENCRYPTION_KEY oder JWT_SECRET geändert?)');
}

/** Spalten für einen Token: nur Hash und verschlüsselt, der Klartext-Altbestand wird geleert */
function calendarTokenColumns(token: string) {
  return {
    calendarToken: null,
    calendarTokenHash: hashCalendarToken(token),
    calendarTokenEnc: encryptCalendarToken(token),
  };
}

/** Ermittelt oder erstellt den Kalender-Token eines Benutzers */
export async function getOrCreateCalendarToken(
  prisma: PrismaClient,
  userId: string
): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { calendarToken: true, calendarTokenEnc: true },
  });

  // Noch nicht umgestellter Altbestand
  if (user?.calendarToken) return user.calendarToken;
  if (user?.calendarTokenEnc) return decryptCalendarToken(user.calendarTokenEnc);

  return resetCalendarToken(prisma, userId);
}

/** Erneuert den Kalender-Token (ungültigmachen alter Abos) */
export async function resetCalendarToken(
  prisma: PrismaClient,
  userId: string
): Promise<string> {
  const token = generateCalendarToken();
  await prisma.user.update({
    where: { id: userId },
    data: calendarTokenColumns(token),
  });
  return token;
}

const FEED_USER_SELECT = { id: true, firstName: true, lastName: true, nickname: true, locale: true } as const;

/** Person zu einem Kalender-Token aus der Feed-URL */
export async function findUserByCalendarToken(prisma: PrismaClient, token: string) {
  return (
    (await prisma.user.findUnique({ where: { calendarTokenHash: hashCalendarToken(token) }, select: FEED_USER_SELECT })) ??
    // Noch nicht umgestellter Altbestand
    (await prisma.user.findUnique({ where: { calendarToken: token }, select: FEED_USER_SELECT }))
  );
}

/** Stellt Klartext-Tokens auf Hash und Verschlüsselung um. Die Links bleiben gleich, Abos laufen weiter. */
export async function encryptLegacyCalendarTokens(prisma: PrismaClient): Promise<number> {
  const users = await prisma.user.findMany({
    where: { calendarToken: { not: null } },
    select: { id: true, calendarToken: true },
  });
  let converted = 0;
  for (const { id, calendarToken } of users) {
    if (!calendarToken) continue;
    // Nur, wenn der Token inzwischen nicht zurückgesetzt wurde
    const { count } = await prisma.user.updateMany({
      where: { id, calendarToken },
      data: calendarTokenColumns(calendarToken),
    });
    converted += count;
  }
  return converted;
}

/** Holt alle Einsätze (Schichten, Schichtleitung, Tagesleitung) eines Benutzers ab einem bestimmten Datum */
export async function getUserCalendarShifts(
  prisma: PrismaClient,
  userId: string,
  fromDate: Date = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
): Promise<CalendarShiftItem[]> {
  const [signups, shiftResp, dayResp] = await Promise.all([
    prisma.shiftSignup.findMany({
      where: {
        userId,
        shift: {
          endTime: { gte: fromDate },
        },
      },
      include: {
        task: { select: { id: true, title: true } },
        shift: {
          include: {
            event: {
              select: {
                id: true,
                title: true,
                slug: true,
                department: { select: { name: true, slug: true, organization: true } },
              },
            },
          },
        },
      },
    }),
    prisma.shiftResponsible.findMany({
      where: {
        userId,
        shift: {
          endTime: { gte: fromDate },
        },
      },
      include: {
        shift: {
          include: {
            event: {
              select: {
                id: true,
                title: true,
                slug: true,
                department: { select: { name: true, slug: true, organization: true } },
              },
            },
          },
        },
      },
    }),
    prisma.eventDayResponsible.findMany({
      where: {
        userId,
        event: {
          endDate: { gte: fromDate },
        },
      },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            dayCutoffTime: true,
            department: { select: { name: true, slug: true, organization: true } },
            shifts: {
              where: {
                endTime: { gte: fromDate },
              },
            },
          },
        },
      },
    }),
  ]);

  const map = new Map<string, CalendarShiftItem>();
  const orgDomain = (org?: OrganizationType) => (org ? getOrganizationByDbType(org).domain : 'cevi-schichtplan.ch');

  for (const su of signups) {
    map.set(su.shift.id, {
      uid: `shift-${su.shift.id}-${userId}@${orgDomain(su.shift.event.department.organization)}`,
      shiftId: su.shift.id,
      title: su.shift.title,
      category: su.shift.category,
      description: su.shift.description,
      taskTitle: su.task?.title || null,
      startTime: su.shift.startTime,
      endTime: su.shift.endTime,
      eventId: su.shift.event.id,
      eventTitle: su.shift.event.title,
      eventSlug: su.shift.event.slug,
      departmentName: su.shift.event.department.name,
      departmentSlug: su.shift.event.department.slug,
      departmentOrganization: su.shift.event.department.organization,
      isResponsible: false,
      responsibleRole: null,
    });
  }

  for (const sr of shiftResp) {
    const existing = map.get(sr.shift.id);
    if (existing) {
      existing.isResponsible = true;
      existing.responsibleRole = 'Schichtleitung';
    } else {
      map.set(sr.shift.id, {
        uid: `shift-${sr.shift.id}-${userId}@${orgDomain(sr.shift.event.department.organization)}`,
        shiftId: sr.shift.id,
        title: sr.shift.title,
        category: sr.shift.category,
        description: sr.shift.description,
        taskTitle: null,
        startTime: sr.shift.startTime,
        endTime: sr.shift.endTime,
        eventId: sr.shift.event.id,
        eventTitle: sr.shift.event.title,
        eventSlug: sr.shift.event.slug,
        departmentName: sr.shift.event.department.name,
        departmentSlug: sr.shift.event.department.slug,
        departmentOrganization: sr.shift.event.department.organization,
        isResponsible: true,
        responsibleRole: 'Schichtleitung',
      });
    }
  }

  for (const dr of dayResp) {
    const cutoff = dr.event.dayCutoffTime || '04:00';
    for (const s of dr.event.shifts) {
      const calendarDate = toZurichInput(s.startTime).slice(0, 10);
      const businessDate = businessDayKey(s.startTime, cutoff);
      if (calendarDate === dr.dayDate || businessDate === dr.dayDate) {
        const existing = map.get(s.id);
        if (existing) {
          existing.isResponsible = true;
          existing.responsibleRole = existing.responsibleRole
            ? `${existing.responsibleRole} & Tagesleitung`
            : 'Tagesleitung';
        } else {
          map.set(s.id, {
            uid: `shift-${s.id}-${userId}@${orgDomain(dr.event.department.organization)}`,
            shiftId: s.id,
            title: s.title,
            category: s.category,
            description: s.description,
            taskTitle: null,
            startTime: s.startTime,
            endTime: s.endTime,
            eventId: dr.event.id,
            eventTitle: dr.event.title,
            eventSlug: dr.event.slug,
            departmentName: dr.event.department.name,
            departmentSlug: dr.event.department.slug,
            departmentOrganization: dr.event.department.organization,
            isResponsible: true,
            responsibleRole: 'Tagesleitung',
          });
        }
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => a.startTime.getTime() - b.startTime.getTime()
  );
}

/**
 * Erzeugt einen gültigen RFC 5545 iCalendar-Feed für Webcal / Kalender-Abonnements.
 */
export function buildIcsFeed(options: BuildFeedOptions): string {
  const { userDisplayName, shifts, domain = 'cevi-schichtplan.ch', locale } = options;
  const l = (locale ? parseLocale(locale) : null) ?? 'de';
  const t = getTranslator(l, { namespace: 'emails' });
  const hostDomain = domain.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const baseOrg = getOrganization(hostDomain, l);
  const nowUtc = formatIcsUtc(new Date());
  const calName = userDisplayName
    ? `${baseOrg.name} (${userDisplayName})`
    : baseOrg.name;

  const rawLines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${baseOrg.name}//${l.toUpperCase()}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
    'X-WR-TIMEZONE:Europe/Zurich',
    'X-PUBLISHED-TTL:PT2H',
    'REFRESH-INTERVAL;VALUE=DURATION:PT2H',
  ];

  for (const s of shifts) {
    const leaderLabel = s.responsibleRole === 'Tagesleitung'
      ? t('ics.dayLeader')
      : s.responsibleRole === 'Schichtleitung'
        ? t('ics.shiftLeader')
        : (s.responsibleRole || t('ics.leadRole'));
    const rolePrefix = s.isResponsible ? `[${leaderLabel}] ` : '';
    const titlePart = s.title?.trim()
      ? `${s.title}${s.taskTitle && s.taskTitle !== s.title ? ` (${s.taskTitle})` : ''}`
      : (s.taskTitle || t('ics.shift', { shift: '' }).replace(/:\s*$/, ''));
    const summary = `${rolePrefix}${titlePart} · ${s.eventTitle}`;

    const isLocal = hostDomain.includes('localhost') || /^\d+\.\d+\.\d+\.\d+/.test(hostDomain);
    const org = s.departmentOrganization ? getOrganizationByDbType(s.departmentOrganization, l) : getOrganization(hostDomain, l);
    const vocab = getVocabulary(org.dbType, l);
    const isStaging = hostDomain.startsWith('dev.') || hostDomain.includes('.dev.');
    const effectiveHost = isLocal ? hostDomain : (isStaging ? `dev.${org.domain}` : org.domain);
    const eventUrl = isLocal
      ? `http://${hostDomain}/events/${s.eventSlug}`
      : `https://${s.departmentSlug}.${effectiveHost}/events/${s.eventSlug}`;

    const descParts = [
      s.isResponsible ? t('ics.role', { role: leaderLabel }) : null,
      s.taskTitle && s.taskTitle !== s.title ? t('ics.task', { task: s.taskTitle }) : null,
      s.category ? t('ics.category', { category: s.category }) : null,
      s.description,
      t('ics.event', { event: s.eventTitle }),
      `${vocab.department}: ${s.departmentName}`,
      t('ics.link', { url: eventUrl }),
    ].filter(Boolean) as string[];

    const description = descParts.join('\n');

    rawLines.push(
      'BEGIN:VEVENT',
      `UID:${s.uid}`,
      `DTSTAMP:${nowUtc}`,
      `DTSTART:${formatIcsUtc(s.startTime)}`,
      `DTEND:${formatIcsUtc(s.endTime)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      `LOCATION:${escapeIcsText(s.departmentName)}`,
      `URL:${eventUrl}`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'TRIGGER:-PT2H',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(t('ics.reminderSubject', { summary }))}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }

  rawLines.push('END:VCALENDAR');

  return rawLines.map(foldIcsLine).join('\r\n') + '\r\n';
}
