import * as assert from 'assert';
import { createEmptyDay } from '../../src/core/aggregator';
import { buildSyncPayload, FetchLike, GistSync } from '../../src/sync/gistSync';

interface FakeGist {
  id: string;
  description: string;
  files: Record<string, { content: string }>;
}

function createFakeGitHub() {
  const gists = new Map<string, FakeGist>();
  let sequence = 0;

  const fetchFn: FetchLike = async (url, init) => {
    const parsed = new URL(url);
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
    const reply = (payload: unknown, status = 200) => ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => payload,
    });

    if (method === 'GET' && parsed.pathname === '/gists') {
      return reply([...gists.values()]);
    }
    if (method === 'POST' && parsed.pathname === '/gists') {
      sequence += 1;
      const files = (body?.files ?? {}) as Record<string, { content: string }>;
      const gist: FakeGist = {
        id: `gist-${sequence}`,
        description: String(body?.description ?? ''),
        files: JSON.parse(JSON.stringify(files)) as Record<string, { content: string }>,
      };
      gists.set(gist.id, gist);
      return reply(gist, 201);
    }
    const match = /^\/gists\/([^/]+)$/.exec(parsed.pathname);
    if (match) {
      const gist = gists.get(match[1]);
      if (!gist) {
        return reply({ message: 'Not Found' }, 404);
      }
      if (method === 'GET') {
        return reply(gist);
      }
      if (method === 'PATCH') {
        const files = (body?.files ?? {}) as Record<string, { content: string }>;
        for (const [name, file] of Object.entries(files)) {
          gist.files[name] = file;
        }
        return reply(gist);
      }
    }
    return reply({ message: 'Unexpected route' }, 500);
  };

  return { fetchFn, gists };
}

describe('GistSync', () => {
  it('creates a private gist once, pushes, and pulls the same payload', async () => {
    const { fetchFn, gists } = createFakeGitHub();
    const sync = new GistSync({ fetchFn, accessToken: 'token', onGistId: (id) => assert.ok(id) });

    const day = createEmptyDay('2027-01-05');
    day.projects['devpulse'] = { minutesByDevice: { laptop: 42 }, editsByDevice: {}, files: [], commits: 0 };
    const payload = buildSyncPayload(new Map([['2027-01-05', day]]), 'laptop');

    await sync.push(payload);
    assert.strictEqual(gists.size, 1);
    const gist = [...gists.values()][0];
    assert.strictEqual(gist.description, 'DevPulse sync data');

    const pulled = await sync.pull();
    assert.strictEqual(pulled.days['2027-01-05'].projects['devpulse'].minutesByDevice['laptop'], 42);
    assert.strictEqual(pulled.deviceId, 'laptop');

    // Push kedua harus memakai gist yang sama, bukan membuat gist baru.
    await sync.push(payload);
    assert.strictEqual(gists.size, 1);
  });

  it('reuses an existing gist found by listing', async () => {
    const { fetchFn, gists } = createFakeGitHub();
    const first = new GistSync({ fetchFn, accessToken: 'token' });
    const id = await first.findOrCreateGist();

    const second = new GistSync({ fetchFn, accessToken: 'token' });
    assert.strictEqual(await second.findOrCreateGist(), id);
    assert.strictEqual(gists.size, 1);
  });
});
