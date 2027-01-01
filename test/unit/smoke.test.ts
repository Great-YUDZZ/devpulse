import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';

// Smoke test tahap scaffold: memastikan manifest extension valid secara bentuk.
describe('package manifest', () => {
  const manifestPath = path.join(__dirname, '..', '..', '..', 'package.json');

  it('has the expected extension identity', () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      name: string;
      displayName: string;
      main: string;
    };
    assert.strictEqual(manifest.name, 'devpulse');
    assert.strictEqual(manifest.displayName, 'DevPulse');
    assert.strictEqual(manifest.main, './out/src/extension.js');
  });

  it('defaults sync mode to local', () => {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      contributes: { configuration: { properties: Record<string, { default?: unknown }> } };
    };
    const syncMode = manifest.contributes.configuration.properties['devpulse.sync.mode'];
    assert.strictEqual(syncMode.default, 'local');
  });
});
