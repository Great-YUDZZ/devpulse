import { createEmptyDay } from '../core/aggregator';
import { applyCommit, applyIncrement } from '../core/aggregator';
import { toDateKey } from '../core/dates';
import { ActivityIncrement, CommitRecord, DayStats } from '../core/types';
import { LocalStore } from './localStore';

/**
 * Cache harian di memori dengan penulisan tertunda (debounce flush).
 * Aktivitas editor datang sangat sering, jadi file hanya ditulis berkala
 * atau saat ada commit baru, bukan pada setiap ketikan.
 */
export class DayCache {
  private readonly cache = new Map<string, DayStats>();
  private readonly dirty = new Set<string>();

  constructor(private readonly store: LocalStore) {}

  async getDay(date: string): Promise<DayStats> {
    const cached = this.cache.get(date);
    if (cached) {
      return cached;
    }
    const loaded = (await this.store.getDay(date)) ?? createEmptyDay(date);
    this.cache.set(date, loaded);
    return loaded;
  }

  /** Versi sinkron untuk status bar; mengembalikan hari kosong bila belum dimuat. */
  peekDay(date: string): DayStats {
    return this.cache.get(date) ?? createEmptyDay(date);
  }

  async applyIncrement(increment: ActivityIncrement): Promise<void> {
    const day = await this.getDay(increment.date);
    applyIncrement(day, increment);
    this.dirty.add(increment.date);
  }

  async applyCommit(commit: CommitRecord): Promise<boolean> {
    const date = toDateKey(new Date(commit.timestamp));
    const day = await this.getDay(date);
    const added = applyCommit(day, commit);
    if (added) {
      this.dirty.add(date);
    }
    return added;
  }

  async flush(): Promise<void> {
    for (const date of this.dirty) {
      const day = this.cache.get(date);
      if (day) {
        await this.store.saveDay(day);
      }
    }
    this.dirty.clear();
  }

  hasPendingChanges(): boolean {
    return this.dirty.size > 0;
  }

  /** Buang cache memori setelah data ditulis ulang dari luar, misalnya hasil merge sync. */
  clearCache(): void {
    this.cache.clear();
    this.dirty.clear();
  }
}
