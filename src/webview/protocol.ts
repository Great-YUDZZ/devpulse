import { CommitRecord } from '../core/types';

/** Kontrak pesan dan data antara extension host dan webview sidebar. */

export interface HeatmapCell {
  date: string;
  score: number;
  level: number;
  minutes: number;
  commits: number;
  edits: number;
  future: boolean;
}

export interface ProjectBreakdown {
  name: string;
  minutes: number;
  edits: number;
  files: number;
  commits: number;
}

export interface NamedMinutes {
  name: string;
  minutes: number;
}

export interface DayDetail {
  date: string;
  score: number;
  minutes: number;
  edits: number;
  projects: ProjectBreakdown[];
  languages: NamedMinutes[];
  hours: number[];
  commits: CommitRecord[];
}

export interface DashboardData {
  todayKey: string;
  header: { minutes: number; commits: number; edits: number; score: number };
  streak: { current: number; longest: number };
  weeks: HeatmapCell[][];
  monthLabels: { columnIndex: number; label: string }[];
  today: { minutes: number; commits: number; edits: number; goalMinutes: number };
  topProjects: NamedMinutes[];
  recentCommits: CommitRecord[];
  paused: boolean;
  syncMode: 'local' | 'github';
  syncLabel: string;
}

export type ExtensionToWebview =
  | { type: 'dashboard'; data: DashboardData }
  | { type: 'dayDetail'; detail: DayDetail };

export type WebviewToExtension =
  | { type: 'ready' }
  | { type: 'selectDay'; date: string }
  | { type: 'togglePause' }
  | { type: 'refresh' }
  | { type: 'syncNow' };
