import * as assert from 'assert';
import { createEmptyDay } from '../../src/core/aggregator';
import { DayStats } from '../../src/core/types';
import { buildDashboard, buildDayDetail } from '../../src/webview/dashboard';

function sampleDays(): Map<string, DayStats> {
  const days = new Map<string, DayStats>();
  const today = createEmptyDay('2027-01-06');
  today.projects['devpulse'] = {
    minutesByDevice: { laptop: 60 },
    editsByDevice: { laptop: 4 },
    files: ['src/a.ts'],
    commits: 1,
  };
  today.languageMinutesByDevice['typescript'] = { laptop: 60 };
  today.hourMinutesByDevice['9'] = { laptop: 60 };
  today.commits = [
    {
      sha: 'abc1234',
      message: 'feat: dashboard',
      author: 'Yuda',
      timestamp: '2027-01-06T09:30:00.000Z',
      project: 'devpulse',
      filesChanged: 2,
      insertions: 20,
      deletions: 5,
    },
  ];
  days.set(today.date, today);

  const yesterday = createEmptyDay('2027-01-05');
  yesterday.projects['devpulse'] = {
    minutesByDevice: { laptop: 30 },
    editsByDevice: {},
    files: ['src/b.ts'],
    commits: 0,
  };
  days.set(yesterday.date, yesterday);
  return days;
}

describe('dashboard builder', () => {
  const options = { paused: false, syncMode: 'local' as const, syncLabel: 'Local only', goalMinutes: 120 };

  it('builds aligned weeks with the highest level on the busiest day', () => {
    const data = buildDashboard(sampleDays(), '2027-01-06', options);
    assert.ok(data.weeks.length >= 52);
    assert.ok(data.weeks.every((week) => week.length === 7));
    const cells = data.weeks.flat();
    const today = cells.find((cell) => cell.date === '2027-01-06');
    assert.strictEqual(today?.commits, 1);
    assert.strictEqual(today?.minutes, 60);
    assert.ok((today?.level ?? 0) >= 3);
    const future = cells.find((cell) => cell.date === '2027-01-09');
    assert.strictEqual(future?.future, true);
  });

  it('sums the yearly header and finds the streak', () => {
    const data = buildDashboard(sampleDays(), '2027-01-06', options);
    assert.strictEqual(data.header.minutes, 90);
    assert.strictEqual(data.header.commits, 1);
    assert.strictEqual(data.streak.current, 2);
    assert.strictEqual(data.today.goalMinutes, 120);
    assert.strictEqual(data.topProjects[0].name, 'devpulse');
  });

  it('orders recent commits newest first', () => {
    const data = buildDashboard(sampleDays(), '2027-01-06', options);
    assert.strictEqual(data.recentCommits[0].message, 'feat: dashboard');
  });

  it('builds a day detail with projects, languages, and hours', () => {
    const detail = buildDayDetail(sampleDays(), '2027-01-06');
    assert.strictEqual(detail.minutes, 60);
    assert.strictEqual(detail.projects[0].name, 'devpulse');
    assert.strictEqual(detail.projects[0].files, 1);
    assert.strictEqual(detail.languages[0].name, 'typescript');
    assert.strictEqual(detail.hours[9], 60);
    assert.strictEqual(detail.hours.length, 24);
  });

  it('returns an empty but valid detail for an unknown day', () => {
    const detail = buildDayDetail(new Map(), '2027-01-06');
    assert.strictEqual(detail.score, 0);
    assert.deepStrictEqual(detail.projects, []);
    assert.deepStrictEqual(detail.commits, []);
  });
});
