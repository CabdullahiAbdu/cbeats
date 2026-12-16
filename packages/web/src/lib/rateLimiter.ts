/**
 * rateLimiter.ts — Client-seitiger Rate-Limiter mit exponentiellem Backoff.
 * Schützt Login und Recovery vor Brute-Force-Angriffen.
 */

export class RateLimiter {
  private attempts = 0;
  private lockedUntil = 0;
  private readonly maxAttempts: number;
  private readonly baseDelayMs: number;
  private readonly cooldownMs: number;

  constructor(maxAttempts = 5, baseDelayMs = 2000, cooldownMs = 60_000) {
    this.maxAttempts = maxAttempts;
    this.baseDelayMs = baseDelayMs;
    this.cooldownMs = cooldownMs;
  }

  /**
   * Prüft ob ein Versuch erlaubt ist.
   * @returns `allowed: true` oder `retryAfterMs` in Millisekunden.
   */
  check(): { allowed: boolean; retryAfterMs: number } {
    const now = Date.now();

    if (this.lockedUntil > now) {
      return { allowed: false, retryAfterMs: this.lockedUntil - now };
    }

    if (this.attempts >= this.maxAttempts) {
      this.lockedUntil = now + this.cooldownMs;
      return { allowed: false, retryAfterMs: this.cooldownMs };
    }

    return { allowed: true, retryAfterMs: 0 };
  }

  /** Nach einem fehlgeschlagenen Versuch aufrufen. */
  recordFailure(): void {
    this.attempts++;
    // Exponentielles Backoff: 2s → 4s → 8s → 16s → 32s → dann 60s Cooldown
    const delay = this.baseDelayMs * Math.pow(2, this.attempts - 1);
    this.lockedUntil = Date.now() + Math.min(delay, this.cooldownMs);
  }

  /** Nach einem erfolgreichen Versuch zurücksetzen. */
  reset(): void {
    this.attempts = 0;
    this.lockedUntil = 0;
  }

  /** Aktuelle Anzahl fehlgeschlagener Versuche. */
  getAttempts(): number {
    return this.attempts;
  }
}

/** Rate-Limiter für den Login (5 Versuche, 2s Base-Delay). */
export const loginLimiter = new RateLimiter(5, 2000, 60_000);

/** Rate-Limiter für die Recovery (3 Versuche, 5s Base-Delay, 2min Cooldown). */
export const recoveryLimiter = new RateLimiter(3, 5000, 120_000);
