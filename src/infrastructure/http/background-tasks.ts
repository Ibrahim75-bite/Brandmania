import { after } from 'next/server';

export function scheduleBackgroundTask(task: () => Promise<void>): void {
  try {
    after(async () => {
      await task();
    });
  } catch {
    void task().catch(() => undefined);
  }
}

