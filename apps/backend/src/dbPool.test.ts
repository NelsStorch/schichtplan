import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectWithRetry, isRetryableConnectError } from './dbPool.js';

const fast = { budgetMs: 1_000, initialDelayMs: 1, maxDelayMs: 2 };

describe('dbPool', () => {
  afterEach(() => vi.useRealTimers());

  describe('isRetryableConnectError', () => {
    it('erkennt Fehler vor dem Verbindungsaufbau', () => {
      expect(isRetryableConnectError({ code: 'ECONNREFUSED' })).toBe(true);
      expect(isRetryableConnectError({ code: 'EAI_AGAIN' })).toBe(true);
      expect(isRetryableConnectError({ code: '57P03' })).toBe(true);
      expect(isRetryableConnectError(new Error('timeout exceeded when trying to connect'))).toBe(true);
      expect(isRetryableConnectError(new Error('Connection terminated due to connection timeout'))).toBe(true);
    });

    it('wiederholt keine Fehler mitten in einer Abfrage oder Anwendungsfehler', () => {
      expect(isRetryableConnectError({ code: 'ECONNRESET' })).toBe(false);
      expect(isRetryableConnectError({ code: '23505' })).toBe(false);
      expect(isRetryableConnectError(new Error('Connection terminated unexpectedly'))).toBe(false);
      expect(isRetryableConnectError(null)).toBe(false);
    });
  });

  describe('connectWithRetry', () => {
    it('liefert direkt bei Erfolg', async () => {
      const connect = vi.fn().mockResolvedValue('ok');
      await expect(connectWithRetry(connect, fast)).resolves.toBe('ok');
      expect(connect).toHaveBeenCalledTimes(1);
    });

    it('wiederholt bei ECONNREFUSED bis die Verbindung steht', async () => {
      const connect = vi
        .fn()
        .mockRejectedValueOnce({ code: 'ECONNREFUSED' })
        .mockRejectedValueOnce({ code: 'ECONNREFUSED' })
        .mockResolvedValue('ok');
      const onRetry = vi.fn();
      await expect(connectWithRetry(connect, fast, onRetry)).resolves.toBe('ok');
      expect(connect).toHaveBeenCalledTimes(3);
      expect(onRetry).toHaveBeenCalledTimes(2);
    });

    it('wirft Fehler, die nicht wiederholbar sind, sofort', async () => {
      const err = { code: '28P01', message: 'password authentication failed' };
      const connect = vi.fn().mockRejectedValue(err);
      await expect(connectWithRetry(connect, fast)).rejects.toBe(err);
      expect(connect).toHaveBeenCalledTimes(1);
    });

    it('gibt nach Ablauf des Zeitbudgets den letzten Fehler weiter', async () => {
      const err = { code: 'ECONNREFUSED' };
      const connect = vi.fn().mockRejectedValue(err);
      await expect(connectWithRetry(connect, { budgetMs: 20, initialDelayMs: 5, maxDelayMs: 5 })).rejects.toBe(err);
      expect(connect.mock.calls.length).toBeGreaterThan(1);
      expect(connect.mock.calls.length).toBeLessThan(10);
    });
  });
});
