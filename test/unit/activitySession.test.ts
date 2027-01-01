import * as assert from 'assert';
import { ActivitySession } from '../../src/tracking/activitySession';

const CONTEXT = { project: 'devpulse', language: 'typescript', file: 'src/a.ts' };

function at(year: number, month: number, day: number, hour: number, minute: number, second = 0): number {
  return new Date(year, month - 1, day, hour, minute, second).getTime();
}

describe('ActivitySession', () => {
  it('emits half a minute per 30 second heartbeat', () => {
    const session = new ActivitySession({ idleTimeoutMs: 5 * 60 * 1000, deviceId: 'laptop' });
    const t0 = at(2027, 1, 5, 9, 0, 0);
    session.recordActivity(t0, CONTEXT);
    const increments = session.tick(t0 + 30000);
    assert.strictEqual(increments.length, 1);
    assert.strictEqual(increments[0].minutes, 0.5);
    assert.strictEqual(increments[0].date, '2027-01-05');
    assert.strictEqual(increments[0].hour, 9);
  });

  it('discards time after the idle timeout', () => {
    const session = new ActivitySession({ idleTimeoutMs: 60000, deviceId: 'laptop' });
    const t0 = at(2027, 1, 5, 9, 0, 0);
    session.recordActivity(t0, CONTEXT);
    assert.strictEqual(session.tick(t0 + 30000).length, 1);
    // Tidak ada aktivitas baru. Tick berikutnya sudah melewati idle 60 detik.
    assert.deepStrictEqual(session.tick(t0 + 90000), []);
  });

  it('does not backfill time spent paused', () => {
    const session = new ActivitySession({ idleTimeoutMs: 300000, deviceId: 'laptop' });
    const t0 = at(2027, 1, 5, 9, 0, 0);
    session.recordActivity(t0, CONTEXT);
    session.setPaused(true, t0);
    assert.deepStrictEqual(session.tick(t0 + 30000), []);
    session.setPaused(false, t0 + 60000);
    session.recordActivity(t0 + 60000, CONTEXT);
    const increments = session.tick(t0 + 90000);
    assert.strictEqual(increments.length, 1);
    assert.strictEqual(increments[0].minutes, 0.5);
  });

  it('does not count time while the window is unfocused', () => {
    const session = new ActivitySession({ idleTimeoutMs: 300000, deviceId: 'laptop' });
    const t0 = at(2027, 1, 5, 9, 0, 0);
    session.recordActivity(t0, CONTEXT);
    session.setFocused(false, t0);
    assert.deepStrictEqual(session.tick(t0 + 30000), []);
    session.setFocused(true, t0 + 60000);
    session.recordActivity(t0 + 60000, CONTEXT);
    assert.strictEqual(session.tick(t0 + 90000)[0].minutes, 0.5);
  });

  it('splits a tick across midnight into two days', () => {
    const session = new ActivitySession({ idleTimeoutMs: 300000, deviceId: 'laptop' });
    const t0 = at(2027, 1, 5, 23, 59, 30);
    session.recordActivity(t0, CONTEXT);
    const increments = session.tick(at(2027, 1, 6, 0, 0, 30));
    assert.strictEqual(increments.length, 2);
    assert.strictEqual(increments[0].date, '2027-01-05');
    assert.strictEqual(increments[0].hour, 23);
    assert.strictEqual(increments[1].date, '2027-01-06');
    assert.strictEqual(increments[1].hour, 0);
    assert.ok(Math.abs(increments[0].minutes - 0.5) < 1e-9);
    assert.ok(Math.abs(increments[1].minutes - 0.5) < 1e-9);
  });

  it('returns an edit increment only while not paused', () => {
    const session = new ActivitySession({ idleTimeoutMs: 300000, deviceId: 'laptop' });
    const t0 = at(2027, 1, 5, 9, 0, 0);
    const edit = session.recordEdit(t0, CONTEXT);
    assert.strictEqual(edit?.edits, 1);
    assert.strictEqual(edit?.minutes, 0);
    session.setPaused(true, t0);
    assert.strictEqual(session.recordEdit(t0 + 1000, CONTEXT), null);
  });
});
