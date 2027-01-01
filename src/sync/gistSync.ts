import { DayStats } from '../core/types';

export interface FetchResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export interface FetchInitLike {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

export type FetchLike = (url: string, init?: FetchInitLike) => Promise<FetchResponseLike>;

export interface GistSyncDeps {
  fetchFn: FetchLike;
  accessToken: string;
  gistId?: string;
  onGistId?: (gistId: string) => void;
}

export interface SyncPayload {
  version: number;
  updatedAt: string;
  deviceId: string;
  days: Record<string, DayStats>;
}

export const GIST_DESCRIPTION = 'DevPulse sync data';
const GIST_FILENAME = 'stats.json';
const API_BASE = 'https://api.github.com';

/**
 * Sinkronisasi agregat harian ke satu private Gist khusus DevPulse.
 * Token berasal dari sesi autentikasi VS Code dan tidak pernah disimpan extension.
 */
export class GistSync {
  private gistId: string | undefined;

  constructor(private readonly deps: GistSyncDeps) {
    this.gistId = deps.gistId;
  }

  getId(): string | undefined {
    return this.gistId;
  }

  async findOrCreateGist(): Promise<string> {
    if (this.gistId) {
      const existing = await this.request(`/gists/${this.gistId}`, { method: 'GET' }).catch(() => undefined);
      if (existing) {
        return this.gistId;
      }
      this.gistId = undefined;
    }

    const listed = await this.request('/gists?per_page=100', { method: 'GET' });
    if (Array.isArray(listed)) {
      for (const gist of listed as Array<Record<string, unknown>>) {
        if (gist.description === GIST_DESCRIPTION && typeof gist.id === 'string') {
          this.setGistId(gist.id);
          return gist.id;
        }
      }
    }

    const emptyPayload: SyncPayload = {
      version: 1,
      updatedAt: new Date(0).toISOString(),
      deviceId: '',
      days: {},
    };
    const created = (await this.request('/gists', {
      method: 'POST',
      body: JSON.stringify({
        description: GIST_DESCRIPTION,
        public: false,
        files: { [GIST_FILENAME]: { content: JSON.stringify(emptyPayload) } },
      }),
    })) as Record<string, unknown>;
    if (typeof created.id !== 'string') {
      throw new Error('GitHub tidak mengembalikan id gist.');
    }
    this.setGistId(created.id);
    return created.id;
  }

  async pull(): Promise<SyncPayload> {
    const gistId = await this.findOrCreateGist();
    const gist = (await this.request(`/gists/${gistId}`, { method: 'GET' })) as {
      files?: Record<string, { content?: string }>;
    };
    const content = gist.files?.[GIST_FILENAME]?.content;
    if (!content) {
      return { version: 1, updatedAt: new Date(0).toISOString(), deviceId: '', days: {} };
    }
    const parsed = JSON.parse(content) as SyncPayload;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.days !== 'object' || parsed.days === null) {
      throw new Error('Format stats.json pada gist DevPulse tidak valid.');
    }
    return { version: 1, updatedAt: parsed.updatedAt ?? '', deviceId: parsed.deviceId ?? '', days: parsed.days };
  }

  async push(payload: SyncPayload): Promise<void> {
    const gistId = await this.findOrCreateGist();
    await this.request(`/gists/${gistId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        files: { [GIST_FILENAME]: { content: JSON.stringify(payload) } },
      }),
    });
  }

  private setGistId(gistId: string): void {
    this.gistId = gistId;
    this.deps.onGistId?.(gistId);
  }

  private async request(path: string, init: FetchInitLike): Promise<unknown> {
    const response = await this.deps.fetchFn(`${API_BASE}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${this.deps.accessToken}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'DevPulse',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body,
    });
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const message =
        payload && typeof payload === 'object' && 'message' in payload
          ? String((payload as { message?: unknown }).message)
          : `HTTP ${response.status}`;
      throw new Error(`GitHub API ${response.status}: ${message}`);
    }
    return payload;
  }
}

export function buildSyncPayload(days: Map<string, DayStats>, deviceId: string): SyncPayload {
  const record: Record<string, DayStats> = {};
  for (const [date, day] of days) {
    record[date] = day;
  }
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    deviceId,
    days: record,
  };
}
