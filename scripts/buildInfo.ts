import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import type { BuildInfo } from '../src/utils/buildInfo';

export type CreateBuildInfoOptions = {
  version?: string;
  commit?: string;
  builtAt?: string;
  runId?: string;
  runAttempt?: string;
  cwd?: string;
};

const readVersion = (cwd: string): string => {
  const packageJson = JSON.parse(readFileSync(resolve(cwd, 'package.json'), 'utf8')) as { version?: unknown };
  return typeof packageJson.version === 'string' ? packageJson.version : '0.0.0';
};

const readGitCommit = (cwd: string): string => {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'unknown';
  }
};

/**
 * 릴리스마다 고유한 buildId 를 만든다. GitHub Actions 에서는 실행 ID 까지 붙여
 * 같은 커밋을 다시 빌드해도 확장이 새 빌드로 인식하게 한다.
 */
export function createBuildInfo(options: CreateBuildInfoOptions = {}): BuildInfo {
  const cwd = options.cwd ?? process.cwd();
  const version = options.version ?? process.env.CZP_VERSION ?? readVersion(cwd);
  const commit = options.commit ?? process.env.GITHUB_SHA ?? readGitCommit(cwd);
  const builtAt = options.builtAt ?? new Date().toISOString();
  const runId = options.runId ?? process.env.GITHUB_RUN_ID ?? '';
  const runAttempt = options.runAttempt ?? process.env.GITHUB_RUN_ATTEMPT ?? '';

  const shortCommit = commit.replace(/[^a-zA-Z0-9]/g, '').slice(0, 7) || 'unknown';
  const stamp = builtAt.replace(/[-:.]/g, '');
  const runSuffix = runId ? `.run${runId}${runAttempt ? `.${runAttempt}` : ''}` : '';

  return {
    version,
    buildId: `${version}+${shortCommit}.${stamp}${runSuffix}`,
    builtAt,
    commit,
  };
}

export function writeBuildInfo(outputPath: string, info: BuildInfo): void {
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(info, null, 2)}\n`);
}
