import { addDays, buildWeekColumns, monthLabels } from '../core/dates';
import { commitCount, computeStreaks, computeThresholds, levelForScore, scoreDay, totalEdits, totalMinutes } from '../core/scoring';
import { CommitRecord, DayStats } from '../core/types';
import { DashboardData, DayDetail, HeatmapCell } from './protocol';

export interface DashboardOptions {
  paused: boolean;
  syncMode: 'local' | 'github';
  syncLabel: string;
  goalMinutes: number;
}

function sumDeviceAmounts(amounts: Record<string, number>): number {
  return Object.values(amounts).reduce((total, value) => total + value, 0);
}

function emptyDay(date: string): DayStats {
  return {
    date,
    updatedAt: new Date(0).toISOString(),
    projects: {},
    languageMinutesByDevice: {},
    hourMinutesByDevice: {},
    commits: [],
  };
}

/** Bangun seluruh data dashboard sidebar dari map hari yang sudah dimuat extension host. */
export function buildDashboard(days: Map<string, DayStats>, todayKey: string, options: DashboardOptions): DashboardData {
  const weekKeys = buildWeekColumns(todayKey, 365);
  const scores: number[] = [];
  const scoreByDate = new Map<string, number>();

  for (const week of weekKeys) {
    for (const date of week) {
      const day = days.get(date);
      const score = day ? scoreDay(day) : 0;
      scoreByDate.set(date, score);
      scores.push(score);
    }
  }
  const thresholds = computeThresholds(scores);

  const weeks: HeatmapCell[][] = weekKeys.map((week) =>
    week.map((date) => {
      const day = days.get(date) ?? emptyDay(date);
      const score = scoreByDate.get(date) ?? 0;
      return {
        date,
        score,
        level: levelForScore(score, thresholds),
        minutes: totalMinutes(day),
        commits: commitCount(day),
        edits: totalEdits(day),
        future: date > todayKey,
      };
    })
  );

  const startKey = addDays(todayKey, -364);
  let headerMinutes = 0;
  let headerCommits = 0;
  let headerEdits = 0;
  let headerScore = 0;
  const activeDates = new Set<string>();
  const allCommits: CommitRecord[] = [];

  for (const [date, day] of days) {
    if (date < startKey || date > todayKey) {
      continue;
    }
    headerMinutes += totalMinutes(day);
    headerCommits += commitCount(day);
    headerEdits += totalEdits(day);
    const score = scoreDay(day);
    headerScore += score;
    if (score > 0) {
      activeDates.add(date);
    }
    allCommits.push(...day.commits);
  }
  allCommits.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const today = days.get(todayKey) ?? emptyDay(todayKey);
  const topProjectsMap = new Map<string, number>();
  for (let offset = 0; offset < 7; offset++) {
    const day = days.get(addDays(todayKey, -offset));
    if (!day) {
      continue;
    }
    for (const [name, project] of Object.entries(day.projects)) {
      topProjectsMap.set(name, (topProjectsMap.get(name) ?? 0) + sumDeviceAmounts(project.minutesByDevice));
    }
  }
  const topProjects = [...topProjectsMap.entries()]
    .map(([name, minutes]) => ({ name, minutes }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 5);

  return {
    todayKey,
    header: { minutes: headerMinutes, commits: headerCommits, edits: headerEdits, score: headerScore },
    streak: computeStreaks(activeDates, todayKey),
    weeks,
    monthLabels: monthLabels(weekKeys),
    today: {
      minutes: totalMinutes(today),
      commits: commitCount(today),
      edits: totalEdits(today),
      goalMinutes: options.goalMinutes,
    },
    topProjects,
    recentCommits: allCommits.slice(0, 10),
    paused: options.paused,
    syncMode: options.syncMode,
    syncLabel: options.syncLabel,
  };
}

/** Detail satu hari untuk panel bawah heatmap. Hari tanpa data menghasilkan detail kosong yang valid. */
export function buildDayDetail(days: Map<string, DayStats>, date: string): DayDetail {
  const day = days.get(date) ?? emptyDay(date);

  const projects = Object.entries(day.projects)
    .map(([name, project]) => ({
      name,
      minutes: sumDeviceAmounts(project.minutesByDevice),
      edits: sumDeviceAmounts(project.editsByDevice),
      files: project.files.length,
      commits: project.commits,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const languages = Object.entries(day.languageMinutesByDevice)
    .map(([name, byDevice]) => ({ name, minutes: sumDeviceAmounts(byDevice) }))
    .sort((a, b) => b.minutes - a.minutes);

  const hours = Array.from({ length: 24 }, (_, hour) => sumDeviceAmounts(day.hourMinutesByDevice[String(hour)] ?? {}));

  return {
    date,
    score: scoreDay(day),
    minutes: totalMinutes(day),
    edits: totalEdits(day),
    projects,
    languages,
    hours,
    commits: [...day.commits].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
  };
}
