import type {
  AppLocale,
  AttendanceMode,
  AttendanceStatus,
  CateringTokenStatus,
  DepartmentPermission,
  EventCapability,
  FeedbackType,
  EventAccessType,
  EventQuestionScope,
  EventQuestionType,
  QuestionRetentionDays,
  RequiredProfileField,
  StufeRole,
  UserRole,
} from './constants.js';
import type { OrganizationType } from './organizations.js';

export type DepartmentJoinMode = 'OPEN' | 'LINK_ONLY' | 'INVITE_ONLY';

/** Konten einer Abteilung, die nur passwortlos (Spitzname + Geburtsdatum) hineinkommen */
export interface PasswordlessAccountsDto {
  count: number;
  people: {
    id: string;
    nickname: string | null;
    firstName: string;
    lastName: string | null;
    /** Zuletzt aktiv (JJJJ-MM-TT) */
    lastSeenOn: string | null;
  }[];
}

export interface DepartmentDto {
  id: string;
  name: string;
  slug: string;
  organization?: OrganizationType;
  /**
   * Ebene über der Abteilung/Schar laut Verbands-DB (z. B. «Region», «Kanton», «Bund», «Mitgliederorganisation»),
   * null bei einer normalen Abteilung/Schar. Bestimmt die Begriffe in der Oberfläche («Organisation» statt «Schar»).
   */
  levelName?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  qrStyle?: 'CORNERS' | 'GRADIENT' | 'SOLID' | null;
  qrCustomColors?: boolean;
  qrColorPrimary?: string | null;
  qrColorSecondary?: string | null;
  /** Kontaktperson (Abteilungsleitung oder mit «Personen und Rechte verwalten») */
  contactUserId?: string | null;
  /** Name immer, E-Mail nur für angemeldete Personen */
  contactPerson?: { displayName: string; email: string | null } | null;
  /** Hitobito-Gruppe der Abteilung (Cevi.DB-Ortsgruppe / Pfadi-Abteilung / Jubla-Schar) */
  hitobitoGroupId?: number | null;
  /** Cevi.DB-Ortsgruppe; ohne sie funktionieren die Cevi.DB-Zugangstypen nicht (Alias für hitobitoGroupId) */
  ceviDbGroupId?: number | null;
  /** Startseite nur für Mitglieder (öffentliche Anlässe bleiben per Link erreichbar) */
  membersOnly?: boolean;
  /** Passwortlose Anmeldung (Spitzname + Geburtsdatum) erlaubt */
  allowPasswordless?: boolean;
  /** Beitrittsmodus für E-Mail-Konten */
  joinMode?: DepartmentJoinMode;
  /** Standardsprache der Abteilung */
  defaultLocale?: AppLocale;
  /** Geheimer Einladungs-Token (nur für Berechtigte sichtbar) */
  inviteToken?: string | null;
  /** Angemeldete Person gehört dazu (Heimabteilung, Rolle, OK) und sieht die Startseite */
  viewerIsMember?: boolean;
  createdAt: string;
}

export interface EventOrganizerDto {
  id: string;
  eventId: string;
  userId: string;
  userFirstName: string;
  userLastName: string | null;
  userNickname?: string | null;
  userCeviName?: string | null;
  displayName: string;
  role: string;
  roleTitle?: string | null;
  createdAt: string;
}

export type EventResponsibleMode = 'BY_SHIFT' | 'BY_DAY';
export type EventContactVisibility = 'BOTH' | 'PHONE' | 'EMAIL' | 'NONE';

