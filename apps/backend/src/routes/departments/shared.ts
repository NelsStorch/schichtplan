
import { FastifyReply, FastifyRequest, FastifyInstance } from 'fastify';
import { Prisma, PrismaClient, OrganizationType } from '../../db.js';
import {
  DEPARTMENT_PERMISSIONS,
  getHitobitoConfig,
  type DepartmentCreationEligibilityDto,
  type DepartmentCreationOptionDto,
  type DepartmentSlugIssue,
  type DepartmentDto,
  type DepartmentPermission,
  type DepartmentStufeDto,
} from '@schichtplan/shared';
import { personLabel } from '../../services/profile.js';
import { canGrantPermissions, departmentAccess, type DepartmentAccess } from '../../services/permissions.js';
import { usableEmail } from '../eventMessages.js';
import { type ErrorKey } from '../../plugins/i18n.js';

// Gemeinsame Bausteine der Abteilungs-Routen (routes/departments/*)

export const toStufeDto = (s: {
  id: string;
  departmentId: string;
  name: string;
  hitobitoGroupId?: number | null;
  ceviDbGroupId?: number | null;
  sortOrder: number;
}): DepartmentStufeDto => ({
  id: s.id,
  departmentId: s.departmentId,
  name: s.name,
  hitobitoGroupId: s.hitobitoGroupId ?? s.ceviDbGroupId ?? null,
  ceviDbGroupId: s.hitobitoGroupId ?? s.ceviDbGroupId ?? null,
  sortOrder: s.sortOrder,
});

/** Letztes Nachführen der Cevi.DB-Stufen pro Abteilung beim öffentlichen Abruf (im Speicher) */
export const lastStufenSync = new Map<string, number>();
export const STUFEN_SYNC_INTERVAL_MS = 5 * 60 * 1000;

/** Ist das Nachführen für diese Abteilung wieder fällig? Merkt sich den Zeitpunkt, wenn ja. */
export function stufenSyncDue(departmentId: string, now = Date.now()): boolean {
  if (process.env.NODE_ENV === 'test') return true;
  const last = lastStufenSync.get(departmentId);
  if (last !== undefined && now - last < STUFEN_SYNC_INTERVAL_MS) return false;
  if (lastStufenSync.size > 5000) lastStufenSync.clear();
  lastStufenSync.set(departmentId, now);
  return true;
}

/** Kontaktperson: Abteilungsleitung oder jemand mit «Personen und Rechte verwalten» */
export const contactCandidateWhere = (departmentId: string) => ({
  departmentId,
  OR: [{ role: 'ADMIN' }, { permissions: { has: 'PEOPLE_MANAGE' } }],
});

/** Name der Kontaktperson für alle, die E-Mail nur für Angemeldete (Schutz vor Scrapern) */
export async function loadContactPerson(
  prisma: PrismaClient,
  contactUserId: string | null,
  loggedIn: boolean
): Promise<DepartmentDto['contactPerson']> {
  if (!contactUserId) return null;
  const user = await prisma.user.findUnique({
    where: { id: contactUserId },
    select: { nickname: true, firstName: true, lastName: true, email: true, emailVerified: true },
  });
  if (!user) return null;
  return { displayName: personLabel(user), email: loggedIn ? usableEmail(user) : null };
}

export const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/** Meldung je Grund als Schlüssel (Übersetzung über request.t) */
export const NOT_ELIGIBLE_KEYS = {
  NOT_CEVIDB: 'department.notEligibleNotCevidb',
  NOT_LEADER: 'department.notEligibleNotLeader',
  NO_ORTSGRUPPE: 'department.notEligibleNoOrtsgruppe',
  EXISTS: 'department.notEligibleExists',
  UNVERIFIED: 'department.notEligibleUnverified',
  LIMIT: 'department.notEligibleLimit',
} as const satisfies Record<string, ErrorKey>;

/** Meldung je Grund, warum eine Subdomain nicht vergeben wird (siehe slugPolicy.ts) */
export const SLUG_ISSUE_KEYS = {
  reserved: 'department.subdomainReserved',
  misleading: 'department.subdomainMisleading',
  offensive: 'department.subdomainOffensive',
} as const satisfies Record<DepartmentSlugIssue, ErrorKey>;

/** Deutsche Fassung (Tests, Logs) */
export const NOT_ELIGIBLE_MESSAGES = {
  NOT_CEVIDB: 'Um eine Abteilung anzulegen, melde dich bitte mit Cevi.DB an.',
  NOT_LEADER:
    'Einen neuen Schichtplan für eine Abteilung kann nur die Abteilungsleitung anlegen. Bitte wende dich an deine Abteilungsleitung: Sie kann den Schichtplan für eure Abteilung anlegen und dir danach unter «Personen» das Recht «Anlässe erstellen» geben – oder sie erstellt den Anlass direkt für dich.',
  NO_ORTSGRUPPE: 'In Cevi.DB ist für dich keine Ortsgruppe hinterlegt.',
  EXISTS: 'Für deine Abteilung gibt es bereits einen Schichtplan.',
  UNVERIFIED: 'Wir konnten deine Gruppe in Cevi.DB gerade nicht prüfen. Melde dich bitte nochmals mit Cevi.DB an.',
  LIMIT: 'Du leitest bereits 3 Vereine. Für einen weiteren Verein melde dich bitte beim Support.',
} as const;

