import * as assert from 'assert';
import { applyCommit, applyIncrement, createEmptyDay, recomputeProjectCommitCounts } from '../../src/core/aggregator';
import { totalMinutes } from '../../src/core/scoring';

describe('aggregator', () => {
  it('applies activity increments per device, language, and hour', () => {
    const day = createEmptyDay('2027-01-05');
    applyIncrement(day, {
      date: '2027-01-05',
      timestamp: '2027-01-05T09:00:30',
      project: 'devpulse',
      language: 'typescript',
      hour: 9,
      minutes: 0.5,
      edits: 1,
      file: 'src/extension.ts',
      deviceId: 'laptop',
    });
    applyIncrement(day, {
      date: '2027-01-05',
      timestamp: '2027-01-05T09:01:00',
      project: 'devpulse',
      language: 'typescript',
      hour: 9,
      minutes: 0.5,
      file: 'src/extension.ts',
      deviceId: 'laptop',
    });

    assert.strictEqual(totalMinutes(day), 1);
    assert.strictEqual(day.projects['devpulse'].minutesByDevice['laptop'], 1);
    assert.strictEqual(day.projects['devpulse'].editsByDevice['laptop'], 1);
    assert.deepStrictEqual(day.projects['devpulse'].files, ['src/extension.ts']);
    assert.strictEqual(day.languageMinutesByDevice['typescript']['laptop'], 1);
    assert.strictEqual(day.hourMinutesByDevice['9']['laptop'], 1);
    assert.strictEqual(day.updatedAt, '2027-01-05T09:01:00');
  });

  it('rejects duplicate commits by SHA', () => {
    const day = createEmptyDay('2027-01-05');
    const commit = {
      sha: 'abc123',
      message: 'feat: x',
      author: 'Yuda',
      timestamp: '2027-01-05T10:00:00',
      project: 'devpulse',
      filesChanged: 2,
      insertions: 10,
      deletions: 3,
    };
    assert.strictEqual(applyCommit(day, commit), true);
    assert.strictEqual(applyCommit(day, commit), false);
    assert.strictEqual(day.commits.length, 1);
    assert.strictEqual(day.projects['devpulse'].commits, 1);
  });

  it('recomputes project commit counts after changes', () => {
    const day = createEmptyDay('2027-01-05');
    applyCommit(day, {
      sha: 'one', message: 'a', author: 'Yuda', timestamp: '2027-01-05T10:00:00',
      project: 'devpulse', filesChanged: 1, insertions: 1, deletions: 0,
    });
    applyCommit(day, {
      sha: 'two', message: 'b', author: 'Yuda', timestamp: '2027-01-05T11:00:00',
      project: 'other', filesChanged: 1, insertions: 2, deletions: 0,
    });
    day.projects['devpulse'].commits = 99;
    recomputeProjectCommitCounts(day);
    assert.strictEqual(day.projects['devpulse'].commits, 1);
    assert.strictEqual(day.projects['other'].commits, 1);
  });
});
