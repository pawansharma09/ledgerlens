import { describe, expect, it } from "vitest";
import { SlidingWindowRateLimiter } from "@/lib/server/rate-limit";

describe("SlidingWindowRateLimiter", () => {
  it("allows requests up to the limit and blocks excess within window", () => {
    const limiter = new SlidingWindowRateLimiter({ maxRequests: 3, windowMs: 60_000 });

    expect(limiter.check("10.0.0.1", 1000).allowed).toBe(true);
    expect(limiter.check("10.0.0.1", 2000).allowed).toBe(true);
    const third = limiter.check("10.0.0.1", 3000);
    expect(third.allowed).toBe(true);
    expect(third.remaining).toBe(0);

    const blocked = limiter.check("10.0.0.1", 4000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Independent IP still allowed
    expect(limiter.check("10.0.0.2", 4000).allowed).toBe(true);
  });

  it("recovers capacity once earlier timestamps fall outside the sliding window", () => {
    const limiter = new SlidingWindowRateLimiter({ maxRequests: 2, windowMs: 10_000 });

    expect(limiter.check("10.0.0.1", 0).allowed).toBe(true);
    expect(limiter.check("10.0.0.1", 1000).allowed).toBe(true);
    expect(limiter.check("10.0.0.1", 2000).allowed).toBe(false);

    // At t = 10_001, timestamp 0 has expired
    const recovered = limiter.check("10.0.0.1", 10_001);
    expect(recovered.allowed).toBe(true);
  });
});
