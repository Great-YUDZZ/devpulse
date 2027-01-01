import * as fs from 'fs';
import * as path from 'path';

export interface GitWatcherDeps {
  repoRoot: string;
  getHeadSha: () => Promise<string | undefined>;
  onChange: () => void | Promise<void>;
  pollMs?: number;
}

/**
 * Memantau perubahan commit satu repository lewat dua jalur:
 * fs.watch pada .git/logs/HEAD dan polling SHA HEAD sebagai fallback
 * (berguna di remote development dan filesystem yang tidak mendukung watch).
 */
export class GitWatcher {
  private timer: NodeJS.Timeout | undefined;
  private debounceTimer: NodeJS.Timeout | undefined;
  private readonly watchers: fs.FSWatcher[] = [];
  private lastSha: string | undefined;
  private disposed = false;

  constructor(private readonly deps: GitWatcherDeps) {}

  async start(): Promise<void> {
    this.lastSha = await this.deps.getHeadSha().catch(() => undefined);
    const pollMs = this.deps.pollMs ?? 60000;
    this.timer = setInterval(() => {
      void this.poll();
    }, pollMs);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
    this.watchGitFiles();
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer) {
      clearInterval(this.timer);
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    for (const watcher of this.watchers) {
      watcher.close();
    }
    this.watchers.length = 0;
  }

  private watchGitFiles(): void {
    const candidates = [
      path.join(this.deps.repoRoot, '.git', 'logs', 'HEAD'),
      path.join(this.deps.repoRoot, '.git', 'HEAD'),
    ];
    for (const candidate of candidates) {
      try {
        if (!fs.existsSync(candidate)) {
          continue;
        }
        const watcher = fs.watch(candidate, () => this.scheduleTrigger());
        watcher.on('error', () => undefined);
        this.watchers.push(watcher);
      } catch {
        // Polling tetap berjalan sebagai fallback.
      }
    }
  }

  private async poll(): Promise<void> {
    if (this.disposed) {
      return;
    }
    const sha = await this.deps.getHeadSha().catch(() => undefined);
    if (sha && sha !== this.lastSha) {
      this.lastSha = sha;
      this.scheduleTrigger();
    }
  }

  private scheduleTrigger(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = undefined;
      if (this.disposed) {
        return;
      }
      void Promise.resolve(this.deps.onChange()).catch((error: unknown) => {
        console.error('DevPulse: gagal memanen commit setelah perubahan git', error);
      });
    }, 500);
  }
}
