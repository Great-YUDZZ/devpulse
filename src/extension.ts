import { randomUUID } from 'crypto';
import * as vscode from 'vscode';
import { createEmptyDay } from './core/aggregator';
import { addDays, toDateKey } from './core/dates';
import { findRepoRoot, getHeadSha, harvestCommits } from './git/gitLog';
import { GitWatcher } from './git/watcher';
import { totalMinutes } from './core/scoring';
import { DayCache } from './storage/dayCache';
import { LocalStore } from './storage/localStore';
import { ActivityTracker, formatDuration } from './tracking/tracker';
import { buildDashboard, buildDayDetail } from './webview/dashboard';
import { SidebarProvider } from './webview/sidebarProvider';

let tracker: ActivityTracker | undefined;
let dayCache: DayCache | undefined;
let store: LocalStore | undefined;
let sidebarProvider: SidebarProvider | undefined;
let flushTimer: NodeJS.Timeout | undefined;
const gitWatchers = new Map<string, GitWatcher>();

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
    void dayCache
      ?.flush()
      .then(() => sidebarProvider?.refresh())
      .catch((error: unknown) => {
        console.error('DevPulse: gagal menulis data lokal', error);
      });
  }, 5000);
}

/** Panen commit 366 hari terakhir dari satu repository root ke cache lokal. */
async function harvestRoot(repoRoot: string): Promise<void> {
  if (!dayCache) {
    return;
  }
  const since = new Date(Date.now() - 366 * 24 * 60 * 60 * 1000).toISOString();
  const commits = await harvestCommits(repoRoot, since);
  let addedAny = false;
  for (const commit of commits) {
    if (await dayCache.applyCommit(commit)) {
      addedAny = true;
    }
  }
  if (addedAny) {
    scheduleFlush();
  }
}

/** Daftarkan watcher untuk root repository dari semua workspace folder aktif, tanpa duplikat. */
async function registerWorkspaceRoots(): Promise<void> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  for (const folder of folders) {
    let root: string;
    try {
      root = await findRepoRoot(folder.uri.fsPath);
    } catch {
      continue;
    }
    if (gitWatchers.has(root)) {
      continue;
    }
    const watcher = new GitWatcher({
      repoRoot: root,
      getHeadSha: () => getHeadSha(root),
      onChange: () => harvestRoot(root),
    });
    gitWatchers.set(root, watcher);
    await watcher.start();
    void harvestRoot(root).catch((error: unknown) => {
      console.error(`DevPulse: gagal initial harvest untuk ${root}`, error);
    });
  }
}

export function activate(context: vscode.ExtensionContext): void {
  store = new LocalStore(context.globalStorageUri.fsPath);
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

  sidebarProvider = new SidebarProvider(context.extensionUri, {
    loadDashboard: async () => {
      const today = toDateKey(new Date());
      await dayCache?.flush();
      const days = store ? await store.loadRange(addDays(today, -370), today) : new Map();
      const currentConfig = vscode.workspace.getConfiguration('devpulse');
      const syncMode = currentConfig.get<'local' | 'github'>('sync.mode', 'local');
      return buildDashboard(days, today, {
        paused: tracker?.isPaused() ?? false,
        syncMode,
        syncLabel: syncMode === 'github' ? 'GitHub sync' : 'Local only',
        goalMinutes: currentConfig.get<number>('goalMinutesPerDay', 120),
      });
    },
    loadDayDetail: async (date: string) => {
      await dayCache?.flush();
      const days = new Map();
      const day = store ? await store.getDay(date) : undefined;
      if (day) {
        days.set(date, day);
      }
      return buildDayDetail(days, date);
    },
    togglePause: async () => {
      tracker?.togglePause();
    },
    syncNow: async () => {
      const mode = vscode.workspace.getConfiguration('devpulse').get<string>('sync.mode', 'local');
      await vscode.window.showInformationMessage(
        mode === 'github'
          ? 'DevPulse: sync GitHub akan diaktifkan pada tahap berikutnya.'
          : 'DevPulse berjalan dalam mode lokal. Ubah devpulse.sync.mode ke github untuk sync.'
      );
    },
  });
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('devpulse.sidebar', sidebarProvider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('devpulse.refresh', async () => {
      await registerWorkspaceRoots().catch(() => undefined);
      for (const root of gitWatchers.keys()) {
        await harvestRoot(root).catch(() => undefined);
      }
      await sidebarProvider?.refresh();
    })
  );

  void registerWorkspaceRoots().catch((error: unknown) => {
    console.error('DevPulse: gagal mendaftarkan git watcher', error);
  });
  context.subscriptions.push(
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      void registerWorkspaceRoots().catch(() => undefined);
    })
  );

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
      void sidebarProvider?.refresh();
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
  for (const watcher of gitWatchers.values()) {
    watcher.dispose();
  }
  gitWatchers.clear();
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = undefined;
  }
  tracker?.dispose();
  tracker = undefined;
  sidebarProvider = undefined;
  store = undefined;
  if (dayCache) {
    await dayCache.flush().catch(() => undefined);
    dayCache = undefined;
  }
}
