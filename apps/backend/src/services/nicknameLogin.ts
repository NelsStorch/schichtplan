import type { PrismaClient } from '../db.js';
import { createRateLimiter } from './rateLimit.js';
import { errorTranslator, type ErrorTranslator } from '../plugins/i18n.js';

/**
 * Spitznamen-Profile (Cevi-Name, Pfadiname, Leitername): Konten ohne Hitobito und ohne Passwort.
 * Sie melden sich nur an einer Abteilung mit Spitzname + Geburtsdatum an. Weil Geburtsdaten unter
 * Bekannten kein Geheimnis sind, dürfen solche Profile keine Rechte haben (nur Helfer*in).
 */
export function isNicknameProfile(user: { passwordHash?: string | null; providerId?: string | null; ceviDbId?: number | null }): boolean {
  const hasProvider = Boolean(user.providerId) || Boolean(user.ceviDbId);
  return user.passwordHash === null && !hasProvider;
}
export const isCeviNameProfile = isNicknameProfile;

export const NICKNAME_ROLE_ERROR =
  'Diese Person hat nur ein Spitznamen-Profil. Für Rechte im OK oder in der Abteilung braucht sie ein Konto mit Verbands-Login (Hitobito) oder mit E-Mail und Passwort.';
export const CEVINAME_ROLE_ERROR = NICKNAME_ROLE_ERROR;

