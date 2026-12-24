export interface ConcurrencyOptions<T> {
  items: readonly T[];
  concurrency: number;
  shouldStop?: () => boolean;
  onProgress?: (completed: number, total: number, lastItem: T) => void;
  worker: (item: T, index: number) => Promise<'ok' | 'stop' | 'error'>;
}

export interface ConcurrencySummary {
  completed: number;
  succeeded: number;
  failed: number;
  stopped: boolean;
}

export function chunkArray<T>(items: readonly T[], chunkSize: number): T[][] {
  const safeSize = Math.max(1, Math.floor(chunkSize));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    out.push(items.slice(i, i + safeSize));
  }
  return out;
}

export function isDailyQuotaErrorText(text: string): boolean {
  return /requests per day|per day on free tier|retry in \d+h|daily quota|DAILY_QUOTA_EXCEEDED/i.test(
    text
  );
}

export function shouldRetryStatus(status: number, bodyText = ''): boolean {
  if (isDailyQuotaErrorText(bodyText)) return false;
  return (
    status === 408 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

export function parseRetryDelayMs(
  attempt: number,
  options?: {
    baseMs?: number;
    maxMs?: number;
    retryAfterHeader?: string | null;
    jitter?: number;
  }
): number {
  const baseMs = options?.baseMs ?? 600;
  const maxMs = options?.maxMs ?? 5_000;
  const retryAfterRaw = options?.retryAfterHeader?.trim();
  if (retryAfterRaw) {
    const seconds = Number(retryAfterRaw);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(maxMs, Math.max(250, Math.round(seconds * 1000)));
    }
  }
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attempt - 1)));
  const jitter = options?.jitter ?? Math.random() * 250;
  return Math.min(maxMs, Math.round(exp + jitter));
}

export function computeSafeConcurrency(
  isUnlimited: boolean,
  remainingFreeQuota: number,
  maxUnlimited = 4
): number {
  if (isUnlimited) {
    return Math.max(1, Math.min(6, Math.floor(maxUnlimited)));
  }
  if (remainingFreeQuota <= 1) return 1;
  return Math.min(2, Math.floor(remainingFreeQuota));
}

export async function runWithConcurrency<T>(
  options: ConcurrencyOptions<T>
): Promise<ConcurrencySummary> {
  const total = options.items.length;
  if (total === 0) {
    return { completed: 0, succeeded: 0, failed: 0, stopped: false };
  }

  const workerCount = Math.max(1, Math.min(total, Math.floor(options.concurrency)));
  let nextIndex = 0;
  let completed = 0;
  let succeeded = 0;
  let failed = 0;
  let stopped = false;

  const runWorker = async () => {
    while (!stopped) {
      if (options.shouldStop?.()) {
        stopped = true;
        break;
      }
      const idx = nextIndex;
      if (idx >= total) break;
      nextIndex += 1;
      const item = options.items[idx];
      let outcome: 'ok' | 'stop' | 'error' = 'error';
      try {
        outcome = await options.worker(item, idx);
      } catch {
        outcome = 'error';
      }
      if (outcome === 'stop') {
        stopped = true;
        break;
      }
      if (outcome === 'ok') {
        succeeded += 1;
      } else {
        failed += 1;
      }
      completed += 1;
      options.onProgress?.(completed, total, item);
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return { completed, succeeded, failed, stopped };
}
