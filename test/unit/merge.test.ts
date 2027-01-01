import * as assert from 'assert';
import { createEmptyDay } from '../../src/core/aggregator';
import { mergeDay, mergeDayMaps, sanitizeDayForSync } from '../../src/core/merge';
import { scoreDay, totalMinutes } from '../../src/core/scoring';
import { DayStats } from '../../src/core/types';

function dayWith(deviceId: string, minutes: number): DayStats {
  const day = createEmptyDay('2027-01-05');
  day.projects['devpulse'] = {
    minutesByDevice: { [deviceId]: minutes },
    editsByDevice: { [deviceId]: 2 },
    files: [`src/${deviceId}.ts`],
    commits: 0,
  };
  return day;
}

describe('merge', () => {
  it('sums minutes per device without double counting a single device', () => {
    const merged = mergeDay(dayWith('laptop', 60), dayWith('pc', 30));
    assert.strictEqual(totalMinutes(merged), 90);
    assert.deepStrictEqual(merged.projects['devpulse'].files, ['src/laptop.ts', 'src/pc.ts']);
  });

  it('unions commits by SHA and recomputes project counts', () => {
    const commit = {
      sha: 'sharedsha',
      message: 'shared',
      author: 'Yuda',
      timestamp: '2027-01-05T10:00:00.000Z',
      project: 'devpulse',
      filesChanged: 1,
      insertions: 1,
      deletions: 0,
    };
    const a = dayWith('laptop', 10);
    a.commits = [commit];
    a.projects['devpulse'].commits = 1;
    const b = dayWith('pc', 10);
    b.commits = [
      commit,
      { ...commit, sha: 'pccommit', message: 'pc only' },
    ];
    b.projects['devpulse'].commits = 2;

    const merged = mergeDay(a, b);
    assert.strictEqual(merged.commits.length, 2);
    assert.strictEqual(merged.projects['devpulse'].commits, 2);
  });

  it('merges maps across sides and copies one-sided days', () => {
    const local = new Map([['2027-01-05', dayWith('laptop', 10)]]);
    const remote = {
      '2027-01-05': dayWith('pc', 20),
      '2027-01-06': dayWith('pc', 5),
    };
    remote['2027-01-06'].date = '2027-01-06';
    const merged = mergeDayMaps(local, remote);
    assert.strictEqual(totalMinutes(merged.get('2027-01-05')!), 30);
    assert.strictEqual(totalMinutes(merged.get('2027-01-06')!), 5);
  });

  it('strips commit messages for sync unless explicitly included', () => {
    const day = dayWith('laptop', 10);
    day.commits = [
      {
        sha: 'abc1234',
        message: 'secret message',
        author: 'Yuda',
        timestamp: '2027-01-05T10:00:00.000Z',
        project: 'devpulse',
        filesChanged: 1,
        insertions: 1,
        deletions: 0,
      },
    ];
    const stripped = sanitizeDayForSync(day, false);
    assert.strictEqual(stripped.commits[0].message, '');
    assert.strictEqual(day.commits[0].message, 'secret message');
    assert.strictEqual(sanitizeDayForSync(day, true).commits[0].message, 'secret message');
    assert.strictEqual(scoreDay(stripped), scoreDay(day));
  });
});
