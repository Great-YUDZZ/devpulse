import * as assert from 'assert';
import { addDays, buildWeekColumns, diffDays, isValidDateKey, monthLabels, parseDateKey, toDateKey } from '../../src/core/dates';

describe('dates', () => {
  it('formats local dates without UTC shift', () => {
    assert.strictEqual(toDateKey(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
    assert.strictEqual(toDateKey(new Date(2027, 11, 31, 0, 1)), '2027-12-31');
  });

  it('validates date keys', () => {
    assert.strictEqual(isValidDateKey('2027-02-29'), false);
    assert.strictEqual(isValidDateKey('2028-02-29'), true);
    assert.strictEqual(isValidDateKey('2027/01/01'), false);
  });

  it('adds days across months and years', () => {
    assert.strictEqual(addDays('2027-01-31', 1), '2027-02-01');
    assert.strictEqual(addDays('2027-01-01', -1), '2026-12-31');
    assert.strictEqual(diffDays('2027-01-01', '2027-01-31'), 30);
  });

  it('builds Sunday aligned week columns containing the end date', () => {
    const columns = buildWeekColumns('2027-06-15', 365);
    assert.ok(columns.length >= 52);
    for (const week of columns) {
      assert.strictEqual(week.length, 7);
      assert.strictEqual(parseDateKey(week[0]).getDay(), 0);
      assert.strictEqual(parseDateKey(week[6]).getDay(), 6);
    }
    const all = columns.flat();
    assert.ok(all.includes('2027-06-15'));
    assert.ok(all[0] <= '2026-06-16');
  });

  it('labels the first column of a new month', () => {
    const columns = buildWeekColumns('2027-03-31', 90);
    const labels = monthLabels(columns);
    assert.strictEqual(labels[0].columnIndex, 0);
    assert.ok(labels.some((label) => label.label === 'Mar'));
  });
});
