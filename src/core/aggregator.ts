import { ActivityIncrement, CommitRecord, DayStats, ProjectDayStats } from './types';
import { round2 } from './scoring';

export function createEmptyDay(date: string): DayStats {
  return {
    date,
    updatedAt: new Date(0).toISOString(),
    projects: {},
    languageMinutesByDevice: {},
    hourMinutesByDevice: {},
    commits: [],
  };
}

function ensureProject(day: DayStats, name: string): ProjectDayStats {
  const existing = day.projects[name];
  if (existing) {
    return existing;
  }
  const created: ProjectDayStats = { minutesByDevice: {}, editsByDevice: {}, files: [], commits: 0 };
  day.projects[name] = created;
  return created;
}

function addAmount(record: Record<string, number>, key: string, amount: number): void {
  record[key] = round2((record[key] ?? 0) + amount);
}

function addDeviceMinutes(record: Record<string, Record<string, number>>, key: string, deviceId: string, minutes: number): void {
  const existing = record[key] ?? {};
  existing[deviceId] = round2((existing[deviceId] ?? 0) + minutes);
  record[key] = existing;
}

function touch(day: DayStats, timestamp: string): void {
  if (timestamp > day.updatedAt) {
    day.updatedAt = timestamp;
  }
}

/** Terapkan potongan aktivitas dari tracker ke record harian. Mengubah day secara langsung demi efisiensi di extension host. */
export function applyIncrement(day: DayStats, increment: ActivityIncrement): void {
  const project = ensureProject(day, increment.project);

  if (increment.minutes > 0) {
    addAmount(project.minutesByDevice, increment.deviceId, increment.minutes);
    if (increment.language) {
      addDeviceMinutes(day.languageMinutesByDevice, increment.language, increment.deviceId, increment.minutes);
    }
    addDeviceMinutes(day.hourMinutesByDevice, String(increment.hour), increment.deviceId, increment.minutes);
  }

  if (increment.edits && increment.edits > 0) {
    addAmount(project.editsByDevice, increment.deviceId, increment.edits);
  }

  if (increment.file && !project.files.includes(increment.file)) {
    project.files.push(increment.file);
    project.files.sort();
  }

  touch(day, increment.timestamp);
}

/** Tambahkan commit bila SHA belum ada. Mengembalikan false untuk commit duplikat. */
export function applyCommit(day: DayStats, commit: CommitRecord): boolean {
  if (day.commits.some((existing) => existing.sha === commit.sha)) {
    return false;
  }
  day.commits.push(commit);
  day.commits.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const project = ensureProject(day, commit.project);
  project.commits += 1;
  touch(day, commit.timestamp);
  return true;
}

/** Hitung ulang jumlah commit per project dari daftar commit. Dipakai setelah merge agar konsisten. */
export function recomputeProjectCommitCounts(day: DayStats): void {
  for (const project of Object.values(day.projects)) {
    project.commits = 0;
  }
  for (const commit of day.commits) {
    const project = ensureProject(day, commit.project);
    project.commits += 1;
  }
}
