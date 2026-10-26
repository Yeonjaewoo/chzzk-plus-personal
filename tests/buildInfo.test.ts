import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { createBuildInfo, writeBuildInfo } from '../scripts/buildInfo';
import { isBuildInfo, shouldReloadForBuild, type BuildInfo } from '../src/utils/buildInfo';

const tempDirs: string[] = [];

const makeTempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'czp-build-info-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const sampleBuild = (overrides: Partial<BuildInfo> = {}): BuildInfo => ({
  version: '2.1.0',
  buildId: '2.1.0+abcdef1.20261027T010203456Z',
  builtAt: '2026-10-27T01:02:03.456Z',
  commit: 'abcdef1234567890',
  ...overrides,
});

describe('createBuildInfo', () => {
  it('creates a stable build id from version, commit, time, and workflow run', () => {
    expect(
      createBuildInfo({
        version: '2.1.0',
        commit: 'abcdef1234567890',
        builtAt: '2026-10-27T01:02:03.456Z',
        runId: '123456',
        runAttempt: '2',
      }),
    ).toEqual({
      version: '2.1.0',
      buildId: '2.1.0+abcdef1.20261027T010203456Z.run123456.2',
      builtAt: '2026-10-27T01:02:03.456Z',
      commit: 'abcdef1234567890',
    });
  });

  it('produces a different id for a rebuild of the same commit', () => {
    const first = createBuildInfo({
      version: '2.1.0',
      commit: 'abcdef1234567890',
      builtAt: '2026-10-27T01:02:03.456Z',
      runId: '1',
    });
    const second = createBuildInfo({
      version: '2.1.0',
      commit: 'abcdef1234567890',
      builtAt: '2026-10-27T01:02:04.456Z',
      runId: '2',
    });

    expect(first.buildId).not.toBe(second.buildId);
  });

  it('reads the version from package.json when not provided', () => {
    const packageJson = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as { version: string };
    const info = createBuildInfo({
      cwd: process.cwd(),
      commit: 'abcdef1234567890',
      builtAt: '2026-10-27T01:02:03.456Z',
    });

    expect(info.version).toBe(packageJson.version);
  });
});

describe('build info validation', () => {
  it('accepts a valid build info object', () => {
    expect(isBuildInfo(sampleBuild())).toBe(true);
  });

  it('rejects malformed or incomplete build info', () => {
    expect(isBuildInfo(null)).toBe(false);
    expect(isBuildInfo('build')).toBe(false);
    expect(isBuildInfo({ ...sampleBuild(), buildId: '' })).toBe(false);
    expect(isBuildInfo({ ...sampleBuild(), version: 2 })).toBe(false);
  });

  it('reloads only when the build id changes', () => {
    expect(shouldReloadForBuild(sampleBuild(), sampleBuild())).toBe(false);
    expect(shouldReloadForBuild(sampleBuild(), sampleBuild({ buildId: '2.1.0+abcdef1.next' }))).toBe(true);
    expect(shouldReloadForBuild(sampleBuild(), null)).toBe(false);
  });

  it('writes build-info.json with a trailing newline', () => {
    const dir = makeTempDir();
    const output = join(dir, 'nested', 'build-info.json');
    const info = sampleBuild();

    writeBuildInfo(output, info);

    const text = readFileSync(output, 'utf8');
    expect(text.endsWith('\n')).toBe(true);
    expect(JSON.parse(text)).toEqual(info);
  });
});

describe('release metadata', () => {
  it('keeps manifest.json and package.json versions in sync', () => {
    const packageJson = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')) as { version: string };
    const manifest = JSON.parse(readFileSync(resolve(process.cwd(), 'manifest.json'), 'utf8')) as {
      version: string;
      permissions: string[];
    };

    expect(manifest.version).toBe(packageJson.version);
    expect(manifest.permissions).toContain('alarms');
  });
});
