import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import { buildApp } from './app.js';
import { ANSWER_RETENTION_INTERVAL_MS, purgeExpiredAnswers } from './services/answerRetention.js';
import { REMINDER_INTERVAL_MS, sendDueShiftReminders } from './services/shiftReminders.js';
import { isDatabaseOverloadError, sendServerAlert } from './services/serverAlert.js';
import { STATS_MAINTENANCE_INTERVAL_MS, runStatsMaintenance } from './services/statsMaintenance.js';
import { trackUsage } from './services/usageStats.js';
import { JOB_TICK_MS, runExclusive } from './services/jobLock.js';
import { UNVERIFIED_CLEANUP_INTERVAL_MS, deleteExpiredUnverifiedAccounts } from './services/unverifiedAccounts.js';
import { encryptLegacyCalendarTokens } from './services/calendarFeed.js';
import { purgeDisallowedPushSubscriptions } from './services/webPush.js';
import { DATA_RETENTION_INTERVAL_MS, runDataRetention } from './services/dataRetention.js';
import { SHARED_STATE_CLEANUP_INTERVAL_MS, cleanupSharedState } from './services/sharedStateCleanup.js';

const PORT = parseInt(process.env.PORT || '4000', 10);
const HOST = process.env.HOST || '0.0.0.0';

/** Push-Abos mit unerlaubten Adressen: Altlast, einmal pro Tag im ganzen Cluster prüfen reicht */
const PUSH_ENDPOINT_PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000;
/**
 * Klartext-Kalender-Tokens erst umstellen, wenn der Rollout sicher fertig ist: Ältere Instanzen finden nur den
 * Klartext und würden Abos sonst mit 404 beantworten.
 */
const CALENDAR_TOKEN_ENCRYPTION_DELAY_MS = 15 * 60 * 1000;
const CALENDAR_TOKEN_ENCRYPTION_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** DB-Aussetzer (DNS, Neustart, Backup, CNPG-Failover) erst melden, wenn sie so lange anhalten */
const DB_OUTAGE_BEFORE_ALERT_MS = 30 * 60 * 1000;

type App = Awaited<ReturnType<typeof buildApp>>;

/**
 * Hintergrund-Jobs bei mehreren Backend-Instanzen: Jede Instanz fragt jede Minute (JOB_TICK_MS), ob ein
 * Job fällig ist. Ob er läuft, entscheidet runExclusive über die Tabelle job_runs: höchstens einmal pro
 * Intervall im ganzen Cluster und nie gleichzeitig (services/jobLock.ts).
 */
function startTicker(app: App, task: () => unknown, firstDelayMs: number) {
  const timer = setInterval(task, JOB_TICK_MS);
  timer.unref();
  const first = setTimeout(task, firstDelayMs);
  first.unref();
  app.addHook('onClose', async () => {
    clearInterval(timer);
    clearTimeout(first);
  });
}

