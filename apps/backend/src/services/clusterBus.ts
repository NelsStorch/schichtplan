/**
 * Nachrichten zwischen allen Backend-Instanzen (mehrere Replicas im Cluster) über Postgres
 * LISTEN/NOTIFY. Gebraucht für Signale, die sonst nur im eigenen Prozess ankämen: Live-Signale an
 * SSE-Clients (services/liveEvents.ts) und das Leeren von Caches (services/departmentCache.ts).
 *
 * Ablauf: Wer etwas meldet, wendet es sofort lokal an und schickt es per `pg_notify` an alle. Jede
 * Instanz hört mit einer eigenen Verbindung mit (`startClusterListener`) und ignoriert ihre eigenen
 * Nachrichten. Fällt die Verbindung weg, verbindet sie neu und meldet das als `reconnected`, damit
 * Caches geleert werden (Nachrichten dazwischen sind verloren).
 *
 * Wichtig: Nur Signale ohne Personendaten verschicken. NOTIFY-Payloads sind auf 8000 Bytes begrenzt.
 */
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import type { OrganizationType } from '@schichtplan/shared';
import type { LiveEventPayload } from './liveEvents.js';

export const CLUSTER_CHANNEL = 'schichtplan_cluster';
/** Etwas Luft unter der Postgres-Grenze von 8000 Bytes */
const MAX_PAYLOAD_BYTES = 7_500;
const RECONNECT_MIN_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;

/** Kennung dieses Prozesses, damit eigene Nachrichten nicht doppelt angewendet werden */
export const INSTANCE_ID = randomUUID();

export type ClusterMessage =
  | { kind: 'live'; payload: LiveEventPayload }
  | { kind: 'cache'; org?: OrganizationType; slug?: string };

type ClusterKind = ClusterMessage['kind'];
type HandlerFor<K extends ClusterKind> = (message: Extract<ClusterMessage, { kind: K }>) => void;

interface Logger {
  warn: (obj: object, msg: string) => void;
  info?: (obj: object, msg: string) => void;
}

const handlers = new Map<ClusterKind, Set<(message: ClusterMessage) => void>>();
const reconnectHandlers = new Set<() => void>();
let publisher: ((text: string) => Promise<unknown>) | null = null;
let busLog: Logger | null = null;

/** Auf Nachrichten einer Art von anderen Instanzen reagieren */
export function onClusterMessage<K extends ClusterKind>(kind: K, handler: HandlerFor<K>): () => void {
  let set = handlers.get(kind);
  if (!set) {
    set = new Set();
    handlers.set(kind, set);
  }
  const wrapped = handler as (message: ClusterMessage) => void;
  set.add(wrapped);
  return () => set.delete(wrapped);
}

/** Nach einem Verbindungsunterbruch: Nachrichten dazwischen sind verloren, Caches lieber leeren */
export function onClusterReconnect(handler: () => void): () => void {
  reconnectHandlers.add(handler);
  return () => reconnectHandlers.delete(handler);
}

/** Wie Nachrichten an die anderen Instanzen gehen (null = nur lokal, z. B. in Unit-Tests) */
export function setClusterPublisher(fn: ((text: string) => Promise<unknown>) | null, log: Logger | null = null): void {
  publisher = fn;
  busLog = log;
}

/** An alle anderen Instanzen schicken. Fehler werden nur geloggt, lokal ist die Änderung schon angewendet. */
export function publishCluster(message: ClusterMessage): void {
  if (!publisher) return;
  const text = JSON.stringify({ from: INSTANCE_ID, ...message });
  if (Buffer.byteLength(text, 'utf8') > MAX_PAYLOAD_BYTES) {
    busLog?.warn({ kind: message.kind, bytes: Buffer.byteLength(text, 'utf8') }, 'Cluster-Nachricht zu gross, nicht verschickt');
    return;
  }
  publisher(text).catch((err) => busLog?.warn({ err, kind: message.kind }, 'Cluster-Nachricht konnte nicht verschickt werden'));
}

/** Eingehende Nachricht verteilen (eigene Nachrichten und Unbekanntes werden ignoriert) */
export function dispatchClusterMessage(raw: string): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }
  if (!parsed || typeof parsed !== 'object') return;
  const { from, ...message } = parsed as { from?: unknown } & ClusterMessage;
  if (from === INSTANCE_ID) return;
  const set = handlers.get(message.kind);
  if (!set) return;
  for (const handler of set) {
    try {
      handler(message);
    } catch (err) {
      busLog?.warn({ err, kind: message.kind }, 'Cluster-Nachricht konnte nicht verarbeitet werden');
    }
  }
}

function notifyReconnect(): void {
  for (const handler of reconnectHandlers) {
    try {
      handler();
    } catch {
      // ein kaputter Handler soll die anderen nicht aufhalten
    }
  }
}

export interface ClusterListener {
  stop(): Promise<void>;
}

/**
 * Eigene Verbindung, die auf dem Kanal mithört und bei Abbruch (z. B. CNPG-Failover) neu verbindet.
 * Braucht eine direkte Verbindung zu Postgres: Über einen Pooler im Transaktionsmodus geht LISTEN nicht.
 */
export function startClusterListener(connectionString: string, log: Logger): ClusterListener {
  let stopped = false;
  let client: pg.Client | null = null;
  let retryTimer: NodeJS.Timeout | null = null;
  let attempt = 0;
  let connectedBefore = false;

  const scheduleReconnect = (failed: pg.Client) => {
    if (stopped || client !== failed) return;
    client = null;
    failed.removeAllListeners('notification');
    failed.end().catch(() => {});
    if (retryTimer) return;
    const delay = Math.min(RECONNECT_MAX_MS, RECONNECT_MIN_MS * 2 ** attempt);
    attempt++;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void connect();
    }, delay);
    retryTimer.unref();
  };

  const connect = async () => {
    if (stopped) return;
    const next = new pg.Client({ connectionString, connectionTimeoutMillis: 5_000, keepAlive: true });
    client = next;
    next.on('notification', (msg) => {
      if (msg.channel === CLUSTER_CHANNEL && msg.payload) dispatchClusterMessage(msg.payload);
    });
    next.on('error', (err) => {
      log.warn({ err }, 'Cluster-Bus: Verbindung gestört, verbinde neu');
      scheduleReconnect(next);
    });
    next.on('end', () => scheduleReconnect(next));
    try {
      await next.connect();
      await next.query(`LISTEN ${CLUSTER_CHANNEL}`);
      if (stopped) {
        await next.end().catch(() => {});
        return;
      }
      attempt = 0;
      if (connectedBefore) {
        log.info?.({}, 'Cluster-Bus: wieder verbunden');
        notifyReconnect();
      }
      connectedBefore = true;
    } catch (err) {
      log.warn({ err }, 'Cluster-Bus: Verbindung fehlgeschlagen, neuer Versuch folgt');
      scheduleReconnect(next);
    }
  };

  void connect();

  return {
    async stop() {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      const current = client;
      client = null;
      if (current) {
        current.removeAllListeners();
        current.on('error', () => {});
        await current.end().catch(() => {});
      }
    },
  };
}
