import type { PrismaClient } from '../db.js';

/**
 * Hintergrund-Jobs bei mehreren Backend-Instanzen (Replicas, Rollouts).
 *
 * Jede Instanz hat eigene Timer und fragt regelmässig (`JOB_TICK_MS`), ob ein Job fällig ist. Ob er
 * läuft, entscheidet ein atomarer Eintrag in `job_runs`: Nur wer ihn bekommt, arbeitet. Damit läuft
 * jeder Job im ganzen Cluster höchstens einmal pro Intervall und nie gleichzeitig.
 *
 * Wer einen Lauf beansprucht, hält ihn bis `locked_until` (Lease). Stürzt der Prozess ab, wird der
 * Job nach Ablauf der Lease wieder frei; es bleibt keine DB-Verbindung oder Transaktion offen.
 */

/** So oft prüft jede Instanz, ob ein Job fällig ist */
export const JOB_TICK_MS = 60 * 1000;
/** Standard-Lease: So lange darf ein Lauf höchstens dauern, bevor ihn eine andere Instanz übernehmen darf */
export const DEFAULT_JOB_LEASE_MS = 30 * 60 * 1000;
/** Ein Lauf gilt schon etwas vor Ablauf des Intervalls als fällig, damit Timer-Versatz nicht ein ganzes Intervall kostet */
const MAX_INTERVAL_TOLERANCE_MS = 30 * 1000;

export type ExclusiveResult<T> = { ran: true; value: T } | { ran: false };

export interface JobOptions {
  /** Mindestabstand zwischen zwei Starts im ganzen Cluster (0 = nur «nicht gleichzeitig») */
  intervalMs?: number;
  /** Lease-Dauer (Standard 30 Minuten) */
  leaseMs?: number;
}

const seconds = (ms: number) => ms / 1000;

/**
 * Lauf beanspruchen. true = diese Instanz darf jetzt laufen. Zeiten werden in UTC gespeichert
 * (wie Prisma die übrigen Zeitstempel ablegt) und nur in SQL verglichen.
 */
export async function claimJob(prisma: PrismaClient, name: string, options: JobOptions = {}): Promise<boolean> {
  const intervalMs = options.intervalMs ?? 0;
  const leaseMs = options.leaseMs ?? DEFAULT_JOB_LEASE_MS;
  const dueAfterMs = Math.max(0, intervalMs - Math.min(MAX_INTERVAL_TOLERANCE_MS, intervalMs / 10));
  const rows = await prisma.$queryRaw<{ name: string }[]>`
    INSERT INTO job_runs (name, last_started_at, locked_until)
    VALUES (
      ${name},
      now() AT TIME ZONE 'UTC',
      (now() AT TIME ZONE 'UTC') + ${seconds(leaseMs)}::double precision * interval '1 second'
    )
    ON CONFLICT (name) DO UPDATE
      SET last_started_at = EXCLUDED.last_started_at, locked_until = EXCLUDED.locked_until
      WHERE (job_runs.locked_until IS NULL OR job_runs.locked_until < now() AT TIME ZONE 'UTC')
        AND (job_runs.last_started_at IS NULL
             OR job_runs.last_started_at <= (now() AT TIME ZONE 'UTC') - ${seconds(dueAfterMs)}::double precision * interval '1 second')
    RETURNING name`;
  return rows.length === 1;
}

/** Lease freigeben (auch nach einem Fehler; der nächste Versuch folgt nach dem Intervall) */
export async function releaseJob(prisma: PrismaClient, name: string): Promise<void> {
  await prisma.$executeRaw`
    UPDATE job_runs SET locked_until = NULL, last_finished_at = now() AT TIME ZONE 'UTC'
    WHERE name = ${name}`;
}

/**
 * Führt `fn` nur aus, wenn keine andere Instanz denselben Job (`name`) gerade ausführt und (mit
 * `intervalMs`) der letzte Start im Cluster lange genug her ist.
 */
export async function runExclusive<T>(
  prisma: PrismaClient,
  name: string,
  fn: () => Promise<T>,
  options: JobOptions = {}
): Promise<ExclusiveResult<T>> {
  if (!(await claimJob(prisma, name, options))) return { ran: false };
  try {
    return { ran: true, value: await fn() };
  } finally {
    await releaseJob(prisma, name).catch(() => {
      // Freigeben scheiterte (z. B. DB weg): Die Lease läuft von selbst ab
    });
  }
}
