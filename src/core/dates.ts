const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Format tanggal lokal menjadi YYYY-MM-DD. Sengaja lokal, bukan UTC, agar cocok dengan kebiasaan harian pengguna. */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    return false;
  }
  const parsed = parseDateKey(key);
  return toDateKey(parsed) === key;
}

/** Parse YYYY-MM-DD sebagai tengah malam waktu lokal. */
export function parseDateKey(key: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) {
    throw new Error(`Invalid date key: ${key}`);
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function addDays(key: string, amount: number): string {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + amount);
  return toDateKey(date);
}

/** Selisih hari antara dua date key (b dikurangi a). */
export function diffDays(a: string, b: string): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  const roundToAllowed = Math.round((parseDateKey(b).getTime() - parseDateKey(a).getTime()) / msPerDay);
  return roundToAllowed;
}

/**
 * Susun kolom-kolom minggu untuk heatmap.
 * Setiap kolom berisi 7 hari mulai Minggu sampai Sabtu, seperti GitHub.
 * Panjang default 365 hari dihitung mundur dari tanggal akhir.
 */
export function buildWeekColumns(endKey: string, dayCount = 365): string[][] {
  let startKey = addDays(endKey, -(dayCount - 1));
  // Mundurkan ke hari Minggu agar kolom pertama penuh. getDay(): 0 = Minggu.
  startKey = addDays(startKey, -parseDateKey(startKey).getDay());
  // Majukan akhir ke hari Sabtu agar kolom terakhir penuh.
  const endAligned = addDays(endKey, 6 - parseDateKey(endKey).getDay());

  const columns: string[][] = [];
  let cursor = startKey;
  while (cursor <= endAligned) {
    const week: string[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(cursor);
      cursor = addDays(cursor, 1);
    }
    columns.push(week);
  }
  return columns;
}

export interface MonthLabel {
  columnIndex: number;
  label: string;
}

/** Label bulan untuk kolom minggu tempat bulan tersebut pertama kali muncul. */
export function monthLabels(columns: string[][]): MonthLabel[] {
  const labels: MonthLabel[] = [];
  let previousDayMonth = -1;
  columns.forEach((week, columnIndex) => {
    let labelForColumn: string | undefined;
    for (const dayKey of week) {
      const month = parseDateKey(dayKey).getMonth();
      if (month !== previousDayMonth) {
        labelForColumn = MONTH_NAMES[month];
        previousDayMonth = month;
        break;
      }
      previousDayMonth = month;
    }
    if (labelForColumn) {
      labels.push({ columnIndex, label: labelForColumn });
    }
  });
  return labels;
}

export function monthKeyOf(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function nextMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  const next = month === 12 ? `${year + 1}-01` : `${year}-${pad(month + 1)}`;
  return next;
}

export function monthName(monthIndex: number): string {
  return MONTH_NAMES[monthIndex] ?? '';
}
