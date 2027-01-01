import { recomputeProjectCommitCounts } from './aggregator';
import { round2 } from './scoring';
import { CommitRecord, DayStats, DeviceAmounts, ProjectDayStats } from './types';

function cloneDay(day: DayStats): DayStats {
  return JSON.parse(JSON.stringify(day)) as DayStats;
}

function mergeAmounts(a: DeviceAmounts, b: DeviceAmounts): DeviceAmounts {
  const result: DeviceAmounts = {};
  for (const [device, value] of Object.entries(a)) {
    result[device] = round2(value);
  }
  for (const [device, value] of Object.entries(b)) {
    result[device] = round2((result[device] ?? 0) + value);
  }
  return result;
}

function mergeProject(a: ProjectDayStats, b: ProjectDayStats): ProjectDayStats {
  return {
    minutesByDevice: mergeAmounts(a.minutesByDevice, b.minutesByDevice),
    editsByDevice: mergeAmounts(a.editsByDevice, b.editsByDevice),
    files: [...new Set([...a.files, ...b.files])].sort(),
    commits: a.commits + b.commits,
  };
}

function mergeDeviceMaps(
  a: Record<string, DeviceAmounts>,
  b: Record<string, DeviceAmounts>
): Record<string, DeviceAmounts> {
  const result: Record<string, DeviceAmounts> = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    result[key] = mergeAmounts(a[key] ?? {}, b[key] ?? {});
  }
  return result;
}

function preferCommit(a: CommitRecord, b: CommitRecord): CommitRecord {
  // Salinan dengan pesan terisi lebih informatif bila salah satu device menyembunyikan pesan.
  if (a.message && !b.message) {
    return a;
  }
  if (b.message && !a.message) {
    return b;
  }
  return a;
}

/**
 * Gabungkan dua record hari yang sama dari device berbeda.
 * Total menit dan edit dijumlahkan per deviceId, file digabung sebagai himpunan,
 * dan commit digabung berdasarkan SHA.
 */
export function mergeDay(a: DayStats, b: DayStats): DayStats {
  if (a.date !== b.date) {
    throw new Error(`Cannot merge different days: ${a.date} vs ${b.date}`);
  }
  const merged = cloneDay(a);
  merged.updatedAt = a.updatedAt > b.updatedAt ? a.updatedAt : b.updatedAt;

  const projectNames = new Set([...Object.keys(a.projects), ...Object.keys(b.projects)]);
  merged.projects = {};
  for (const name of projectNames) {
    const left = a.projects[name];
    const right = b.projects[name];
    merged.projects[name] = left && right ? mergeProject(left, right) : cloneDay({ ...a, projects: { [name]: left ?? right } }).projects[name];
  }

  merged.languageMinutesByDevice = mergeDeviceMaps(a.languageMinutesByDevice, b.languageMinutesByDevice);
  merged.hourMinutesByDevice = mergeDeviceMaps(a.hourMinutesByDevice, b.hourMinutesByDevice);

  const bySha = new Map<string, CommitRecord>();
  for (const commit of [...a.commits, ...b.commits]) {
    const existing = bySha.get(commit.sha);
    bySha.set(commit.sha, existing ? preferCommit(existing, commit) : commit);
  }
  merged.commits = [...bySha.values()].sort((x, y) => x.timestamp.localeCompare(y.timestamp));

  recomputeProjectCommitCounts(merged);
  return merged;
}

/** Gabungkan map hari lokal dan remote. Hari yang hanya ada di satu sisi disalin apa adanya. */
export function mergeDayMaps(local: Map<string, DayStats>, remote: Record<string, DayStats>): Map<string, DayStats> {
  const result = new Map<string, DayStats>();
  const dates = new Set([...local.keys(), ...Object.keys(remote)]);
  for (const date of dates) {
    const left = local.get(date);
    const right = remote[date];
    if (left && right) {
      result.set(date, mergeDay(left, right));
    } else if (left) {
      result.set(date, cloneDay(left));
    } else if (right) {
      result.set(date, cloneDay(right));
    }
  }
  return result;
}

/**
 * Salinan hari untuk dikirim ke GitHub.
 * Pesan commit hanya ikut bila pengguna mengaktifkannya secara eksplisit.
 */
export function sanitizeDayForSync(day: DayStats, includeCommitMessages: boolean): DayStats {
  const copy = cloneDay(day);
  if (!includeCommitMessages) {
    copy.commits = copy.commits.map((commit) => ({ ...commit, message: '' }));
  }
  return copy;
}
