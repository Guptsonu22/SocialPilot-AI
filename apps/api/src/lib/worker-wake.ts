import { env } from '../config/env';

let lastPingAt = 0;

export function wakeWorker(force = false): void {
  const target = env.WORKER_WAKE_URL?.trim();
  if (!target) return;

  const now = Date.now();
  if (!force && now - lastPingAt < 30_000) {
    return;
  }
  lastPingAt = now;

  const base = target.replace(/\/$/, '');
  const url = base.startsWith('http')
    ? `${base}/health`
    : base.includes(':')
      ? `http://${base}/health`
      : `https://${base}/health`;

  fetch(url).catch(() => undefined);
}
