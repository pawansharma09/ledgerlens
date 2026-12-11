export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  timestamps: number[];
}

/**
 * In-memory sliding-window rate limiter keyed by client IP.
 * Suitable for single-instance & serverless edge/node warm instances
 * to protect free-tier Gemini API quotas against burst traffic.
 */
export class SlidingWindowRateLimiter {
  private readonly store = new Map<string, BucketEntry>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(config: RateLimitConfig = { maxRequests: 12, windowMs: 60_000 }) {
    this.maxRequests = config.maxRequests;
    this.windowMs = config.windowMs;
  }

  check(key: string, now: number = Date.now()): RateLimitResult {
    this.pruneStaleKeys(now);

    const windowStart = now - this.windowMs;
    const entry = this.store.get(key) ?? { timestamps: [] };
    const activeTimestamps = entry.timestamps.filter((ts) => ts > windowStart);

    if (activeTimestamps.length >= this.maxRequests) {
      const oldestInWindow = activeTimestamps[0] ?? now;
      const resetAt = oldestInWindow + this.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));

      this.store.set(key, { timestamps: activeTimestamps });
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        resetAt,
        retryAfterSeconds,
      };
    }

    activeTimestamps.push(now);
    this.store.set(key, { timestamps: activeTimestamps });

    const oldest = activeTimestamps[0] ?? now;
    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - activeTimestamps.length),
      resetAt: oldest + this.windowMs,
      retryAfterSeconds: 0,
    };
  }

  reset(key?: string): void {
    if (key) {
      this.store.delete(key);
    } else {
      this.store.clear();
    }
  }

  private pruneStaleKeys(now: number): void {
    if (this.store.size < 500) return;
    const cutoff = now - this.windowMs;
    for (const [key, entry] of this.store.entries()) {
      const hasRecent = entry.timestamps.some((ts) => ts > cutoff);
      if (!hasRecent) {
        this.store.delete(key);
      }
    }
  }
}

export const extractRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 12,
  windowMs: 60_000,
});

export function getClientIp(headers: Headers): string {
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}
