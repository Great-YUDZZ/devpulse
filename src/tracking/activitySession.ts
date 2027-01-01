import { ActivityIncrement } from '../core/types';
import { toDateKey } from '../core/dates';

export interface SessionContext {
  project: string;
  language: string;
  file?: string;
}

export interface ActivitySessionOptions {
  idleTimeoutMs: number;
  deviceId: string;
}

/**
 * Logika sesi aktivitas yang murni dari API VS Code.
 * Tracker VS Code hanya meneruskan event ke sini; sesi ini yang memutuskan
 * apakah suatu rentang waktu dihitung sebagai waktu coding aktif.
 */
export class ActivitySession {
  private idleTimeoutMs: number;
  private readonly deviceId: string;
  private paused = false;
  private focused = true;
  private current: SessionContext | null = null;
  private lastActivityAt: number | null = null;
  private lastTickAt: number | null = null;

  constructor(options: ActivitySessionOptions) {
    this.idleTimeoutMs = options.idleTimeoutMs;
    this.deviceId = options.deviceId;
  }

  setIdleTimeout(ms: number): void {
    this.idleTimeoutMs = ms;
  }

  setPaused(paused: boolean, now: number): void {
    this.paused = paused;
    // Reset baseline agar waktu selama pause tidak terhitung saat resume.
    this.lastTickAt = now;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setFocused(focused: boolean, now: number): void {
    this.focused = focused;
    this.lastTickAt = now;
    if (focused) {
      this.lastActivityAt = now;
    }
  }

  /** Catat aktivitas pengguna. Context boleh null untuk editor yang dikecualikan. */
  recordActivity(now: number, context?: SessionContext | null): void {
    this.lastActivityAt = now;
    if (context !== undefined) {
      this.current = context;
    }
    if (this.lastTickAt === null) {
      this.lastTickAt = now;
    }
  }

  /** Satu edit dari perubahan dokumen. Mengembalikan increment bila sesi aktif. */
  recordEdit(now: number, context: SessionContext): ActivityIncrement | null {
    if (this.paused) {
      return null;
    }
    this.recordActivity(now, context);
    return this.buildIncrement(now, now, 0, 1, context);
  }

  /**
   * Emit menit aktif sejak tick sebelumnya.
   * Terpotong di batas jam dan tengah malam agar atribusi jam dan tanggal benar.
   * Rentang saat idle, pause, atau window tidak fokus dibuang, bukan dihitung.
   */
  tick(now: number): ActivityIncrement[] {
    if (this.paused || !this.focused || !this.current || this.lastTickAt === null) {
      this.lastTickAt = now;
      return [];
    }
    if (this.lastActivityAt === null || now - this.lastActivityAt > this.idleTimeoutMs) {
      this.lastTickAt = now;
      return [];
    }

    const increments: ActivityIncrement[] = [];
    let cursor = this.lastTickAt;
    while (cursor < now) {
      const cursorDate = new Date(cursor);
      const nextHour = new Date(cursorDate);
      nextHour.setMinutes(60, 0, 0);
      const chunkEnd = Math.min(now, nextHour.getTime());
      const minutes = (chunkEnd - cursor) / 60000;
      if (minutes > 0) {
        increments.push(this.buildIncrement(cursor, chunkEnd, minutes, 0, this.current));
      }
      cursor = chunkEnd;
    }
    this.lastTickAt = now;
    return increments;
  }

  private buildIncrement(
    startMs: number,
    endMs: number,
    minutes: number,
    edits: number,
    context: SessionContext
  ): ActivityIncrement {
    const start = new Date(startMs);
    return {
      date: toDateKey(start),
      timestamp: new Date(endMs).toISOString(),
      project: context.project,
      language: context.language,
      hour: start.getHours(),
      minutes,
      edits: edits > 0 ? edits : undefined,
      file: context.file,
      deviceId: this.deviceId,
    };
  }
}
