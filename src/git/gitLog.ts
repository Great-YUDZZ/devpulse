import { execFile } from 'child_process';
import * as path from 'path';
import { CommitRecord } from '../core/types';

/** Runner git yang bisa diganti saat test. Mengembalikan stdout sebagai string. */
export type GitRunner = (args: string[], cwd: string) => Promise<string>;

export const defaultGitRunner: GitRunner = (args, cwd) =>
  new Promise((resolve, reject) => {
    execFile('git', args, { cwd, maxBuffer: 16 * 1024 * 1024 }, (error, stdout) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(stdout);
    });
  });

const FIELD_SEPARATOR = '\x1f';
const RECORD_SEPARATOR = '\x1e';
// %H sha, %ct unix timestamp, %an author, %D decorations (branch), %s subject.
const PRETTY_FORMAT = `--pretty=format:%H%x1f%ct%x1f%an%x1f%D%x1f%s%x1e`;

function parseBranch(decorations: string): string | undefined {
  for (const token of decorations.split(',').map((part) => part.trim())) {
    if (token.startsWith('HEAD -> ')) {
      return token.slice('HEAD -> '.length);
    }
  }
  for (const token of decorations.split(',').map((part) => part.trim())) {
    if (token && token !== 'HEAD' && !token.startsWith('tag:')) {
      return token;
    }
  }
  return undefined;
}

/**
 * Parser output `git log --numstat` dengan pretty format khusus.
 * Setiap record diawali field sha sampai subject, lalu baris numstat
 * berisi insertions, deletions, dan path file. Baris kosong memisahkan blok.
 */
export function parseGitLogOutput(output: string): CommitRecord[] {
  const commits: CommitRecord[] = [];
  // Record separator berada di akhir baris header dan sebelum baris numstat,
  // jadi parsing dilakukan sebagai state machine per baris, bukan per potongan.
  const lines = output.split(RECORD_SEPARATOR).join('\n').split('\n');
  let current: CommitRecord | undefined;

  for (const line of lines) {
    const header = line.split(FIELD_SEPARATOR);
    const isHeader =
      header.length >= 5 &&
      /^[0-9a-f]{6,64}$/i.test(header[0]) &&
      !Number.isNaN(Number(header[1]));

    if (isHeader) {
      const [sha, timestampSeconds, author, decorations, ...subjectParts] = header;
      current = {
        sha,
        message: subjectParts.join(FIELD_SEPARATOR).trim(),
        author: author.trim(),
        timestamp: new Date(Number(timestampSeconds) * 1000).toISOString(),
        project: '',
        branch: parseBranch(decorations),
        filesChanged: 0,
        insertions: 0,
        deletions: 0,
      };
      commits.push(current);
      continue;
    }

    if (!current) {
      continue;
    }
    const parts = line.split('\t');
    const isNumstat =
      parts.length >= 3 &&
      (/^\d+$/.test(parts[0]) || parts[0] === '-') &&
      (/^\d+$/.test(parts[1]) || parts[1] === '-');
    if (isNumstat) {
      current.filesChanged += 1;
      current.insertions += parts[0] === '-' ? 0 : Number(parts[0]) || 0;
      current.deletions += parts[1] === '-' ? 0 : Number(parts[1]) || 0;
    }
  }
  return commits;
}

/** Ambil commit sejak tanggal tertentu dari satu repository. Hasil diurutkan dari yang terlama. */
export async function harvestCommits(
  repoRoot: string,
  sinceIso: string,
  runner: GitRunner = defaultGitRunner
): Promise<CommitRecord[]> {
  const output = await runner(
    ['log', `--since=${sinceIso}`, PRETTY_FORMAT, '--numstat'],
    repoRoot
  );
  const project = path.basename(repoRoot);
  // git log mengeluarkan commit terbaru lebih dulu. Reverse (bukan sort timestamp)
  // menjaga urutan induk-anak yang benar untuk commit dalam detik yang sama.
  return parseGitLogOutput(output)
    .map((commit) => ({ ...commit, project }))
    .reverse();
}

export async function getHeadSha(repoRoot: string, runner: GitRunner = defaultGitRunner): Promise<string | undefined> {
  try {
    const output = await runner(['rev-parse', 'HEAD'], repoRoot);
    const sha = output.trim();
    return sha.length > 0 ? sha : undefined;
  } catch {
    return undefined;
  }
}

export async function findRepoRoot(startPath: string, runner: GitRunner = defaultGitRunner): Promise<string> {
  const output = await runner(['rev-parse', '--show-toplevel'], startPath);
  return output.trim();
}
