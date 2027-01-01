import * as assert from 'assert';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { createEmptyDay } from '../../src/core/aggregator';
import { LocalStore } from '../../src/storage/localStore';

describe('LocalStore', () => {
  let rootDir: string;
  let store: LocalStore;

  beforeEach(async () => {
    rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'devpulse-store-'));
    store = new LocalStore(rootDir);
  });

  afterEach(async () => {
    await fs.rm(rootDir, { recursive: true, force: true });
  });

  it('round-trips a day through a month file', async () => {
    const day = createEmptyDay('2027-01-05');
    day.projects['devpulse'] = { minutesByDevice: { laptop: 25 }, editsByDevice: {}, files: ['src/a.ts'], commits: 0 };
    await store.saveDay(day);

    const loaded = await store.getDay('2027-01-05');
    assert.strictEqual(loaded?.projects['devpulse'].minutesByDevice['laptop'], 25);

    const files = await fs.readdir(path.join(rootDir, 'data'));
    assert.deepStrictEqual(files, ['2027-01.json']);
  });

  it('loads a range across month boundaries', async () => {
    await store.saveDay(createEmptyDay('2027-01-31'));
    await store.saveDay(createEmptyDay('2027-02-01'));
    await store.saveDay(createEmptyDay('2027-03-15'));

    const range = await store.loadRange('2027-01-30', '2027-02-02');
    assert.deepStrictEqual([...range.keys()].sort(), ['2027-01-31', '2027-02-01']);
  });

  it('returns an empty month for a corrupt file instead of throwing', async () => {
    await fs.mkdir(path.join(rootDir, 'data'), { recursive: true });
    await fs.writeFile(path.join(rootDir, 'data', '2027-01.json'), '{broken json', 'utf8');
    const month = await store.loadMonth('2027-01');
    assert.deepStrictEqual(month, {});
  });
});
