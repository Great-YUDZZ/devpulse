import * as assert from 'assert';
import { globToRegExp, matchesAnyPattern } from '../../src/tracking/glob';

describe('glob matcher', () => {
  it('matches a suffix pattern across folders', () => {
    assert.ok(globToRegExp('**/*.lock').test('src/app.lock'));
    assert.ok(globToRegExp('**/*.lock').test('app.lock'));
    assert.ok(!globToRegExp('**/*.lock').test('src/app.ts'));
  });

  it('matches a folder prefix pattern', () => {
    assert.ok(globToRegExp('secrets/**').test('secrets/token.txt'));
    assert.ok(!globToRegExp('secrets/**').test('src/secrets.ts'));
  });

  it('matches basename patterns without a slash', () => {
    assert.strictEqual(matchesAnyPattern(['src/deep/file.lock'], ['*.lock']), true);
    assert.strictEqual(matchesAnyPattern(['src/deep/file.ts'], ['*.lock']), false);
  });

  it('matches relative paths from exclude patterns', () => {
    assert.strictEqual(matchesAnyPattern(['node_modules/pkg/index.js'], ['node_modules/**']), true);
    assert.strictEqual(matchesAnyPattern(['src/index.ts'], ['node_modules/**']), false);
  });
});
