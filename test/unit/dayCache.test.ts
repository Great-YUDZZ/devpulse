import * as assert from 'assert';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { totalMinutes } from '../../src/core/scoring';
import { DayCache } from '../../src/storage/dayCache';
import { LocalStore } from '../../src/storage/localStore';

describe('DayCache', () => {
  let rootDir: string;

  beforeEach(async () => {
    rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'devpulse-cache-'));
  });

  afterEach(async () => {
    await fs.rm(rootDir, { recursive: true, force: true });
  });

  it('flushes increments to disk and reloads them', async () => {
    const store = new LocalStore(rootDir);
    const cache = new DayCache(store);
    await cache.applyIncrement({
      date: '2027-01-05',
      timestamp: '2027-01-05T09:00:30',
      project: 'devpulse',
      language: 'typescript',
      hour: 9,
      minutes: 0.5,
      edits: 2,
      file: 'src/a.ts',
      deviceId: 'laptop',
    });
    assert.strictEqual(cache.hasPendingChanges(), true);
    await cache.flush();
    assert.strictEqual(cache.hasPendingChanges(), false);

    const reloaded = new DayCache(store);
    const day = await reloaded.getDay('2027-01-05');
    assert.strictEqual(totalMinutes(day), 0.5);
    assert.strictEqual(day.projects['devpulse'].editsByDevice['laptop'], 2);
  });

  it('deduplicates commits through the cache', async () => {
    const cache = new DayCache(new LocalStore(rootDir));
    const commit = {
      sha: 'deadbeef',
      message: 'feat: cache',
      author: 'Yuda',
      timestamp: '2027-01-05T10:00:00+08:00',
      project: 'devpulse',
      filesChanged: 1,
      insertions: 3,
      deletions: 1,
    };
    assert.strictEqual(await cache.applyCommit(commit), true);
    assert.strictEqual(await cache.applyCommit(commit), false);
    await cache.flush();
    const loaded = await new LocalStore(rootDir).getDay('2027-01-05');
    assert.strictEqual(loaded?.commits.length, 1);
  });
});
