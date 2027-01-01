import * as assert from 'assert';
import { execFile } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import { harvestCommits, parseGitLogOutput } from '../../src/git/gitLog';

const execFileAsync = promisify(execFile);
const FS = '\x1f';
const RS = '\x1e';

async function git(cwd: string, args: string[]): Promise<void> {
  await execFileAsync('git', args, { cwd });
}

describe('git log parser', () => {
  it('parses header, branch, and numstat lines', () => {
    const output = [
      `abc123${FS}1700000000${FS}Yuda${FS}HEAD -> main${FS}feat: add parser${RS}`,
      '10\t2\tsrc/a.ts',
      '-\t-\tassets/logo.png',
      '',
      `def456${FS}1699900000${FS}Yuda${FS}${FS}fix: typo${RS}`,
      '1\t1\tREADME.md',
      '',
    ].join('\n');

    const commits = parseGitLogOutput(output);
    assert.strictEqual(commits.length, 2);
    assert.strictEqual(commits[0].sha, 'abc123');
    assert.strictEqual(commits[0].branch, 'main');
    assert.strictEqual(commits[0].message, 'feat: add parser');
    assert.strictEqual(commits[0].filesChanged, 2);
    assert.strictEqual(commits[0].insertions, 10);
    assert.strictEqual(commits[0].deletions, 2);
    assert.strictEqual(commits[1].branch, undefined);
  });

  it('harvests real commits from a temporary repository', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'devpulse-git-'));
    try {
      await git(root, ['init', '-b', 'main']);
      await git(root, ['config', 'user.email', 'test@example.com']);
      await git(root, ['config', 'user.name', 'Tester']);
      await fs.writeFile(path.join(root, 'a.txt'), 'one\ntwo\n', 'utf8');
      await git(root, ['add', '.']);
      await git(root, ['commit', '-m', 'first commit']);
      await fs.writeFile(path.join(root, 'a.txt'), 'one\ntwo\nthree\n', 'utf8');
      await fs.writeFile(path.join(root, 'b.txt'), 'new\n', 'utf8');
      await git(root, ['add', '.']);
      await git(root, ['commit', '-m', 'second commit']);

      const commits = await harvestCommits(root, new Date(0).toISOString());
      assert.strictEqual(commits.length, 2);
      assert.strictEqual(commits[0].message, 'first commit');
      assert.strictEqual(commits[1].message, 'second commit');
      assert.strictEqual(commits[1].project, path.basename(root));
      assert.ok(commits[1].insertions >= 2);
      assert.ok(commits[1].sha.length >= 7);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});
