export interface RetainableInvestigationRun {
  isActive(): boolean;
}

export type RetentionTimer = (callback: () => void, delayMilliseconds: number) => unknown;

export function scheduleRunCleanup<T extends RetainableInvestigationRun>(runs: Map<string, T>, id: string, run: T, retentionMilliseconds: number, timer: RetentionTimer = (callback, delay) => setTimeout(callback, delay)): void {
  timer(() => {
    if (runs.get(id) === run && !run.isActive()) runs.delete(id);
  }, retentionMilliseconds);
}
