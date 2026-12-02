import { afterEach, describe, expect, it, vi } from 'vitest';
import { INSTANCE_ID, dispatchClusterMessage, onClusterMessage, publishCluster, setClusterPublisher } from './clusterBus.js';
import { liveEvents, type LiveEventPayload } from './liveEvents.js';
import { departmentCache } from './departmentCache.js';
import type { Department, PrismaClient } from '../db.js';

const fromOther = (message: object) => JSON.stringify({ from: 'andere-instanz', ...message });

describe('Cluster-Bus', () => {
  afterEach(() => {
    setClusterPublisher(null);
    liveEvents.clear();
    departmentCache.clear();
  });

  it('schickt Live-Signale an die anderen Instanzen und liefert sie lokal sofort aus', () => {
    const sent: string[] = [];
    setClusterPublisher(async (text) => sent.push(text));
    const received: LiveEventPayload[] = [];
    const unsubscribe = liveEvents.subscribe('sola', (p) => received.push(p), 'dep-1');

    liveEvents.notify({ slug: 'sola', departmentId: 'dep-1', shiftId: 's1' });

    expect(received).toHaveLength(1);
    expect(sent).toHaveLength(1);
    const message = JSON.parse(sent[0]);
    expect(message).toMatchObject({ from: INSTANCE_ID, kind: 'live', payload: { slug: 'sola', shiftId: 's1' } });
    unsubscribe();
  });

  it('liefert Signale anderer Instanzen an die eigenen SSE-Clients, eigene nicht doppelt', () => {
    const received: LiveEventPayload[] = [];
    const unsubscribe = liveEvents.subscribe('sola', (p) => received.push(p), 'dep-1');
    const payload = { type: 'SLOT_UPDATED', slug: 'sola', departmentId: 'dep-1', timestamp: 1 };

    dispatchClusterMessage(fromOther({ kind: 'live', payload }));
    dispatchClusterMessage(JSON.stringify({ from: INSTANCE_ID, kind: 'live', payload }));
    dispatchClusterMessage('kein json');

    expect(received).toEqual([payload]);
    unsubscribe();
  });

  it('leert den Abteilungs-Cache, wenn eine andere Instanz eine Abteilung ändert', async () => {
    const findUnique = vi.fn().mockResolvedValue({ id: 'd1', slug: 'wetzikon' } as unknown as Department);
    const prisma = { department: { findUnique } } as unknown as PrismaClient;
    await departmentCache.getDepartment(prisma, 'CEVI', 'wetzikon');
    await departmentCache.getDepartment(prisma, 'CEVI', 'wetzikon');
    expect(findUnique).toHaveBeenCalledTimes(1);

    dispatchClusterMessage(fromOther({ kind: 'cache', org: 'CEVI', slug: 'wetzikon' }));
    await departmentCache.getDepartment(prisma, 'CEVI', 'wetzikon');
    expect(findUnique).toHaveBeenCalledTimes(2);
  });

  it('meldet eigene Cache-Änderungen an die anderen Instanzen', () => {
    const sent: string[] = [];
    setClusterPublisher(async (text) => sent.push(text));
    departmentCache.invalidate('CEVI', 'wetzikon');
    expect(JSON.parse(sent[0])).toMatchObject({ kind: 'cache', org: 'CEVI', slug: 'wetzikon' });
  });

  it('verschickt zu grosse Nachrichten nicht und übersteht Fehler beim Senden', async () => {
    const warn = vi.fn();
    const publisher = vi.fn().mockRejectedValue(new Error('DB weg'));
    setClusterPublisher(publisher, { warn });
    publishCluster({ kind: 'cache', org: 'CEVI', slug: 'x'.repeat(10_000) });
    expect(publisher).not.toHaveBeenCalled();
    publishCluster({ kind: 'cache', org: 'CEVI', slug: 'ok' });
    await new Promise((r) => setTimeout(r, 0));
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('ruft Handler pro Art auf und lässt sie wieder abmelden', () => {
    const handler = vi.fn();
    const off = onClusterMessage('cache', handler);
    dispatchClusterMessage(fromOther({ kind: 'cache' }));
    off();
    dispatchClusterMessage(fromOther({ kind: 'cache' }));
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
