export function waitForBackup(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    const cancel = () => { clearTimeout(timer); reject(signal?.reason); };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    signal?.addEventListener('abort', cancel, { once: true });
  });
}

export async function fetchBackup(url: string, init: RequestInit, send = fetch, wait = waitForBackup) {
  const maxRetries = 3;
  for (let attempt = 0; ; attempt++) {
    const response = await send(url, init);
    if ((init.method || 'GET') !== 'GET' || response.status !== 429 || attempt === maxRetries) return response;
    const header = response.headers.get('Retry-After');
    const instructed = header == null ? NaN : /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
    const delay = Number.isFinite(instructed) ? Math.max(1000, instructed) : 4000 * (2 ** attempt);
    if (delay > 60_000) return response;
    await response.body?.cancel();
    await wait(delay, init.signal ?? undefined);
  }
}