/** Höchstens so viele Vereine darf eine Person selbst anlegen bzw. leiten (gegen Spam und Subdomain-Squatting) */
export const MAX_VEREINE_PER_USER = 3;

/** Vereine, in denen die Person Leitung ist (zählt fürs Limit) */
export function countLedVereine(prisma: Pick<PrismaClient, 'departmentMember'>, userId: string) {
  return prisma.departmentMember.count({
    where: { userId, role: 'ADMIN', department: { organization: 'OTHER' } },
  });
}

/**
 * Darf die Person für ihre Gruppe eine Abteilung anlegen? Es zählt die Gruppe der Leitungsrolle, nicht das selbst
 * änderbare Feld `ortsgruppe_id`. Die Abteilung hängt an der Ortsgruppe, bei mehreren Jungscharen an der Jungschar.
 * Für Vereine (organization === 'OTHER'): bestätigte E-Mail-Adresse und höchstens MAX_VEREINE_PER_USER Vereine.
 * Für Hitobito-Verbände muss das Konto vom selben Verband stammen wie die Domain (keine Cevi-Gruppe auf pfadi-…).
 */
export async function departmentCreationEligibility(
  prisma: PrismaClient,
  userId: string,
  organization: OrganizationType = 'CEVI'
): Promise<DepartmentCreationEligibilityDto> {
  const denied = (
    reason: NonNullable<DepartmentCreationEligibilityDto['reason']>,
    extra: Partial<DepartmentCreationEligibilityDto> = {}
  ): DepartmentCreationEligibilityDto => ({
    eligible: false,
    reason,
    provider: organization,
    ortsgruppeId: null,
    ortsgruppeName: null,
    leaderGroupName: null,
    existingDepartment: null,
    ...extra,
  });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      provider: true,
      providerId: true,
      departmentLeader: true,
      leaderGroupIds: true,
      leaderGroupName: true,
      email: true,
      emailVerified: true,
      passwordHash: true,
    },
  });
  if (!user) return denied('NOT_CEVIDB');

  // Für Vereine (vereins-schichtplan.ch bzw. organization === 'OTHER'):
  // Kein Hitobito-SSO; Konten mit bestätigter E-Mail dürfen einen Verein mit freiem Namen/Slug anlegen.
  if (organization === 'OTHER') {
    if (!user.emailVerified || !user.email) return denied('NOT_CEVIDB');
    if ((await countLedVereine(prisma, userId)) >= MAX_VEREINE_PER_USER) {
      return denied('LIMIT', { provider: 'OTHER' });
    }
    return {
      eligible: true,
      reason: null,
      provider: 'OTHER',
      ortsgruppeId: null,
      ortsgruppeName: null,
      leaderGroupName: null,
      existingDepartment: null,
    };
  }

  // Hitobito-Organisationen (Cevi, Pfadi, Jubla):
  // Das Konto muss vom Verband der Domain stammen: Gruppen-IDs der Hitobito-Instanzen überschneiden sich
  if (user.providerId === null || user.provider !== organization) return denied('NOT_CEVIDB');
  const provider = user.provider;

  const leaderGroupName = user.leaderGroupName;
  if (!user.departmentLeader) return denied('NOT_LEADER');

  const leaderGroups = await prisma.hitobitoGroup.findMany({ where: { provider, id: { in: user.leaderGroupIds } } });
  if (leaderGroups.length === 0) {
    return denied('UNVERIFIED', { leaderGroupName });
  }

  // Alle Ebenen, die die Person leitet: Leitet sie Abteilung und Region, wählt sie beim Anlegen
  const levels = getHitobitoConfig(provider).departmentGroupLabels;
  const options: DepartmentCreationOptionDto[] = [];
  for (const group of leaderGroups) {
    if (group.ortsgruppeId === null) continue;
    const ortsgruppe = await prisma.hitobitoGroup.findUnique({
      where: { provider_id: { provider, id: group.ortsgruppeId } },
    });
    if (!ortsgruppe || ortsgruppe.jungscharCount === null) continue;

    const perJungschar = ortsgruppe.jungscharCount > 1 && group.jungscharId !== null;
    const groupId = perJungschar ? group.jungscharId! : ortsgruppe.id;
    if (options.some((o) => o.hitobitoGroupId === groupId)) continue;
    // Vorschlag für den Namen: «JS Effretikon» wird zu «Effretikon» (dazu kommt «Cevi»)
    const name = perJungschar ? group.name.replace(/^JS\s+/i, '') : ortsgruppe.name;
    const groupType = perJungschar ? 'Jungschar' : (ortsgruppe.groupType ?? null);
    // Unbekannter Typ (Eintrag von vor dem Gruppentyp): wie die unterste Ebene, das war bisher die einzige
    const level = perJungschar || groupType === null ? 0 : Math.max(0, levels.indexOf(groupType));

    // Bestehender Schichtplan: wie bei der Zuordnung (placeCeviDbPerson) auch an der Jungschar einer Ortsgruppe mit nur
    // einer Jungschar, z. B. aus der Zeit, als sie noch zwei hatte. Sonst entstünde für dieselbe Gruppe ein zweiter.
    const jungscharen =
      !perJungschar && ortsgruppe.jungscharCount > 0
        ? await prisma.hitobitoGroup.findMany({
            where: { provider, ortsgruppeId: ortsgruppe.id, jungscharId: { not: null } },
            select: { jungscharId: true },
          })
        : [];
    const sameGroupIds = perJungschar
      ? [groupId]
      : [
          ...new Set(
            [groupId, group.jungscharId, ...jungscharen.map((j) => j.jungscharId)].filter((id): id is number => id !== null)
          ),
        ];
    const existing = await prisma.department.findFirst({
      where: { organization: provider, hitobitoGroupId: { in: sameGroupIds } },
      select: { name: true, slug: true },
      orderBy: { createdAt: 'asc' },
    });
    options.push({ hitobitoGroupId: groupId, name, groupType, level, existingDepartment: existing ?? null });
  }

  const list = options.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'de'));
  const open = list.find((o) => o.existingDepartment === null);
  if (open) {
    return {
      eligible: true,
      reason: null,
      provider,
      ortsgruppeId: open.hitobitoGroupId,
      ortsgruppeName: open.name,
      leaderGroupName,
      existingDepartment: null,
      options: list,
    };
  }
  const first = list[0];
  if (!first) return denied('NO_ORTSGRUPPE', { leaderGroupName });
  return denied('EXISTS', {
    provider,
    ortsgruppeId: first.hitobitoGroupId,
    ortsgruppeName: first.name,
    leaderGroupName,
    existingDepartment: first.existingDepartment,
    options: list,
  });
}

