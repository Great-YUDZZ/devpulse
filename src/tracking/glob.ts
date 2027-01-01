/**
 * Matcher glob minimal untuk excludePatterns.
 * Mendukung "**" (lintas folder), "*" (dalam satu segmen), dan "?" (satu karakter).
 * Sengaja kecil dan tanpa dependensi; pola dicek terhadap path relatif dan basename.
 */
export function globToRegExp(pattern: string): RegExp {
  const normalized = pattern.replace(/\\/g, '/');
  let source = '^';
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    if (char === '*') {
      if (normalized[i + 1] === '*') {
        // "**/" melintasi nol atau banyak folder, "**" melintasi apa pun.
        if (normalized[i + 2] === '/') {
          source += '(?:.*/)?';
          i += 2;
        } else {
          source += '.*';
          i += 1;
        }
      } else {
        source += '[^/]*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else {
      source += escapeRegExpChar(char);
    }
  }
  source += '$';
  return new RegExp(source);
}

function escapeRegExpChar(char: string): string {
  return /[.+^${}()|[\]\\]/.test(char) ? `\\${char}` : char;
}

export function matchesAnyPattern(candidatePaths: string[], patterns: string[]): boolean {
  const normalizedCandidates = candidatePaths.map((candidate) => candidate.replace(/\\/g, '/'));
  for (const pattern of patterns) {
    if (!pattern) {
      continue;
    }
    const regex = globToRegExp(pattern);
    const hasSlash = pattern.includes('/');
    for (const candidate of normalizedCandidates) {
      if (regex.test(candidate)) {
        return true;
      }
      // Pola tanpa slash seperti "*.lock" dicocokkan ke basename saja.
      if (!hasSlash) {
        const basename = candidate.split('/').pop() ?? candidate;
        if (regex.test(basename)) {
          return true;
        }
      }
    }
  }
  return false;
}