export interface ResponsiblePersonDto {
  id: string;
  displayName: string;
  firstName: string;
  lastName: string | null;
  nickname?: string | null;
  ceviName?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface EventDto {
  id: string;
  departmentId: string;
  title: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  startDate: string;
  endDate: string;
  isPublished: boolean;
  accessType: EventAccessType;
  leadersOnly: boolean;
  requiredFields: RequiredProfileField[];
  allowPublicSignup: boolean;
  minShiftsPerPerson?: number | null;
  contactUserId?: string | null;
  contactUser?: ResponsiblePersonDto | null;
  dayCutoffTime?: string;
  responsibleMode?: EventResponsibleMode;
  contactVisibility?: EventContactVisibility;
  signupOpensAt?: string | null;
  attendanceMode?: AttendanceMode;
  checkinEarlyMinutes?: number;
  checkinLateMinutes?: number;
  /** Nur für das OK: geheimer Code im QR-Link für den Selbst-Check-in */
  checkinToken?: string | null;
  /** Verpflegungs- & Getränke-Tokens aktiviert */
  cateringTokensEnabled?: boolean;
  /** Liste der Token-Titel pro Schicht (z. B. ["1x Helfermenü", "1x Getränk"]) */
  cateringTokenItems?: string[];
  /** Kulanz-Vorlaufzeit in Stunden vor Schichtbeginn */
  cateringEarlyHours?: number;
  /** 4-stelliger PIN für Bar- & Standpersonal zum schnellen Entwerten */
  cateringStaffPin?: string | null;
  /** Automatische Erinnerung vor Schicht- und Festende bei offenen Bons */
  cateringRemindersEnabled?: boolean;
  dayResponsibles?: Record<string, ResponsiblePersonDto[]>;
  cancelDeadlineDays?: number | null;
  overlapToleranceMinutes?: number;
  /** «Ersatz gesucht» erlaubt */
  allowReplacement?: boolean;
  /** «Ersatz gesucht» bis so viele Stunden vor Schichtbeginn (0 = bis Schichtbeginn) */
  replacementCutoffHours?: number;
  /** Optionaler Hinweis vom OK für die automatische Schicht-Erinnerung (z. B. Treffpunkt, Kleidung) */
  reminderNote?: string | null;
  createdAt: string;
  shiftCount?: number;
  /** Summe der benötigten bzw. besetzten Plätze über alle Schichten */
  totalSlots?: number;
  filledSlots?: number;
  organizers?: EventOrganizerDto[];
}

export type AgeRequirementType = 'ALL' | 'AT_LEAST_ONE';

export interface TaskDefinitionDto {
  id: string;
  departmentId: string;
  title: string;
  description?: string | null;
  minAge?: number | null;
  ageRequirementType: AgeRequirementType;
  createdAt?: string;
  updatedAt?: string;
}

export interface ShiftTaskDto {
  id: string;
  shiftId: string;
  taskDefinitionId?: string | null;
  title: string;
  description?: string | null;
  requiredSlots: number;
  freeSlots?: number;
  minAge?: number | null;
  ageRequirementType: AgeRequirementType;
  signups?: ShiftSignupDto[];
}

export interface ShiftDto {
  id: string;
  eventId: string;
  title: string | null;
  category?: string | null;
  isSetupTeardown?: boolean;
  startTime: string;
  endTime: string;
  requiredSlots: number;
  description?: string | null;
  minAge?: number | null;
  tasks?: ShiftTaskDto[];
  signups?: ShiftSignupDto[];
  responsibles?: ResponsiblePersonDto[];
  freeSlots?: number;
}

export interface ShiftTimeCollision {
  signupId: string;
  shiftId: string;
  shiftTitle: string | null;
  taskTitle?: string | null;
  startTime: string;
  endTime: string;
  sameShift: boolean;
}

export interface ShiftCollisionCheckResult {
  hasCollision: boolean;
  conflicts: ShiftTimeCollision[];
  message?: string;
}

/** Kompakte Zusammenfassung des persönlichen Helfer-Stunden-Kontos für GET /api/shifts/my/summary */
export interface MyHoursSummaryDto {
  totalHours: number;
  completedHours: number;
  upcomingHours: number;
  shiftCount: number;
  leadCount: number;
  eventCount: number;
  departmentCount: number;
}

export interface ShiftSignupDto {
  id: string;
  shiftId: string;
  taskId?: string | null;
  taskTitle?: string | null;
  userId?: string | null;
  guestName?: string | null;
  guestEmail?: string | null;
  guestPhone?: string | null;
  /** Nur für das Event-OK: Kontaktdaten des angemeldeten Benutzers */
  userEmail?: string | null;
  userPhone?: string | null;
  displayName: string;
  userFirstName?: string | null;
  userLastName?: string | null;
  userNickname?: string | null;
  userCeviName?: string | null;
  userBirthDate?: string | null;
  userAge?: number | null;
  createdAt: string;
  isConfirmed: boolean;
  /** Nur für das OK: Anwesenheit (null = offen) */
  attendance?: AttendanceStatus | null;
  attendanceAt?: string | null;
  attendanceSource?: 'OK' | 'QR' | null;
  attendanceByName?: string | null;
  /** «Ersatz gesucht» seit (null = nicht angeboten). Sichtbar für alle, auch ohne Namen. */
  replacementWantedAt?: string | null;
  /** Grund, nur wenn man den Namen sieht */
  replacementNote?: string | null;
  /** Wer «Ersatz gesucht» für die Person gesetzt hat (OK), nur wenn man den Namen sieht */
  replacementByName?: string | null;
}

export interface ShiftTaskTemplateItem {
  title: string;
  description?: string | null;
  requiredSlots: number;
  minAge?: number | null;
  ageRequirementType: AgeRequirementType;
}

export interface ShiftTemplateItem {
  title: string;
  category?: string | null;
  isSetupTeardown?: boolean;
  description?: string | null;
  minAge?: number | null;
  dayOffset: number;
  startTimeStr: string;
  endTimeStr: string;
  tasks: ShiftTaskTemplateItem[];
}

export interface EventTemplateData {
  shifts: ShiftTemplateItem[];
  /** `retentionDays` fehlt bei Vorlagen von vor 2026-10-25 (dann gilt DEFAULT_QUESTION_RETENTION_DAYS) */
  questions?: (Omit<EventQuestionDto, 'id' | 'retentionDays' | 'sensitive'> & { retentionDays?: QuestionRetentionDays; sensitive?: boolean })[];
  allowedDepartmentIds?: string[];
  allowedStufeIds?: string[];
  attendanceMode?: AttendanceMode;
  allowReplacement?: boolean;
  replacementCutoffHours?: number;
  reminderNote?: string | null;
  dayCutoffTime?: string;
  responsibleMode?: string;
  contactVisibility?: string;
  checkinEarlyMinutes?: number;
  checkinLateMinutes?: number;
  cateringTokensEnabled?: boolean;
  cateringTokenItems?: string[];
  cateringEarlyHours?: number;
  cateringRemindersEnabled?: boolean;
}

export interface EventTemplateDto {
  id: string;
  departmentId: string;
  title: string;
  description?: string | null;
  accessType: EventAccessType;
  leadersOnly: boolean;
  requiredFields: RequiredProfileField[];
  minShiftsPerPerson?: number | null;
  cancelDeadlineDays?: number | null;
  overlapToleranceMinutes?: number;
  shiftCount: number;
  data: EventTemplateData;
  createdAt: string;
  updatedAt: string;
}

export interface UserDto {
  id: string;
  email?: string | null;
  provider?: OrganizationType;
  providerId?: string | null;
  firstName: string;
  lastName: string | null;
  nickname: string | null;
  ceviName?: string | null;
  phone?: string | null;
  birthDate?: string | null;
  isGlobalAdmin: boolean;
  /** Rolle in der Abteilung der Subdomain (ADMIN = Abteilungsleitung) */
  departmentRole?: UserRole | null;
  /** Wirksame Rechte in der Abteilung der Subdomain (Abteilungsleitung und globale Admins: alle) */
  departmentPermissions?: DepartmentPermission[];
  ceviDbId?: number | null;
  providerSyncedAt?: string | null;
  ceviDbSyncedAt?: string | null;
  hasProviderAuth?: boolean;
  hasCeviDb?: boolean;
  /** Konto hat ein Passwort (E-Mail/Passwort-Login) */
  hasPassword?: boolean;
  /** Zwei-Faktor-Anmeldung (Authenticator-App) */
  twoFactor?: TwoFactorStatusDto;
  /** E-Mail-Adresse wurde bestätigt */
  emailVerified?: boolean;
  /** Darf das Konto selbst löschen (Cevi.DB- oder Passwort-Account) */
  canSelfDelete?: boolean;
  homeDepartment?: HomeDepartmentDto | null;
  /** Abteilung kommt aus Cevi.DB und ist dort festgelegt */
  homeDepartmentFromCeviDb?: boolean;
  homeDepartmentFromProvider?: boolean;
  /** Quelle der Heimabteilung ("CEVIDB", "SELF", "CONFIRMED") */
  homeDepartmentSource?: string | null;
  /** Weitere Abteilungen/Vereine (ohne Heimabteilung) */
  joinedDepartments?: JoinedDepartmentDto[];
  /** Hitobito Ortsgruppen-ID */
  ortsgruppeId?: number | null;
  /** Cevi.DB Ortsgruppen-ID (Alias) */
  ceviDbOrtsgruppeId?: number | null;
  /** Hitobito Ortsgruppen-Name */
  ortsgruppeName?: string | null;
  /** Cevi.DB Ortsgruppen-Name (Alias) */
  ceviDbOrtsgruppeName?: string | null;
  /** Hat eine Leitungsrolle laut Provider/Hitobito */
  departmentLeader?: boolean;
  /** Hat eine Leitungsrolle laut Cevi.DB (Alias) */
  ceviDbDepartmentLeader?: boolean;
  /** Gruppe der Leitungsrolle */
  leaderGroupName?: string | null;
  ceviDbLeaderGroupName?: string | null;
  /** IDs aller Gruppen mit Leitungsrolle */
  leaderGroupIds?: number[];
  ceviDbLeaderGroupIds?: number[];
  /** Verknüpfte Jungschar-Gruppen */
  jungscharIds?: number[];
  ceviDbJungscharIds?: number[];
  /** Hitobito Stufen der Person */
  hitobitoStufen?: HitobitoStufeDto[];
  /** Cevi.DB Stufen der Person (Alias) */
  ceviDbStufen?: CeviDbStufeDto[];
  stufen?: UserStufeDto[];
  /** Hat die Abteilung noch nicht angegeben (auch nicht «keine») */
  needsDepartmentSetup?: boolean;
  /** Nur Cevi-Name-Profil (ohne Cevi.DB und Passwort) */
  isCeviNameProfile?: boolean;
  /** Möchte eine Erinnerungs-Mail vor den eigenen Schichten */
  shiftReminders?: boolean;
  /** Gewählte Vorlaufzeiten (in Minuten vor Schichtbeginn) für E-Mail-Erinnerungen */
  emailReminderMinutes?: number[];
  /** Möchte Browser-Push-Erinnerungen vor den eigenen Schichten */
  pushReminders?: boolean;
  /** Gewählte Vorlaufzeiten (in Minuten vor Schichtbeginn) für Browser-Push-Erinnerungen */
  pushReminderMinutes?: number[];
  /** Browser-Push, wenn jemand die eigene angebotene Schicht übernimmt («Ersatz gefunden») */
  pushNotifyReplacement?: boolean;
  /** Browser-Push bei neuen Nachrichten vom OK */
  pushNotifyMessages?: boolean;
  /** E-Mail bei noch offenen Verpflegungs-Bons */
  emailNotifyCateringTokens?: boolean;
  /** Browser-Push bei noch offenen Verpflegungs-Bons */
  pushNotifyCateringTokens?: boolean;
  /** E-Mail, wenn jemand die eigene angebotene Schicht übernimmt («Ersatz gefunden») */
  emailNotifyReplacement?: boolean;
  /** E-Mail bei neuen Mitteilungen vom OK */
  emailNotifyMessages?: boolean;
  /** Anzahl aktivierter Browser-Push-Geräte dieses Kontos */
  pushSubscriptionCount?: number;
  /** Selbst gewählte Sprache; null = automatisch (Browser bzw. Abteilung) */
  locale?: AppLocale | null;
}

// ---------------------------------------------------------------------------
// Abteilung & Stufen einer Person
// ---------------------------------------------------------------------------

export interface HomeDepartmentDto {
  id: string;
  name: string;
  slug: string;
  organization?: OrganizationType;
}

/** Weitere Abteilung / weiterer Verein, dem die Person zusätzlich zur Heimabteilung beigetreten ist */
export interface JoinedDepartmentDto extends HomeDepartmentDto {
  /** Per Einladung oder von der Leitung bestätigt */
  confirmed: boolean;
  /** Zählt der Beitritt schon (bei «nur per Einladung» erst bestätigt)? */
  counts: boolean;
  /** Laut Rollen der Verbands-DB: kommt beim Login, lässt sich nur dort ändern (nicht selbst verlassen) */
  fromProvider?: boolean;
}

export interface DepartmentStufeDto {
  id: string;
  departmentId: string;
  name: string;
  hitobitoGroupId?: number | null;
  ceviDbGroupId: number | null;
  sortOrder: number;
}

export interface UserStufeDto {
  stufeId: string;
  name: string;
  departmentId: string;
  role: StufeRole;
  /** CEVIDB = aus Cevi.DB abgeglichen (nicht selbst änderbar) */
  source: 'SELF' | 'CEVIDB';
}

/** Abteilungsverzeichnis für die Auswahl im Login (öffentlich) */
export interface DepartmentDirectoryItemDto {
  id: string;
  name: string;
  slug: string;
  organization?: OrganizationType;
  logoUrl?: string | null;
  allowPasswordless?: boolean;
  joinMode?: DepartmentJoinMode;
  stufen: { id: string; name: string }[];
}

/** Vorschlag für eine Stufe: Cevi.DB-Gruppe, die bei Mitgliedern der Abteilung vorkommt */
export interface StufeSuggestionDto {
  hitobitoGroupId?: number;
  ceviDbGroupId: number;
  name: string;
  personCount: number;
}


/** Zusammenfassung der Abteilungs-Statistiken (z. B. für ein Kalenderjahr oder gesamt) */
export interface DepartmentStatsSummaryDto {
  totalHours: number;
  totalMinutes: number;
  formattedTime: string;
  totalHelpers: number;
  totalShifts: number;
  totalEvents: number;
  totalRequiredSlots: number;
  totalFilledSlots: number;
  fillRatePct: number;
  attendedHours: number;
  attendedRatePct: number;
  setupHours: number;
  eventHours: number;
  averageHoursPerHelper: number;
}

/** Statistik eines einzelnen Anlasses der Abteilung */
export interface DepartmentEventStatDto {
  id: string;
  title: string;
  slug: string;
  startDate: string;
  endDate: string;
  isPublished: boolean;
  helpersCount: number;
  totalShifts: number;
  totalSlots: number;
  filledSlots: number;
  fillRatePct: number;
  totalHours: number;
  totalMinutes: number;
  attendedHours: number;
  attendedRatePct: number;
  setupHours: number;
  eventHours: number;
}

/** Statistik einer Stufe (Cevi-Gruppe) innerhalb der Abteilung */
export interface DepartmentStufeStatDto {
  id: string;
  name: string;
  helpersCount: number;
  totalHours: number;
  totalMinutes: number;
  totalShifts: number;
  percentageOfTotal: number;
}

/** Fleissigste Helfende der Abteilung (für die Generalversammlung / Ehrentafel) */
export interface DepartmentTopHelperDto {
  userId?: string | null;
  displayName: string;
  firstName?: string;
  lastName?: string | null;
  nickname?: string | null;
  ceviName?: string | null;
  hours: number;
  minutes: number;
  formattedTime: string;
  shiftCount: number;
  eventCount: number;
  attendedShiftCount: number;
  stufen: string[];
  isGuest: boolean;
}

/** Gesamtergebnis der Abteilungs-Statistik */
export interface DepartmentStatsResponseDto {
  year: number | 'ALL';
  availableYears: number[];
  filter: {
    countAttendedOnly: boolean;
    includeSetupTeardown: boolean;
  };
  summary: DepartmentStatsSummaryDto;
  events: DepartmentEventStatDto[];
  stufen: DepartmentStufeStatDto[];
  topHelpers: DepartmentTopHelperDto[];
}

/** Person, die eine Abteilung als Heimabteilung angegeben hat (Sicht der Abteilungsleitung) */
export interface DepartmentPersonDto {
  userId: string;
  displayName: string;
  nickname: string | null;
  ceviName?: string | null;
  firstName: string;
  lastName: string | null;
  /** Heimabteilung ist diese Abteilung (sonst nur wegen einer Rolle in der Liste) */
  isHomeDepartment: boolean;
  /** Gehört dazu: Heimabteilung hier oder zusätzlich beigetreten */
  isMember?: boolean;
  /** Zusätzlich beigetreten (Heimabteilung ist eine andere); source/confirmed* beziehen sich dann auf den Beitritt */
  isAdditionalMember?: boolean;
  /** Kontaktdaten (für Personen mit PEOPLE_VIEW Berechtigung) */
  email?: string | null;
  phone?: string | null;
  /** CONFIRMED: selbst gewählt, von der Abteilungsleitung bestätigt (zählt bei Cevi.DB-Anlässen) */
  source: 'SELF' | 'CEVIDB' | 'CONFIRMED' | null;
  /** Kann die angemeldete Person die Zugehörigkeit bestätigen? (nur Abteilungsleitung, Cevi.DB-Konto derselben Ortsgruppe) */
  canConfirmHome: boolean;
  /** Bei CONFIRMED: wann und von wem (null, wenn das Konto inzwischen gelöscht ist) */
  confirmedAt: string | null;
  confirmedBy: string | null;
  /** Rolle im Schichtplan dieser Abteilung (ADMIN = Abteilungsleitung) */
  departmentRole: 'ADMIN' | 'HELPER' | null;
  /** Gespeicherte Rechte (bei der Abteilungsleitung ohne Bedeutung) */
  permissions: DepartmentPermission[];
  /** Woher die Abteilungsleitung kommt */
  leaderSource: 'CEVIDB' | 'MANUAL' | null;
  /** Darf die angemeldete Person Rechte und Stufen dieser Person ändern? */
  canEdit: boolean;
  /** Hat in Hitobito / Cevi.DB eine Abteilungsleitungs-Rolle */
  departmentLeader?: boolean;
  isDepartmentLeader?: boolean;
  /** Hat in Cevi.DB eine Abteilungsleitungs-Rolle (CEVIDB_DEPARTMENT_LEADER_ROLES) (Alias) */
  isCeviDbDepartmentLeader: boolean;
  /** Nur Cevi-Name-Profil (ohne Cevi.DB und Passwort): kann keine Rollen bekommen */
  isCeviNameProfile: boolean;
  stufen: { stufeId: string; name: string; role: StufeRole; source: 'SELF' | 'CEVIDB' }[];
}

/** Antwort von POST /api/auth/ceviname-login, wenn es nicht direkt klappt */
export type CeviNameLoginErrorCode =
  /** Kein Profil mit diesem Cevi-Namen und Geburtsdatum in der Abteilung: Registrierung anbieten */
  | 'NOT_FOUND'
  /** Es gibt ein Konto, aber es ist mit Cevi.DB bzw. Passwort geschützt oder hat Rechte */
  | 'USE_CEVIDB'
  | 'USE_PASSWORD'
  /** Profil existiert schon (bei der Registrierung) */
  | 'EXISTS'
  | 'RATE_LIMITED';

// ---------------------------------------------------------------------------
// Zugang zu Anlässen
// ---------------------------------------------------------------------------

/** Warum sich jemand nicht eintragen kann */
export type EventAccessReason =
  | 'LOGIN_REQUIRED'
  | 'CEVIDB_REQUIRED'
  | 'NO_DEPARTMENT'
  | 'WRONG_DEPARTMENT'
  | 'WRONG_STUFE'
  | 'LEADERS_ONLY'
  | 'SIGNUP_CLOSED'
  | 'SIGNUP_NOT_YET_OPEN';

export interface EventAccessDto {
  canSignup: boolean;
  /** MANAGER = Abteilungsleitung/OK, RULES = erfüllt die Regeln, LINK = über Zugangs-Link */
  via: 'MANAGER' | 'RULES' | 'LINK' | null;
  reason: EventAccessReason | null;
  message: string | null;
  /** Namen der Helfer*innen sichtbar */
  canSeeNames: boolean;
  /** Kontaktangaben und Antworten sichtbar, OK-Bereich offen (Abteilungsleitung, OK, «Alle Anlässe sehen») */
  isManager: boolean;
  /** Was die Person in diesem Anlass darf */
  capabilities: EventCapability[];
}

/** Eintrag im Protokoll einer Abteilung (Rechte, Abteilungsleitung, Stufen, Zugehörigkeit) */
export interface DepartmentAuditEntryDto {
  id: string;
  /** null = automatisch über den Cevi.DB-Login */
  actorId: string | null;
  actorName: string;
  /** PERMISSIONS_SET, LEADER_GRANT, LEADER_REVOKE, STUFEN_SET, MEMBER_REMOVE, MEMBER_CONFIRM, MEMBER_UNCONFIRM, MEMBER_JOIN, MEMBER_LEAVE */
  action: string;
  targetUserId: string | null;
  targetLabel: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface EventQuestionDto {
  id: string;
  label: string;
  type: EventQuestionType;
  options: string[];
  required: boolean;
  /** ONCE = einmal pro Anlass, PER_SIGNUP = bei jeder Eintragung (Antwort pro Schicht) */
  scope: EventQuestionScope;
  /** Tage nach dem Anlass, bis die Antworten gelöscht werden (null = nie) */
  retentionDays: QuestionRetentionDays;
  /** Gesundheitsangaben: Einwilligung nötig, nie unbefristet */
  sensitive: boolean;
}

/** Vorschau eines Zugangs-Links aus ?zugang= */
export interface EventPendingLinkDto {
  token: string;
  label: string;
  kind: 'PERSONAL' | 'GROUP';
  isExpired: boolean;
  isBoundToOther: boolean;
  isBoundToMe: boolean;
  alreadyRedeemed: boolean;
  alreadyHasAccess: boolean;
  expiresAt: string | null;
}

/** Was der angemeldeten Person beim Anlass noch fehlt bzw. was sie angegeben hat */
export interface EventViewerDto {
  access: EventAccessDto;
  /** Darf Schichten mit «Ersatz gesucht» übernehmen (auch wenn das Eintragen geschlossen ist) */
  canTakeOver: boolean;
  missingFields: RequiredProfileField[];
  /** Pflichtfragen ohne Antwort */
  missingQuestionIds: string[];
  answers: Record<string, string>;
  /** Vorschau des über ?zugang= übergebenen Links */
  pendingLink?: EventPendingLinkDto | null;
}

export interface EventAccessLinkDto {
  id: string;
  label: string;
  kind: 'PERSONAL' | 'GROUP';
  token: string;
  expiresAt: string | null;
  createdAt: string;
  isExpired: boolean;
  /** Personen, die den Link eingelöst haben */
  redeemedBy: { userId: string; displayName: string; redeemedAt: string }[];
}

/** Angaben einer eingetragenen Person für das OK */
export interface EventParticipantDto {
  userId: string | null;
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  birthDate: string | null;
  homeDepartmentName: string | null;
  viaLink: boolean;
  shiftCount: number;
  /** Antworten auf Fragen mit scope ONCE */
  answers: Record<string, string>;
  /** Antworten auf Fragen mit scope PER_SIGNUP, pro Eintragung */
  signupAnswers: { shiftTitle: string | null; startTime: string; answers: Record<string, string> }[];
}

export interface EventRosterShiftDto {
  id: string;
  title: string | null;
  startTime: string;
  endTime: string;
  taskTitle?: string | null;
}

export interface EventRosterStufeDto {
  id: string;
  name: string;
  role: string;
}

export interface EventRosterItemDto {
  userId: string;
  nickname: string | null;
  ceviName?: string | null;
  firstName: string;
  lastName: string | null;
  displayName: string;
  birthDate: string | null;
  /** Alter am Anlass (erste Schicht), passend zu den Altersgrenzen */
  age: number | null;
  departmentId: string | null;
  departmentName: string | null;
  stufen: EventRosterStufeDto[];
  shiftCount: number;
  shifts: EventRosterShiftDto[];
  /** Erfüllt die Zugangsregeln des Anlasses (nur mit `?alle=1` auch false) */
  hasAccess: boolean;
  isDeregistered: boolean;
  deregistrationReason: string | null;
  deregisteredAt: string | null;
}

export interface EventRosterResponseDto {
  minShiftsPerPerson: number | null;
  isRestricted: boolean;
  multipleDepartments: boolean;
  scopeDescription: string;
  items: EventRosterItemDto[];
}

export interface QuickLoginDto {
  nickname?: string;
  ceviName: string;
  firstName?: string;
  lastName?: string;
  birthDate?: string;
  phone?: string;
  departmentSlug?: string;
}

export interface AuthResponseDto {
  user: UserDto;
  token?: string;
  redirectUrl?: string;
}

export interface HealthCheckResponse {
  status: 'ok' | 'error';
  timestamp: string;
  version: string;
  database: boolean;
}

// ---------------------------------------------------------------------------
// Admin-Portal (admin.<domain>), nur für globale Admins
// ---------------------------------------------------------------------------

/** Womit sich eine Person bisher anmelden kann (abgeleitet aus den gespeicherten Daten). */
export type LoginMethod = 'CEVIDB' | 'PASSWORD' | 'CEVINAME';

export interface AdminUserMembershipDto {
  departmentId: string;
  departmentName: string;
  departmentSlug: string;
  departmentOrganization?: OrganizationType;
  role: string;
  permissions: DepartmentPermission[];
}

export interface AdminUserListItemDto {
  potentialDuplicateOf?: { id: string; name: string; nickname?: string | null; ceviName: string | null; email: string | null } | null;
  id: string;
  email: string | null;
  emailVerified?: boolean;
  firstName: string;
  lastName: string | null;
  nickname: string | null;
  ceviName?: string | null;
  phone: string | null;
  birthDate: string | null;
  isGlobalAdmin: boolean;
  provider?: OrganizationType;
  providerId?: string | null;
  ceviDbId: number | null;
  loginMethods: LoginMethod[];
  signupCount: number;
  memberships: AdminUserMembershipDto[];
  homeDepartmentId?: string | null;
  homeDepartmentName?: string | null;
  homeDepartmentSlug?: string | null;
  homeDepartmentSource?: string | null;
  ortsgruppeId?: number | null;
  ceviDbOrtsgruppeId?: number | null;
  ortsgruppeName?: string | null;
  ceviDbOrtsgruppeName?: string | null;
  departmentLeader?: boolean;
  ceviDbDepartmentLeader?: boolean;
  leaderGroupName?: string | null;
  ceviDbLeaderGroupName?: string | null;
  /** Letzter Tag mit Nutzung (YYYY-MM-DD, Schweizer Zeit), null = seit Einführung nicht gesehen */
  lastSeenOn?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserListDto {
  items: AdminUserListItemDto[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export interface AdminUserOrganizerDto {
  eventId: string;
  eventTitle: string;
  eventSlug: string;
  departmentName: string;
  departmentSlug: string;
  role: string;
  roleTitle: string | null;
}

export interface AdminUserSignupDto {
  id: string;
  shiftTitle: string | null;
  shiftCategory?: string | null;
  startTime: string;
  endTime: string;
  eventTitle: string;
  eventSlug: string;
  departmentName: string;
  departmentSlug: string;
  departmentOrganization?: OrganizationType;
  isConfirmed: boolean;
  createdAt: string;
}

/** Stufe einer Person, abgeleitet aus ihren Hitobito-Rollen (z. B. «Hiskia» als Stufenleiter*in) */
export interface HitobitoStufeDto {
  groupId: number;
  groupName: string;
  /** Stärkste Rolle in der Stufe: Leitung, Teilnehmer*in oder andere Rolle */
  kind: 'LEITUNG' | 'TEILNEHMER' | 'ANDERE';
  /** Bezeichnungen der Rollen in dieser Stufe (z. B. «Stufenleiter/-in») */
  roleNames: string[];
  /** Haupt-Stufe der Person (`primary_group_id`) */
  isPrimary: boolean;
}

/** Alias für HitobitoStufeDto für Abwärtskompatibilität */
export type CeviDbStufeDto = HitobitoStufeDto;

/**
 * Wie der Schichtplan eine Hitobito-Rolle auswertet: DEPARTMENT_LEADER (Abteilungs-/Scharleitung),
 * LEITUNG / TEILNEHMER / ANDERE (Rolle in einer Stufe, Einheit oder Kindergruppe), NONE (nicht ausgewertet).
 */
export type HitobitoRoleKindDto = 'DEPARTMENT_LEADER' | 'LEITUNG' | 'TEILNEHMER' | 'ANDERE' | 'NONE';

export interface AdminHitobitoRoleDto {
  roleClass: string;
  roleName: string | null;
  groupId: number | null;
  groupName: string | null;
  /** Mit der aktuellen Konfiguration berechnet */
  kind: HitobitoRoleKindDto;
  /** Gruppe aus der Gruppenstruktur; null: Gruppe (noch) nicht bekannt */
  group: { groupType: string | null; jungscharId: number | null; ortsgruppeId: number | null } | null;
  /** Abteilungen im Schichtplan, zu denen die Gruppe gehört (direkt, über Jungschar oder Ortsgruppe) */
  departments: { name: string; slug: string }[];
}

/** Berechtigungs-Diagnose einer Person (nur globale Admins). Wird beim Abruf berechnet, nicht gespeichert. */
export interface AdminUserAccessDiagnosisDto {
  provider: OrganizationType;
  /** Konto mit Verbands-Login (Hitobito) */
  hasProvider: boolean;
  /** Letzter Abgleich mit Hitobito (Login) */
  syncedAt: string | null;
  /** Rollen vom letzten Login; null: noch kein Stand gespeichert (vor dieser Funktion zuletzt angemeldet) */
  roles: AdminHitobitoRoleDto[] | null;
  /** Darf die Person eine Abteilung anlegen, und wenn nicht, warum? (gleiche Prüfung wie beim Anlegen) */
  departmentCreation: DepartmentCreationEligibilityDto;
  /** Zugehörigkeiten mit Herkunft der Abteilungsleitung */
  memberships: {
    departmentName: string;
    departmentSlug: string;
    role: string;
    /** CEVIDB: aus dem Login (wird dort auch wieder entzogen), MANUAL: im Admin-Portal gesetzt */
    leaderSource: string | null;
    /** Heimabteilung der Person */
    home?: boolean;
    /** Herkunft der Heimabteilung (CEVIDB, CONFIRMED, SELF) */
    homeSource?: string | null;
    /** Ausdrücklich beigetreten (nicht nur technischer Helfer-Eintrag) */
    joined?: boolean;
    confirmed?: boolean;
    /** Beitritt laut Rollen der Verbands-DB */
    fromProvider?: boolean;
  }[];
  /** Abteilungen laut eigenen Rollen; verified: durch die DB belegt, sonst nur wählbar (geteilte Ortsgruppe) */
  providerDepartments?: { name: string; slug: string; verified: boolean }[];
}

export interface AdminUserDetailDto extends AdminUserListItemDto {
  /** Stufen laut Hitobito/Cevi.DB (leer ohne Hitobito-Login) */
  stufen: HitobitoStufeDto[];
  organizedEvents: AdminUserOrganizerDto[];
  /** Die neusten Eintragungen (maximal 50) */
  signups: AdminUserSignupDto[];
  /** Zwei-Faktor-Anmeldung eingeschaltet */
  twoFactorEnabled?: boolean;
}

export interface AdminOverviewDto {
  users: number;
  cevidbUsers: number;
  passwordUsers: number;
  /** Personen ohne Passwort und ohne Cevi.DB (Cevi-Name-Schnelllogin) */
  guestUsers: number;
  /** Verwaiste Cevi-Name-Profile (0 Eintragungen, älter als 30 Tage) */
  staleGuestUsers?: number;
  duplicateUsers?: number;
  globalAdmins: number;
  newUsers7d: number;
  departments: number;
  events: number;
  signups: number;
}

export interface AdminDepartmentLeaderDto {
  userId: string;
  name: string;
}

export interface AdminDepartmentListItemDto {
  id: string;
  name: string;
  slug: string;
  organization?: OrganizationType;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  qrStyle: 'CORNERS' | 'GRADIENT' | 'SOLID' | null;
  contactUserId: string | null;
  contactName: string | null;
  hitobitoGroupId?: number | null;
  ceviDbGroupId: number | null;
  membersOnly: boolean;
  /** Personen mit Abteilungsrolle (department_members) */
  memberCount: number;
  /** Personen mit dieser Heimabteilung */
  homeUserCount: number;
  eventCount: number;
  /** Anlässe, die noch nicht vorbei sind */
  upcomingEventCount: number;
  signupCount: number;
  /** Abteilungsleitung (Rolle ADMIN) */
  leaders: AdminDepartmentLeaderDto[];
  createdAt: string;
}

export interface AdminDepartmentPersonDto {
  userId: string;
  firstName: string;
  lastName: string | null;
  nickname: string | null;
  ceviName?: string | null;
  email: string | null;
  isGlobalAdmin: boolean;
  loginMethods: LoginMethod[];
  /** Rolle in der Abteilung, null = nur Heimabteilung */
  role: string | null;
  permissions: DepartmentPermission[];
  leaderSource: string | null;
  isHome: boolean;
  /** CEVIDB oder SELF, nur bei Heimabteilung */
  homeSource: string | null;
}

export interface AdminDepartmentStufeDto {
  id: string;
  name: string;
  hitobitoGroupId?: number | null;
  ceviDbGroupId: number | null;
  memberCount: number;
}

export interface AdminDepartmentDetailDto extends AdminDepartmentListItemDto {
  people: AdminDepartmentPersonDto[];
  stufen: AdminDepartmentStufeDto[];
  /** Die neusten Einträge im Protokoll der Abteilung */
  audit: DepartmentAuditEntryDto[];
  events: AdminEventListItemDto[];
  templates?: { id: string; name: string; description: string | null; shiftCount: number }[];
}

export interface AdminEventListItemDto {
  id: string;
  title: string;
  slug: string;
  departmentId: string;
  departmentName: string;
  departmentSlug: string;
  departmentOrganization?: OrganizationType;
  startDate: string;
  endDate: string;
  isPublished: boolean;
  allowPublicSignup: boolean;
  accessType: string;
  shiftCount: number;
  /** Summe der benötigten Plätze aller Schichten */
  slotCount: number;
  signupCount: number;
  organizerCount: number;
  createdAt: string;
}

export interface AdminEventListDto {
  items: AdminEventListItemDto[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

/** Admin-Sitzung: Anmeldeart («cevidb», «password», «ceviname») und bis wann sie fürs Portal gilt */
export interface AdminSessionDto {
  loginMethod: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
}

/** Eintrag im Protokoll des Admin-Portals */
export interface AdminAuditEntryDto {
  id: string;
  adminId: string | null;
  adminName: string;
  /** z. B. DEPARTMENT_DELETE, USER_ADMIN_GRANT, MEMBER_ROLE_SET */
  action: string;
  targetType: string;
  targetId: string | null;
  targetLabel: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminAuditListDto {
  items: AdminAuditEntryDto[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

/** Startseite des Admin-Portals: Kennzahlen, Hinweise und was als Nächstes ansteht */
export interface AdminDashboardCriticalEventDto {
  id: string;
  title: string;
  slug: string;
  departmentId: string;
  departmentName: string;
  departmentSlug: string;
  departmentOrganization?: OrganizationType;
  startDate: string;
  endDate: string;
  isPublished: boolean;
  slotCount: number;
  signupCount: number;
  fillPct: number;
  reason: 'UNDERSTAFFED' | 'UNPUBLISHED_SOON';
}

export interface AdminDashboardDto {
  upcomingEvents: AdminEventListItemDto[];
  recentUsers: AdminUserListItemDto[];
  /** Abteilungen ohne Abteilungsleitung */
  departmentsWithoutLeader: { id: string; name: string; slug: string }[];
  /** Inaktive Abteilungen (keine Anlässe in den letzten 6 Monaten oder älter als 30 Tage ohne Anlass) */
  inactiveDepartments?: { id: string; name: string; slug: string; lastEventDate: string | null }[];
  departmentsWithoutContact?: { id: string; name: string; slug: string }[];
  criticalEvents?: AdminDashboardCriticalEventDto[];
  failedMessages7d?: number;
  potentialDuplicatesCount?: number;
  systemHealth?: {
    databaseOk: boolean;
    uptimeSeconds: number;
  };
  signups7d: number;
}

/** Darf die angemeldete Person eine Abteilung (Subdomain) für ihre Ortsgruppe anlegen? */
export interface DepartmentCreationEligibilityDto {
  eligible: boolean;
  /**
   * Warum nicht: NOT_CEVIDB (nicht mit Cevi.DB angemeldet), NOT_LEADER (keine Abteilungsleitung),
   * NO_ORTSGRUPPE (Leitungsrolle liegt in keiner Ortsgruppe), EXISTS (Gruppe hat schon eine Abteilung),
   * UNVERIFIED (Gruppenstruktur aus Cevi.DB fehlt, neu anmelden hilft)
   */
  reason: 'NOT_CEVIDB' | 'NOT_LEADER' | 'NO_ORTSGRUPPE' | 'EXISTS' | 'UNVERIFIED' | 'LIMIT' | null;
  provider?: OrganizationType;
  /** Hitobito-Gruppe der neuen Abteilung: die Ortsgruppe oder, bei mehreren Jungscharen, die Jungschar */
  ortsgruppeId: number | null;
  /** Name dieser Gruppe (z. B. "Weiningen-Geroldswil" oder "Effretikon"), Vorschlag für den Namen */
  ortsgruppeName: string | null;
  /** Name der Cevi.DB-Gruppe, in der die Person Abteilungsleitung ist (z. B. "JS Illnau") */
  leaderGroupName: string | null;
  existingDepartment: { name: string; slug: string } | null;
  /**
   * Alle Ebenen, die die Person leitet (Abteilung, Region, Kantonalverband …), die unterste zuerst. Ohne
   * `existingDepartment` lässt sich dort ein Schichtplan anlegen. Bei mehreren wählt die Person beim Anlegen.
   */
  options?: DepartmentCreationOptionDto[];
  /**
   * Nur für die eigene Person und nur, wenn sie nicht anlegen darf: ihre Rollen aus der Verbands-DB vom letzten Login
   * und ob sie als Leitung zählen. So sieht sie selbst, woran es liegt.
   */
  myRoles?: DepartmentCreationRoleDto[];
  /**
   * Nur für die eigene Person und nur, wenn sie nicht anlegen darf: alle eigenen Gruppen laut Verbands-DB (Scharen,
   * Abteilungen, Region …) und ob es dafür schon einen Schichtplan gibt. Die ohne Schichtplan zuerst.
   */
  ownGroups?: DepartmentCreationOwnGroupDto[];
}

export interface DepartmentCreationOwnGroupDto {
  hitobitoGroupId: number;
  name: string;
  /** Gruppentyp aus der Verbands-DB, z. B. «Schar», «Region» */
  groupType: string | null;
  existingDepartment: { name: string; slug: string } | null;
}

export interface DepartmentCreationRoleDto {
  roleName: string;
  groupName: string | null;
  /** Zählt als Leitung (Abteilung, Schar, Region, Kanton, Bund …) */
  isLeader: boolean;
}

export interface DepartmentCreationOptionDto {
  hitobitoGroupId: number;
  name: string;
  /** Gruppentyp aus der Verbands-DB, z. B. «Abteilung», «Region», «Kantonalverband»; null, wenn noch unbekannt */
  groupType: string | null;
  /** 0: Abteilung / Ortsgruppe / Schar, höher: Region, Kantonalverband usw. */
  level: number;
  existingDepartment: { name: string; slug: string } | null;
}

/** Eintrag im Protokoll von Schicht-Eintragungen und -Austragungen */
export interface ShiftSignupLogDto {
  id: string;
  eventId: string;
  shiftId: string | null;
  action: ShiftSignupLogAction;
  helperUserId: string | null;
  helperName: string;
  performedByUserId: string | null;
  performedByName: string | null;
  shiftTitle: string;
  shiftStartTime: string | null;
  shiftEndTime: string | null;
  taskTitle: string | null;
  /** Bei ATTENDANCE: neuer Status (null = zurück auf offen) */
  attendance?: AttendanceStatus | null;
  createdAt: string;
}

/** REPLACE: Schicht übernommen («Ersatz gesucht»), performedByName = wer abgegeben hat */
export type ShiftSignupLogAction = 'SIGNUP' | 'SIGNOFF' | 'REPLACE' | 'ATTENDANCE';

/** Ergebnis des Selbst-Check-ins per QR-Code */
export interface CheckinResultDto {
  eventTitle: string;
  checkinEarlyMinutes?: number;
  checkinLateMinutes?: number;
  /** Eben (oder schon vorher) als anwesend markierte Schichten */
  checkedIn: Array<{ signupId: string; shiftTitle: string | null; taskTitle: string | null; startTime: string; endTime: string; alreadyPresent: boolean }>;
  /** Nächste eigene Schicht, falls gerade keine im Check-in-Fenster liegt */
  nextShift: { shiftTitle: string | null; startTime: string; endTime: string } | null;
  /** Verfügbare oder bereits bezogene Verpflegungs- und Getränkegutscheine */
  cateringTokens?: CateringTokenDto[];
}

/** Digitaler Verpflegungs- oder Getränkegutschein für Helfende & Schichtleitung */
export interface CateringTokenDto {
  id: string;
  shiftSignupId: string | null;
  shiftId?: string | null;
  shiftTitle: string | null;
  taskTitle: string | null;
  shiftStartTime: string;
  shiftEndTime: string;
  title: string;
  status: CateringTokenStatus;
  /** Kann der Bon im Moment eingelöst werden? (Kulanz-Fenster erreicht, immer gültig oder anwesend) */
  isAvailableNow: boolean;
  /** Ab wann der Bon frühestens einlösbar ist (ISO-String) */
  availableFrom: string;
  redeemedAt: string | null;
  redeemedByName: string | null;
  isResponsible?: boolean;
  helperName?: string;
}

/** Übersicht der ausgegebenen Verpflegungs-Bons für das OK */
export interface CateringTokensOverviewDto {
  enabled: boolean;
  earlyHours: number;
  totalTokens: number;
  availableTokens: number;
  redeemedTokens: number;
  byItem: Array<{
    title: string;
    total: number;
    redeemed: number;
    available: number;
  }>;
  recentRedemptions: Array<{
    id: string;
    title: string;
    helperName: string;
    redeemedAt: string;
    shiftTitle: string | null;
  }>;
  tokens: Array<CateringTokenDto & {
    helperName: string;
    isResponsible: boolean;
  }>;
}

export type CateringBatchMode = 'COMBI' | 'SINGLE';

export interface CateringBatchDto {
  id: string;
  eventId: string;
  batchNumber: number;
  title: string;
  mode: CateringBatchMode;
  cardCount: number;
  tokenCount: number;
  isBlocked: boolean;
  createdAt: string;
  redeemedTokensCount: number;
}

export interface PhysicalCardScanResultDto {
  code: string;
  eventId: string;
  eventTitle: string;
  batchTitle: string;
  batchNumber: number;
  cardNumber: number | null;
  mode: CateringBatchMode;
  isBlocked: boolean;
  items: Array<{
    id: string;
    title: string;
    status: CateringTokenStatus;
    redeemedAt: string | null;
    redeemedByName: string | null;
  }>;
}

export type EventMessageTarget = 'ALL' | 'SHIFTS' | 'PEOPLE' | 'OK' | 'OPEN';

/** Verlauf: vom OK verschickte Nachricht */
export interface EventMessageDto {
  id: string;
  sentByName: string;
  subject: string;
  body: string;
  target: EventMessageTarget;
  targetLabel: string;
  recipientCount: number;
  failedCount: number;
  createdAt: string;
}

/** Verlauf einer Person an einem Anlass (GET /api/events/:slug/person-history) */
export interface PersonHistoryDto {
  /** Ein- und Austragungen, Übernahmen, Anwesenheit (neueste zuerst) */
  logs: ShiftSignupLogDto[];
  /** OK-Nachrichten, die an die Person gingen (neueste zuerst), nur für Personen mit Konto */
  messages: { id: string; subject: string; sentByName: string; targetLabel: string; createdAt: string }[];
}

/** Antwort von POST /api/events/:slug/messages (bei dryRun ohne Versand) */
export interface EventMessageResultDto {
  recipientCount: number;
  /** Personen ohne verwendbare E-Mail (bekommen nichts) */
  withoutEmail: string[];
  sent: number;
  failed: number;
  message?: EventMessageDto;
}

/** Antwort von POST /api/events/:slug/shifts/bulk */
export interface BulkShiftsResultDto {
  updated: number;
  /** Schichten, die nicht geändert wurden, mit Grund */
  skipped: { id: string; title: string | null; reason: string }[];
}

/** Stand der Zwei-Faktor-Anmeldung im eigenen Profil */
export interface TwoFactorStatusDto {
  /** Für dieses Konto möglich (Passwort oder Cevi.DB/Hitobito) */
  available: boolean;
  /** Auf dem Server eingerichtet (Schlüssel vorhanden) */
  configured: boolean;
  enabled: boolean;
  enabledAt: string | null;
  /** Auch beim Login über Cevi.DB/Hitobito nach dem Code fragen */
  onProviderLogin: boolean;
  /** Noch nicht verwendete Wiederherstellungscodes */
  recoveryCodesLeft: number;
}

/** Überlebensweisheit der 404-Seite, wie sie das Admin-Portal verwaltet */
export interface SurvivalTipDto {
  id: string;
  text: string;
  /** Leer = alle Verbände */
  organizations: OrganizationType[];
  /** null = alle Sprachen */
  locale: AppLocale | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FeedbackStatus = 'NEW' | 'IN_PROGRESS' | 'DONE';

/** Feedback von /feedback, wie es das Admin-Portal zeigt */
export interface AdminFeedbackDto {
  id: string;
  type: FeedbackType;
  status: FeedbackStatus;
  message: string;
  location: string | null;
  /** Adresse für die Antwort (freiwillig, nicht geprüft) */
  email: string | null;
  user: { id: string; name: string } | null;
  organization: OrganizationType;
  locale: AppLocale;
  createdAt: string;
}

export interface AdminFeedbackListDto {
  items: AdminFeedbackDto[];
  counts: Record<FeedbackStatus, number>;
  total: number;
  page: number;
  pageSize: number;
}
