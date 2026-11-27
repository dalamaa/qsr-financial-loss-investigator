const MINUTE_MS = 60_000;

export interface InvestigationAdmissionConfig {
  maxActive: number;
  startsPerMinute: number;
  dailyLiveBudget: number;
  now?: () => number;
}

export type InvestigationAdmissionDecision =
  | { allowed: true; activeCount: number; dailyLiveCount: number }
  | { allowed: false; reason: "capacity" | "rate-limit" | "daily-budget"; status: 429 | 503; retryAfterSeconds: number; message: string };

function utcDateKey(milliseconds: number): string {
  return new Date(milliseconds).toISOString().slice(0, 10);
}

function secondsUntilNextUtcDay(milliseconds: number): number {
  const nextDay = new Date(milliseconds);
  nextDay.setUTCHours(24, 0, 0, 0);
  return Math.max(1, Math.ceil((nextDay.getTime() - milliseconds) / 1_000));
}

export class InvestigationAdmission {
  private readonly now: () => number;
  private readonly requestTimes: number[] = [];
  private activeCount = 0;
  private liveDate = "";
  private dailyLiveCount = 0;

  constructor(private readonly config: InvestigationAdmissionConfig) {
    this.now = config.now ?? Date.now;
  }

  tryAdmit(liveInference: boolean): InvestigationAdmissionDecision {
    const timestamp = this.now();
    while (this.requestTimes[0] !== undefined && timestamp - this.requestTimes[0] >= MINUTE_MS) this.requestTimes.shift();

    if (this.activeCount >= this.config.maxActive) {
      return { allowed: false, reason: "capacity", status: 503, retryAfterSeconds: 30, message: "The investigation service is busy with two investigations. Please try again shortly." };
    }

    if (this.requestTimes.length >= this.config.startsPerMinute) {
      const oldest = this.requestTimes[0] ?? timestamp;
      return { allowed: false, reason: "rate-limit", status: 429, retryAfterSeconds: Math.max(1, Math.ceil((oldest + MINUTE_MS - timestamp) / 1_000)), message: "Investigation start requests are temporarily rate-limited. Please try again shortly." };
    }

    if (liveInference) {
      const dateKey = utcDateKey(timestamp);
      if (this.liveDate !== dateKey) {
        this.liveDate = dateKey;
        this.dailyLiveCount = 0;
      }
      if (this.dailyLiveCount >= this.config.dailyLiveBudget) {
        return { allowed: false, reason: "daily-budget", status: 429, retryAfterSeconds: secondsUntilNextUtcDay(timestamp), message: "The daily live-investigation budget has been reached. Offline mode remains available; live investigations resume tomorrow." };
      }
      this.dailyLiveCount += 1;
    }

    this.requestTimes.push(timestamp);
    this.activeCount += 1;
    return { allowed: true, activeCount: this.activeCount, dailyLiveCount: this.dailyLiveCount };
  }

  release(): void {
    this.activeCount = Math.max(0, this.activeCount - 1);
  }

  getActiveCount(): number {
    return this.activeCount;
  }
}