async function main() {
  const app = await buildApp();

  // Kubernetes stoppt alte Pods beim Rollout mit SIGTERM: laufende Anfragen fertig beantworten,
  // DB-Verbindungen schliessen, dann beenden (nach 9 s spätestens, terminationGracePeriodSeconds ist höher)
  let closing = false;
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      if (closing) return;
      closing = true;
      app.log.info({ signal }, 'Backend fährt herunter');
      setTimeout(() => process.exit(1), 9_000).unref();
      app.close().then(
        () => process.exit(0),
        (err) => {
          app.log.error(err, 'Fehler beim Herunterfahren');
          process.exit(1);
        }
      );
    });
  }

  // Erinnerungs-Mails vor Schichten: nur wenn ausdrücklich eingeschaltet. Hooks müssen vor
  // listen() registriert sein (danach wirft Fastify FST_ERR_INSTANCE_ALREADY_LISTENING).
  if (process.env.SHIFT_REMINDERS_ENABLED === 'true') {
    // Kurze DB-Verbindungsaussetzer heilen sich beim nächsten Lauf von selbst, weil Erinnerungen atomar
    // «geclaimt» werden. Alarm daher erst, wenn die DB seit 30 Minuten nicht erreichbar ist (danach
    // höchstens alle 30 Minuten erneut); andere Fehler alarmieren sofort.
    let dbFailingSince: number | null = null;
    let consecutiveDbFailures = 0;
    const run = () =>
      runExclusive(app.prisma, 'shift-reminders', () => sendDueShiftReminders(app.prisma), {
        intervalMs: REMINDER_INTERVAL_MS,
      })
        .then((res) => {
          dbFailingSince = null;
          consecutiveDbFailures = 0;
          if (!res.ran) return; // nicht fällig oder läuft gerade in einer anderen Instanz
          const sent = res.value;
          trackUsage('JOB_RUN', { dim: 'SHIFT_REMINDERS' });
          if (sent > 0) {
            trackUsage('JOB_ITEMS', { dim: 'SHIFT_REMINDERS', n: sent });
            app.log.info({ sent }, 'Schicht-Erinnerungen verschickt');
          }
        })
        .catch((err) => {
          trackUsage('JOB_FAILED', { dim: 'SHIFT_REMINDERS' });
          const dbError = isDatabaseOverloadError(err);
          if (dbError) {
            consecutiveDbFailures++;
            dbFailingSince ??= Date.now();
            if (Date.now() - dbFailingSince < DB_OUTAGE_BEFORE_ALERT_MS) {
              app.log.warn({ err, consecutiveDbFailures }, 'Schicht-Erinnerungen: DB kurz nicht erreichbar, neuer Versuch beim nächsten Lauf');
              return;
            }
            dbFailingSince = Date.now();
          } else {
            dbFailingSince = null;
            consecutiveDbFailures = 0;
          }
          app.log.error(err, 'Schicht-Erinnerungen fehlgeschlagen');
          void sendServerAlert({
            category: dbError ? 'DB_OVERLOAD' : 'SERVER_ERROR',
            level: 'CRITICAL',
            title: 'Hintergrund-Job: Schicht-Erinnerungen fehlgeschlagen',
            message: dbError
              ? `Der periodische Versand von Schicht-Erinnerungen scheitert seit über 30 Minuten an der Datenbankverbindung (${consecutiveDbFailures} Versuche).`
              : 'Der periodische Versand von Schicht-Erinnerungen ist mit einem Fehler abgebrochen.',
            error: err,
          }).catch(() => {});
        });
    startTicker(app, run, 60 * 1000);
    app.log.info('Schicht-Erinnerungen eingeschaltet');
  }

  // Antworten auf eigene Fragen nach der eingestellten Frist löschen (immer an, auch vor listen())
  let answerDbFailingSince: number | null = null;
  const purge = () =>
    runExclusive(app.prisma, 'answer-retention', () => purgeExpiredAnswers(app.prisma), {
      intervalMs: ANSWER_RETENTION_INTERVAL_MS,
    })
      .then((res) => {
        answerDbFailingSince = null;
        if (!res.ran) return;
        const deleted = res.value;
        trackUsage('JOB_RUN', { dim: 'ANSWER_RETENTION' });
        if (deleted > 0) {
          trackUsage('JOB_ITEMS', { dim: 'ANSWER_RETENTION', n: deleted });
          app.log.info({ deleted }, 'Abgelaufene Antworten gelöscht');
        }
      })
      .catch((err) => {
        trackUsage('JOB_FAILED', { dim: 'ANSWER_RETENTION' });
        app.log.error(err, 'Löschen abgelaufener Antworten fehlgeschlagen');
        if (!isDatabaseOverloadError(err)) return;
        // Jede Minute ein neuer Versuch: erst nach 30 Minuten Ausfall alarmieren
        answerDbFailingSince ??= Date.now();
        if (Date.now() - answerDbFailingSince < DB_OUTAGE_BEFORE_ALERT_MS) return;
        answerDbFailingSince = Date.now();
        void sendServerAlert({
          category: 'DB_OVERLOAD',
          level: 'CRITICAL',
          title: 'Hintergrund-Job: Datenbank überlastet beim Löschen abgelaufener Antworten',
          message: 'Die Datenbankverbindung beim Aufräumen abgelaufener Antworten scheitert seit über 30 Minuten.',
          error: err,
        }).catch(() => {});
      });
  startTicker(app, purge, 2 * 60 * 1000);

  // Unbestätigte Passwort-Konten löschen, sobald kein gültiger Bestätigungslink mehr offen ist (24 h)
  const cleanupUnverified = () =>
    runExclusive(app.prisma, 'unverified-accounts', () => deleteExpiredUnverifiedAccounts(app.prisma, app.log), {
      intervalMs: UNVERIFIED_CLEANUP_INTERVAL_MS,
    })
      .then((res) => {
        if (!res.ran) return;
        const deleted = res.value;
        trackUsage('JOB_RUN', { dim: 'UNVERIFIED_ACCOUNTS' });
        if (deleted > 0) {
          trackUsage('JOB_ITEMS', { dim: 'UNVERIFIED_ACCOUNTS', n: deleted });
          app.log.info({ deleted }, 'Unbestätigte Konten gelöscht');
        }
      })
      .catch((err) => {
        trackUsage('JOB_FAILED', { dim: 'UNVERIFIED_ACCOUNTS' });
        app.log.error(err, 'Löschen unbestätigter Konten fehlgeschlagen');
      });
  startTicker(app, cleanupUnverified, 4 * 60 * 1000);

  // Aufbewahrungsfristen: alte Protokolle löschen, inaktive Konten ankündigen und löschen (täglich)
  const retention = () =>
    runExclusive(app.prisma, 'data-retention', () => runDataRetention(app.prisma, app.log), {
      intervalMs: DATA_RETENTION_INTERVAL_MS,
    })
      .then((res) => {
        if (!res.ran) return;
        const r = res.value;
        trackUsage('JOB_RUN', { dim: 'DATA_RETENTION' });
        const total = r.signupLogs + r.messages + r.auditLogs + r.auditIps + r.warned + r.deletedAccounts;
        if (total > 0) {
          trackUsage('JOB_ITEMS', { dim: 'DATA_RETENTION', n: total });
          app.log.info(r, 'Aufbewahrungsfristen angewendet');
        }
      })
      .catch((err) => {
        trackUsage('JOB_FAILED', { dim: 'DATA_RETENTION' });
        app.log.error(err, 'Aufbewahrungsfristen fehlgeschlagen');
      });
  startTicker(app, retention, 5 * 60 * 1000);

  // Push-Abos mit unerlaubten Adressen (aus der Zeit vor der Prüfung) wegräumen, einmal pro Tag im Cluster
  const purgePush = () =>
    runExclusive(app.prisma, 'push-endpoint-purge', () => purgeDisallowedPushSubscriptions(app.prisma), {
      intervalMs: PUSH_ENDPOINT_PURGE_INTERVAL_MS,
    })
      .then((res) => {
        if (res.ran && res.value > 0) app.log.warn({ deleted: res.value }, 'Push-Abos mit unerlaubter Adresse gelöscht');
      })
      .catch((err) => app.log.error(err, 'Bereinigen der Push-Abos fehlgeschlagen'));
  startTicker(app, purgePush, 30 * 1000);

  // Altbestand: Kalender-Tokens im Klartext verschlüsseln (danach gibt es nichts mehr zu tun)
  const encryptCalendarTokens = () => {
    if (process.uptime() * 1000 < CALENDAR_TOKEN_ENCRYPTION_DELAY_MS) return;
    return runExclusive(app.prisma, 'calendar-token-encryption', () => encryptLegacyCalendarTokens(app.prisma), {
      intervalMs: CALENDAR_TOKEN_ENCRYPTION_INTERVAL_MS,
    })
      .then((res) => {
        if (res.ran && res.value > 0) app.log.info({ converted: res.value }, 'Kalender-Tokens verschlüsselt');
      })
      .catch((err) => app.log.error(err, 'Verschlüsseln der Kalender-Tokens fehlgeschlagen'));
  };
  startTicker(app, encryptCalendarTokens, CALENDAR_TOKEN_ENCRYPTION_DELAY_MS);

  // Geteilter Zustand: abgelaufene Einträge der Versuchsbremsen und Cevi.DB-Verknüpfungen löschen
  const cleanupShared = () =>
    runExclusive(app.prisma, 'shared-state-cleanup', () => cleanupSharedState(app.prisma), {
      intervalMs: SHARED_STATE_CLEANUP_INTERVAL_MS,
    })
      .then((res) => {
        if (!res.ran) return;
        const total = res.value.rateLimitHits + res.value.pendingLinks;
        if (total > 0) app.log.info(res.value, 'Geteilten Zustand aufgeräumt');
      })
      .catch((err) => app.log.error(err, 'Aufräumen des geteilten Zustands fehlgeschlagen'));
  startTicker(app, cleanupShared, 6 * 60 * 1000);

  // Nutzungsstatistik: Momentaufnahme des Vortags, alte Stundenwerte zusammenfassen, Altes löschen
  const maintainStats = () =>
    runExclusive(app.prisma, 'stats-maintenance', () => runStatsMaintenance(app.prisma), {
      intervalMs: STATS_MAINTENANCE_INTERVAL_MS,
    })
      .then((res) => {
        if (!res.ran) return;
        const rolled = res.value;
        trackUsage('JOB_RUN', { dim: 'STATS_MAINTENANCE' });
        if (rolled > 0) trackUsage('JOB_ITEMS', { dim: 'STATS_MAINTENANCE', n: rolled });
      })
      .catch((err) => {
        trackUsage('JOB_FAILED', { dim: 'STATS_MAINTENANCE' });
        app.log.error(err, 'Pflege der Statistik fehlgeschlagen');
      });
  startTicker(app, maintainStats, 3 * 60 * 1000);

  try {
    await app.listen({ port: PORT, host: HOST });
    app.log.info(`Schichtplan Backend läuft auf http://${HOST}:${PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
