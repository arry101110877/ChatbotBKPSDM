interface RateLimitEntry {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __bkpsdmRateLimitStore?: Map<string, RateLimitEntry>;
};

const store =
  globalForRateLimit.__bkpsdmRateLimitStore ??
  (globalForRateLimit.__bkpsdmRateLimitStore = new Map<string, RateLimitEntry>());

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  now = Date.now()
): RateLimitResult {
  const windowStart = now - windowMs;
  const entry = store.get(key) ?? { timestamps: [] };

  // Prune expired timestamps
  const valid = entry.timestamps.filter((ts) => ts > windowStart);

  if (valid.length >= maxRequests) {
    const oldest = valid[0] ?? now;
    const resetAt = oldest + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    store.set(key, { timestamps: valid });
    return {
      allowed: false,
      remaining: 0,
      resetAt,
      retryAfterSeconds,
    };
  }

  valid.push(now);
  store.set(key, { timestamps: valid });

  // Prevent unbounded growth on long-lived servers
  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      const active = v.timestamps.filter((ts) => ts > windowStart);
      if (active.length === 0) {
        store.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - valid.length),
    resetAt: now + windowMs,
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitStore(): void {
  store.clear();
}