/** Recht in der Abteilung der Subdomain prüfen (Abteilungsleitung und globale Admins haben alle) */
export async function requireDepartmentPermission(fastify: FastifyInstance, request: FastifyRequest, reply: FastifyReply, permission: DepartmentPermission) {
  if (!request.tenant) {
    reply.fail(400, 'department.missingContext');
    return null;
  }
  const access = await departmentAccess(fastify.prisma, request.tenant.id, request.user.id);
  if (!access.permissions.has(permission)) {
    reply.status(403).send({ error: request.t('department.permissionRequired', { permission: DEPARTMENT_PERMISSIONS[permission].label }) });
    return null;
  }
  return { tenant: request.tenant, access };
}

/**
 * Darf `actor` diese Person bearbeiten (Stufen, Rechte, entfernen)? Abteilungsleitung und globale Admins
 * alle; sonst nur mit «Personen und Rechte verwalten» und nur Personen ohne Abteilungsleitung, nicht sich selbst
 * und nur mit weniger Rechten als man selbst.
 */
export function canEditPerson(
  actor: DepartmentAccess,
  actorId: string,
  target: { userId: string; role: string | null; permissions: string[] }
) {
  if (!actor.permissions.has('PEOPLE_MANAGE')) return false;
  if (actor.hasFullAccess) return true;
  if (target.userId === actorId || target.role === 'ADMIN') return false;
  return canGrantPermissions(actor, target.permissions);
}

export const homeSource = (source: string | null): 'CEVIDB' | 'CONFIRMED' | 'SELF' =>
  source === 'CEVIDB' || source === 'CONFIRMED' ? source : 'SELF';

/**
 * Zugehörigkeit bestätigen: für Cevi.DB-Personen, die die Abteilung selbst gewählt haben, weil ihre Rollen zu keiner
 * Abteilung führen (z. B. nur im Vorstand einer Ortsgruppe mit mehreren Jungscharen). Nur die Abteilungsleitung,
 * nie für sich selbst, und nur innerhalb derselben Ortsgruppe.
 */
export function canConfirmHome(
  actor: DepartmentAccess,
  actorId: string,
  target: {
    id: string;
    providerId?: string | null;
    ceviDbId?: number | null;
    ortsgruppeId?: number | null;
    ceviDbOrtsgruppeId?: number | null;
    homeDepartmentId: string | null;
    homeDepartmentSource: string | null;
  },
  departmentId: string,
  ortsgruppeId: number | null
) {
  return (
    actor.hasFullAccess &&
    target.id !== actorId &&
    (target.providerId != null || target.ceviDbId != null) &&
    target.homeDepartmentId === departmentId &&
    target.homeDepartmentSource === 'SELF' &&
    ortsgruppeId !== null &&
    (target.ortsgruppeId ?? target.ceviDbOrtsgruppeId) === ortsgruppeId
  );
}
