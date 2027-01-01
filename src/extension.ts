import { randomUUID } from 'crypto';
import * as vscode from 'vscode';
import { createEmptyDay } from './core/aggregator';
import { toDateKey } from './core/dates';
import { totalMinutes } from './core/scoring';
import { DayCache } from './storage/dayCache';
import { LocalStore } from './storage/localStore';
import { ActivityTracker, formatDuration } from './tracking/tracker';

let tracker: ActivityTracker | undefined;
let dayCache: DayCache | undefined;
let flushTimer: NodeJS.Timeout | undefined;

function getDeviceId(context: vscode.ExtensionContext): string {
  const existing = context.globalState.get<string>('devpulse.deviceId');
  if (existing) {
    return existing;
  }
  const created = randomUUID();
  void context.globalState.update('devpulse.deviceId', created);
  return created;
}

function readExcludePatterns(): string[] {
  return vscode.workspace.getConfiguration('devpulse').get<string[]>('excludePatterns', []);
}

function scheduleFlush(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
  }
  // Debounce 5 detik: event edit sangat sering, penulisan file dibuat berkala.
  flushTimer = setTimeout(() => {
    flushTimer = undefined;
    void dayCache?.flush().catch((error: unknown) => {
      console.error('DevPulse: gagal menulis data lokal', error);
    });
  }, 5000);
}

export function activate(context: vscode.ExtensionContext): void {
  const store = new LocalStore(context.globalStorageUri.fsPath);
  dayCache = new DayCache(store);
  const config = vscode.workspace.getConfiguration('devpulse');

  tracker = new ActivityTracker(
    {
      deviceId: getDeviceId(context),
      idleTimeoutMs: config.get<number>('idleTimeoutMinutes', 5) * 60000,
      heartbeatMs: 30000,
      excludePatterns: readExcludePatterns(),
      goalMinutesPerDay: config.get<number>('goalMinutesPerDay', 120),
      getTodayMinutes: () => {
        const today = toDateKey(new Date());
        return totalMinutes(dayCache?.peekDay(today) ?? createEmptyDay(today));
      },
    },
    {
      onIncrement: (increment) => {
        void dayCache
          ?.applyIncrement(increment)
          .then(() => {
            scheduleFlush();
            tracker?.refreshStatusBar();
          })
          .catch((error: unknown) => console.error('DevPulse: gagal mencatat aktivitas', error));
      },
      onStateChange: () => scheduleFlush(),
    }
  );
  context.subscriptions.push(tracker);

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (!event.affectsConfiguration('devpulse') || !tracker) {
        return;
      }
      const updated = vscode.workspace.getConfiguration('devpulse');
      tracker.updateSettings(
        updated.get<number>('idleTimeoutMinutes', 5) * 60000,
        readExcludePatterns(),
        updated.get<number>('goalMinutesPerDay', 120)
      );
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('devpulse.togglePause', async () => {
      const paused = tracker?.togglePause() ?? false;
      await vscode.window.showInformationMessage(
        paused ? 'DevPulse: tracking di-pause.' : 'DevPulse: tracking dilanjutkan.'
      );
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('devpulse.showInfo', async () => {
      const today = toDateKey(new Date());
      const day = dayCache?.peekDay(today);
      const minutes = day ? totalMinutes(day) : 0;
      const state = tracker?.isPaused() ? 'pause' : 'aktif';
      await vscode.window.showInformationMessage(
        `DevPulse ${state}. Hari ini ${formatDuration(minutes)} coding.`
      );
    })
  );
}

export async function deactivate(): Promise<void> {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = undefined;
  }
  tracker?.dispose();
  tracker = undefined;
  if (dayCache) {
    await dayCache.flush().catch(() => undefined);
    dayCache = undefined;
  }
}
