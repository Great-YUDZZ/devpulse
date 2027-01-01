import * as assert from 'assert';
import { createEmptyDay } from '../../src/core/aggregator';
import { computeStreaks, computeThresholds, levelForScore, scoreDay, totalEdits, totalMinutes, uniqueFiles } from '../../src/core/scoring';
import { CommitRecord, DayStats } from '../../src/core/types';

function sampleDay(): DayStats {
  const day = createEmptyDay('2027-01-05');
  day.projects['devpulse'] = {
    minutesByDevice: { laptop: 90, pc: 30 },
    editsByDevice: { laptop: 12 },
    files: ['src/a.ts', 'src/b.ts'],
    commits: 2,
  };
  day.projects['notes'] = {
    minutesByDevice: { laptop: 10 },
    editsByDevice: {},
    files: ['src/b.ts', 'README.md'],
    commits: 0,
  };
  day.commits = [
    { sha: 'aaa', message: 'one', author: 'Yuda', timestamp: '2027-01-05T10:00:00', project: 'devpulse', filesChanged: 1, insertions: 5, deletions: 1 },
    { sha: 'bbb', message: 'two', author: 'Yuda', timestamp: '2027-01-05T11:00:00', project: 'devpulse', filesChanged: 2, insertions: 9, deletions: 2 },
  ] satisfies CommitRecord[];
  return day;
}

describe('scoring', () => {
  it('sums minutes and edits across devices and projects', () => {
    const day = sampleDay();
    assert.strictEqual(totalMinutes(day), 130);
    assert.strictEqual(totalEdits(day), 12);
    assert.deepStrictEqual(uniqueFiles(day).sort(), ['README.md', 'src/a.ts', 'src/b.ts']);
  });

  it('computes the combined score', () => {
    // 2 commit x 10 = 20, 130 menit / 10 = 13, 3 file unik x 2 = 6. Total 39.
    assert.strictEqual(scoreDay(sampleDay()), 39);
  });

  it('returns level 0 for an empty day', () => {
    const thresholds = computeThresholds([0, 10, 20, 30, 40]);
    assert.strictEqual(levelForScore(0, thresholds), 0);
    assert.strictEqual(levelForScore(40, thresholds), 4);
  });

  it('keeps levels monotonic for increasing scores', () => {
    const thresholds = computeThresholds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    let previous = 0;
    for (let score = 1; score <= 10; score++) {
      const level = levelForScore(score, thresholds);
      assert.ok(level >= previous, `score ${score} level ${level} dropped below ${previous}`);
      previous = level;
    }
  });

  it('computes current and longest streaks', () => {
    const active = new Set(['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-05', '2027-01-06']);
    const streaks = computeStreaks(active, '2027-01-06');
    assert.strictEqual(streaks.current, 2);
    assert.strictEqual(streaks.longest, 3);
  });

  it('does not break the current streak before today ends', () => {
    const active = new Set(['2027-01-04', '2027-01-05']);
    const streaks = computeStreaks(active, '2027-01-06');
    assert.strictEqual(streaks.current, 2);
  });
});
