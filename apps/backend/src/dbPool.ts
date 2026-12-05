/**
 * pg-Pool mit Wiederholung beim Verbindungsaufbau.
 *
 * Bei einem geplanten Switchover oder Failover von pg-prod ist der rw-Service für einige Sekunden ohne Endpoint.
 * Statt sofort `P1001 Can't reach database server` zu liefern, versucht der Pool den Aufbau innerhalb eines
 * kleinen Zeitbudgets erneut.
 *
 * Wiederholt werden ausschliesslich Fehler VOR dem Verbindungsaufbau (kein Statement ist gelaufen). Damit ist die
 * Wiederholung auch für Schreiboperationen und Transaktionen sicher. Fehler während einer laufenden Abfrage
 * (z. B. ECONNRESET mitten im Statement) werden bewusst nicht wiederholt.
 */
import pg from 'pg';

export interface ConnectRetryOptions {
  /** Gesamtbudget inkl. Wartezeiten in ms */
  budgetMs: number;
  /** Wartezeit vor dem 1. Wiederholungsversuch in ms (verdoppelt sich, max. maxDelayMs) */
  initialDelayMs: number;
  maxDelayMs: number;
}

export const DEFAULT_CONNECT_RETRY: ConnectRetryOptions = {
  budgetMs: 12_000,
  initialDelayMs: 250,
  maxDelayMs: 2_000,
};

const RETRYABLE_CODES = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  // 57P01 admin_shutdown, 57P03 cannot_connect_now (Server fährt hoch/herunter)
  '57P01',
  '57P03',
]);

/** Erkennt Fehler, bei denen sicher noch keine Abfrage ausgeführt wurde (Verbindungsaufbau gescheitert) */
export function isRetryableConnectError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  if (typeof e.code === 'string' && RETRYABLE_CODES.has(e.code)) return true;
  const msg = String(e.message ?? '').toLowerCase();
  return (
    msg.includes('timeout exceeded when trying to connect') ||
    msg.includes('connection terminated due to connection timeout') ||
    msg.includes('the database system is starting up') ||
    msg.includes('the database system is shutting down')
  );
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Führt `connect` aus und wiederholt bei Verbindungsaufbau-Fehlern innerhalb des Zeitbudgets */
export async function connectWithRetry<T>(
  connect: () => Promise<T>,
  options: ConnectRetryOptions = DEFAULT_CONNECT_RETRY,
  onRetry?: (err: unknown, attempt: number, delayMs: number) => void,
): Promise<T> {
  const startedAt = Date.now();
  let delay = options.initialDelayMs;
  for (let attempt = 1; ; attempt++) {
    try {
      return await connect();
    } catch (err) {
      const remaining = options.budgetMs - (Date.now() - startedAt);
      if (!isRetryableConnectError(err) || remaining <= delay) throw err;
      onRetry?.(err, attempt, delay);
      await sleep(delay);
      delay = Math.min(delay * 2, options.maxDelayMs);
    }
  }
}

type PoolClient = pg.PoolClient;
type ConnectCallback = (err: Error | undefined, client: PoolClient | undefined, done: (release?: unknown) => void) => void;

export class RetryingPool extends pg.Pool {
  private readonly retryOptions: ConnectRetryOptions;

  constructor(config: pg.PoolConfig, retryOptions: ConnectRetryOptions = DEFAULT_CONNECT_RETRY) {
    super(config);
    this.retryOptions = retryOptions;
  }

  // pg.Pool.connect hat Promise- und Callback-Form; Pool.query() nutzt intern die Callback-Form.
  // biome-ignore lint/suspicious/noExplicitAny: Überladungen von pg.Pool.connect
  connect(callback?: any): any {
    const promise = connectWithRetry(
      () => super.connect() as Promise<PoolClient>,
      this.retryOptions,
      (err, attempt, delayMs) => {
        console.warn(
          `[db] Verbindungsaufbau fehlgeschlagen (${(err as { code?: string }).code ?? 'unbekannt'}), Versuch ${attempt}, neuer Versuch in ${delayMs} ms`,
        );
      },
    );
    if (!callback) return promise;
    const cb = callback as ConnectCallback;
    promise.then(
      (client) => cb(undefined, client, (release) => client.release(release as Error | boolean | undefined)),
      (err) => cb(err, undefined, () => {}),
    );
    return undefined;
  }
}
