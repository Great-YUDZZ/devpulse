import { DayStats } from './types';
import { addDays } from './dates';

function sumDeviceAmounts(amounts: Record<string, number> | undefined): number {
  if (!amounts) {
    return 0;
  }
  return Object.values(amounts).reduce((total, value) => total + value, 0);
}

export function totalMinutes(day: DayStats): number {
  let total = 0;
  for (const project of Object.values(day.projects)) {
    total += sumDeviceAmounts(project.minutesByDevice);
  }
  return round2(total);
}

export function totalEdits(day: DayStats): number {
  let total = 0;
  for (const project of Object.values(day.projects)) {
    total += sumDeviceAmounts(project.editsByDevice);
  }
  return Math.round(total);
}

export function uniqueFiles(day: DayStats): string[] {
  const files = new Set<string>();
  for (const project of Object.values(day.projects)) {
    for (const file of project.files) {
      files.add(file);
    }
  }
  return [...files];
}

export function commitCount(day: DayStats): number {
  return day.commits.length;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Skor gabungan satu hari:
 * commit x 10, plus menit aktif dibagi 10, plus file unik x 2.
 * Rumus sengaja sederhana dan bisa dijelaskan di tooltip sidebar.
 */
export function scoreDay(day: DayStats): number {
  return commitCount(day) * 10 + Math.floor(totalMinutes(day) / 10) + uniqueFiles(day).length * 2;
}

export interface LevelThresholds {
  level1Max: number;
  level2Max: number;
  level3Max: number;
}

/**
 * Tentukan batas level warna dari distribusi skor hari aktif.
 * Jika variasi skor terlalu kecil (kuartil sama), gunakan rasio terhadap skor maksimum
 * supaya heatmap tetap punya variasi warna di awal pemakaian.
 */
export function computeThresholds(scores: number[]): LevelThresholds {
  const active = scores.filter((score) => score > 0).sort((a, b) => a - b);
  if (active.length === 0) {
    return { level1Max: 0, level2Max: 0, level3Max: 0 };
  }
  const quantile = (p: number): number => active[Math.floor(p * (active.length - 1))];
  const max = active[active.length - 1];
  let level1Max = quantile(0.25);
  let level2Max = quantile(0.5);
  let level3Max = quantile(0.75);
  if (level3Max === level1Max) {
    level1Max = Math.max(1, Math.ceil(max * 0.25));
    level2Max = Math.max(level1Max, Math.ceil(max * 0.5));
    level3Max = Math.max(level2Max, Math.ceil(max * 0.75));
  }
  return { level1Max, level2Max, level3Max };
}

export function levelForScore(score: number, thresholds: LevelThresholds): number {
  if (score <= 0) {
    return 0;
  }
  if (thresholds.level1Max === 0) {
    return 4;
  }
  if (score <= thresholds.level1Max) {
    return 1;
  }
  if (score <= thresholds.level2Max) {
    return 2;
  }
  if (score <= thresholds.level3Max) {
    return 3;
  }
  return 4;
}

export interface Streaks {
  current: number;
  longest: number;
}

/**
 * Streak dihitung dari tanggal aktif (skor lebih dari 0).
 * Streak berjalan tidak langsung putus saat hari ini belum ada aktivitas,
 * karena satu hari belum selesai. Jadi acuan streak berjalan adalah hari ini,
 * atau kemarin jika hari ini masih kosong.
 */
export function computeStreaks(activeDates: ReadonlySet<string>, todayKey: string): Streaks {
  const sorted = [...activeDates].sort();
  let longest = 0;
  let run = 0;
  let previous: string | undefined;
  for (const key of sorted) {
    run = previous !== undefined && addDays(previous, 1) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = key;
  }

  let current = 0;
  let cursor: string | undefined;
  if (activeDates.has(todayKey)) {
    cursor = todayKey;
  } else {
    const yesterday = addDays(todayKey, -1);
    if (activeDates.has(yesterday)) {
      cursor = yesterday;
    }
  }
  while (cursor !== undefined && activeDates.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  return { current, longest };
}
