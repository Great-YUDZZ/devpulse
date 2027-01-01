/**
 * Model data inti DevPulse.
 * Semua angka waktu dan edit disimpan per deviceId agar merge antar-device
 * saat sync GitHub tidak menggandakan hitungan.
 */

/** Menit atau jumlah edit yang diatribusikan ke tiap device. */
export type DeviceAmounts = Record<string, number>;

export interface ProjectDayStats {
  minutesByDevice: DeviceAmounts;
  editsByDevice: DeviceAmounts;
  /** Path relatif terhadap root project (tidak pernah path absolut). */
  files: string[];
  commits: number;
}

export interface CommitRecord {
  sha: string;
  message: string;
  author: string;
  /** ISO timestamp dalam zona waktu lokal saat commit dibuat. */
  timestamp: string;
  project: string;
  branch?: string;
  filesChanged: number;
  insertions: number;
  deletions: number;
}

export interface DayStats {
  /** Format YYYY-MM-DD dalam zona waktu lokal. */
  date: string;
  /** ISO timestamp perubahan terakhir pada record hari ini. */
  updatedAt: string;
  projects: Record<string, ProjectDayStats>;
  languageMinutesByDevice: Record<string, DeviceAmounts>;
  hourMinutesByDevice: Record<string, DeviceAmounts>;
  commits: CommitRecord[];
}

/** Potongan aktivitas dari tracker, biasanya per heartbeat 30 detik. */
export interface ActivityIncrement {
  date: string;
  timestamp: string;
  project: string;
  language: string;
  hour: number;
  minutes: number;
  edits?: number;
  file?: string;
  deviceId: string;
}
