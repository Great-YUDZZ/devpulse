import * as fs from 'fs/promises';
import * as path from 'path';
import { DayStats } from '../core/types';
import { monthKeyOf, nextMonthKey } from '../core/dates';

type MonthRecord = Record<string, DayStats>;

/**
 * Penyimpanan lokal berbasis file JSON per bulan di dalam globalStorage extension.
 * File per bulan dipilih agar baca rentang 365 hari cukup membuka belasan file kecil,
 * dan terhindar dari masalah native SQLite di platform pengguna.
 */
export class LocalStore {
  private readonly dataDir: string;

  constructor(rootDir: string) {
    this.dataDir = path.join(rootDir, 'data');
  }

  private monthPath(monthKey: string): string {
    return path.join(this.dataDir, `${monthKey}.json`);
  }

  async loadMonth(monthKey: string): Promise<MonthRecord> {
    try {
      const raw = await fs.readFile(this.monthPath(monthKey), 'utf8');
      const parsed = JSON.parse(raw) as MonthRecord;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') {
        return {};
      }
      // File korup tidak boleh membuat extension crash. Perlakukan sebagai kosong,
      // data bulan lain tetap bisa dibaca normal.
      return {};
    }
  }

  async getDay(date: string): Promise<DayStats | undefined> {
    const month = await this.loadMonth(monthKeyOf(date));
    return month[date];
  }

  /** Tulis satu file bulan secara atomik lewat file temporer lalu rename. */
  async saveMonth(monthKey: string, record: MonthRecord): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
    const target = this.monthPath(monthKey);
    const temporary = `${target}.tmp-${process.pid}`;
    await fs.writeFile(temporary, JSON.stringify(record, null, 2), 'utf8');
    await fs.rename(temporary, target);
  }

  async saveDay(day: DayStats): Promise<void> {
    const monthKey = monthKeyOf(day.date);
    const month = await this.loadMonth(monthKey);
    month[day.date] = day;
    await this.saveMonth(monthKey, month);
  }

  /** Muat semua hari dalam rentang inklusif, dikembalikan sebagai map berdasarkan tanggal. */
  async loadRange(startDate: string, endDate: string): Promise<Map<string, DayStats>> {
    const result = new Map<string, DayStats>();
    if (startDate > endDate) {
      return result;
    }
    let monthKey = monthKeyOf(startDate);
    const endMonth = monthKeyOf(endDate);
    while (monthKey <= endMonth) {
      const month = await this.loadMonth(monthKey);
      for (const [date, day] of Object.entries(month)) {
        if (date >= startDate && date <= endDate) {
          result.set(date, day);
        }
      }
      monthKey = nextMonthKey(monthKey);
    }
    return result;
  }
}