/** Geburtsdatum JJJJ-MM-TT als Tagesbereich (UTC), damit auch anders gespeicherte Uhrzeiten passen */
function dayRange(birthDate: string) {
  const start = new Date(`${birthDate}T00:00:00Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { gte: start, lt: end };
}

/**
 * Alle Konten der Abteilung (Heimabteilung oder Mitglied) mit diesem Cevi-Namen (ohne Gross/Klein)
 * und Geburtsdatum. Älteste zuerst, damit die Wahl bei Altlasten stabil bleibt.
 */
export async function findCeviNameMatches(
  prisma: Pick<PrismaClient, 'user'>,
  departmentId: string,
  ceviName: string,
  birthDate: string
) {
  return prisma.user.findMany({
    where: {
      nickname: { equals: ceviName.trim(), mode: 'insensitive' },
      birthDate: dayRange(birthDate),
      OR: [{ homeDepartmentId: departmentId }, { memberships: { some: { departmentId } } }],
    },
    select: {
      id: true,
      passwordHash: true,
      providerId: true,
      isGlobalAdmin: true,
      memberships: { select: { role: true, permissions: true } },
      organizedEvents: { select: { id: true }, take: 1 },
    },
    orderBy: { createdAt: 'asc' },
  });
}

type Match = Awaited<ReturnType<typeof findCeviNameMatches>>[number];

/** Hat das Konto irgendwo Rechte? Dann reicht Cevi-Name + Geburtsdatum nicht. */
export function hasRights(user: Match): boolean {
  return (
    user.isGlobalAdmin ||
    user.memberships.some((m) => m.role === 'ADMIN' || m.permissions.length > 0) ||
    user.organizedEvents.length > 0
  );
}

/** Ergebnis der Suche: Profil zum Anmelden, oder womit sich die Person stattdessen anmelden muss. */
export function pickCeviNameMatch(
  matches: Match[]
): { kind: 'LOGIN'; userId: string } | { kind: 'USE_CEVIDB' } | { kind: 'USE_PASSWORD' } | { kind: 'NONE' } {
  const open = matches.find((m) => isCeviNameProfile(m) && !hasRights(m));
  if (open) return { kind: 'LOGIN', userId: open.id };
  if (matches.some((m) => Boolean(m.providerId) || Boolean((m as { ceviDbId?: number | null }).ceviDbId))) return { kind: 'USE_CEVIDB' };
  if (matches.some((m) => Boolean(m.passwordHash))) return { kind: 'USE_PASSWORD' };
  // Cevi-Name-Profil mit Rechten (aus der Zeit vor dieser Regel): nur noch über ein richtiges Konto
  if (matches.length > 0) return { kind: 'USE_PASSWORD' };
  return { kind: 'NONE' };
}

/* ------------------------------------------------------------------ OK ernennen */

/**
 * Person fürs OK finden (per ID, E-Mail oder Cevi-Name). Cevi-Namen sind nicht eindeutig: gesucht
 * wird nur unter Konten mit Cevi.DB oder Passwort, bei mehreren zuerst in der eigenen Abteilung.
 * Reine Cevi-Name-Profile bekommen keine OK-Rolle.
 */
export async function resolveOrganizerUser(
  prisma: Pick<PrismaClient, 'user'>,
  departmentId: string,
  who: { userId?: string; nickname?: string; ceviName?: string; email?: string },
  t: ErrorTranslator = errorTranslator('de')
): Promise<{ user: { id: string } } | { error: string; status: number }> {
  let user: { id: string; passwordHash: string | null; providerId: string | null } | null = null;
  const select = { id: true, passwordHash: true, providerId: true } as const;

  const nick = (who.nickname || who.ceviName)?.trim();

  if (who.userId) {
    user = await prisma.user.findUnique({ where: { id: who.userId }, select });
  } else if (who.email) {
    user = await prisma.user.findUnique({ where: { email: who.email.trim().toLowerCase() }, select });
  } else if (nick) {
    const name = nick;
    const candidates = await prisma.user.findMany({
      where: {
        nickname: { equals: name, mode: 'insensitive' },
        OR: [{ passwordHash: { not: null } }, { providerId: { not: null } }],
      },
      select: { ...select, homeDepartmentId: true, memberships: { select: { departmentId: true } } },
    });
    const local = candidates.filter(
      (c) => c.homeDepartmentId === departmentId || c.memberships.some((m) => m.departmentId === departmentId)
    );
    const pick = local;
    if (pick.length === 1) {
      user = pick[0];
    } else if (local.length > 1) {
      return {
        error: t('team.ambiguousNickname', { name }),
        status: 409,
      };
    } else {
      const onlyProfile = await prisma.user.count({
        where: {
          nickname: { equals: name, mode: 'insensitive' },
          OR: [{ homeDepartmentId: departmentId }, { memberships: { some: { departmentId } } }],
        },
      });
      if (onlyProfile > 0) return { error: t('people.nicknameProfileNoRoles'), status: 400 };
    }
  }

  if (!user) return { error: t('team.personNeedsAccount'), status: 404 };
  if (isCeviNameProfile(user)) return { error: t('people.nicknameProfileNoRoles'), status: 400 };
  return { user: { id: user.id } };
}

/* ------------------------------------------------------------------ Versuchsbremse */

/* Bremse gegen das Durchprobieren von Geburtsdaten, geteilt über alle Instanzen (siehe rateLimit.ts) */
const ipLimiter = createRateLimiter('nicknameLogin.ipLimiter', 10 * 60 * 1000, 30);
const missLimiter = createRateLimiter('nicknameLogin.missLimiter', 15 * 60 * 1000, 8);
/** Über den Tag: sonst reichen 8 pro Viertelstunde, um in einer Woche jedes Geburtsdatum durchzuprobieren */
const dailyMissLimiter = createRateLimiter('nicknameLogin.dailyMissLimiter', 24 * 60 * 60 * 1000, 20);

/** Alle Anfragen pro IP: 30 in 10 Minuten. true = zu viele */
export function tooManyRequests(ip: string): Promise<boolean> {
  return ipLimiter.hit(ip);
}

const nameKey = (departmentId: string, ceviName: string) => `${departmentId}:${ceviName.trim().toLowerCase()}`;

/**
 * Versuch für diesen Cevi-Namen und diese Abteilung anmelden (unabhängig von der IP). true = gesperrt:
 * 8 Fehlversuche in 15 Minuten oder 20 am Tag. Muss VOR der Suche laufen: Sonst käme ein richtiges
 * Geburtsdatum trotz Sperre durch, und die Sperre verriete nur, welche Daten falsch sind.
 * Der Versuch zählt sofort («zuerst zählen, dann prüfen»), damit gleichzeitige Anfragen, auch auf
 * anderen Instanzen, nicht alle durch die Bremse kommen.
 * Ein Versuch, der kein Fehlversuch war, wird mit releaseCeviNameAttempt zurückgenommen.
 */
export async function claimCeviNameAttempt(departmentId: string, ceviName: string): Promise<boolean> {
  const key = nameKey(departmentId, ceviName);
  if (await missLimiter.hit(key)) return true;
  if (await dailyMissLimiter.hit(key)) {
    await missLimiter.undo(key);
    return true;
  }
  return false;
}

/**
 * Versuch zurücknehmen, wenn er kein Fehlversuch war (Login geklappt oder neues Profil angelegt).
 * Als Fehlversuch zählen: kein Profil, oder ein geschütztes Konto (Cevi.DB/Passwort), weil die Antwort
 * verrät, dass Name und Geburtsdatum zu einem Konto passen.
 */
export async function releaseCeviNameAttempt(departmentId: string, ceviName: string): Promise<void> {
  const key = nameKey(departmentId, ceviName);
  await missLimiter.undo(key);
  await dailyMissLimiter.undo(key);
}

export const RATE_LIMIT_ERROR = 'Zu viele Versuche. Bitte warte ein paar Minuten und versuch es dann nochmals.';

// Neutrale Aliase für Multi-Verband (Pfadi, Jubla, Vereine)
export const findNicknameMatches = findCeviNameMatches;
export const pickNicknameMatch = pickCeviNameMatch;
export const claimNicknameAttempt = claimCeviNameAttempt;
export const releaseNicknameAttempt = releaseCeviNameAttempt;

