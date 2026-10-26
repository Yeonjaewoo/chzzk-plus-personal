import packageJson from '../../package.json';

export type BuildInfo = {
  version: string;
  buildId: string;
  builtAt: string;
  commit: string;
};

/**
 * vite.config.ts 의 define 이 빌드 시점에 실제 객체로 치환한다.
 * Vitest/개발 도구처럼 define 이 없는 환경에서는 아래 폴백을 쓴다.
 */
declare const __CZP_BUILD_INFO__: BuildInfo | undefined;

const fallbackBuildInfo = (): BuildInfo => ({
  version: packageJson.version,
  buildId: `dev-${packageJson.version}`,
  builtAt: '',
  commit: 'dev',
});

export const BUILD_INFO: BuildInfo =
  typeof __CZP_BUILD_INFO__ === 'object' && __CZP_BUILD_INFO__ !== null ? __CZP_BUILD_INFO__ : fallbackBuildInfo();

export function isBuildInfo(value: unknown): value is BuildInfo {
  if (!value || typeof value !== 'object') return false;

  const record = value as Record<string, unknown>;
  return (
    typeof record.version === 'string' &&
    typeof record.buildId === 'string' &&
    record.buildId.length > 0 &&
    typeof record.builtAt === 'string' &&
    typeof record.commit === 'string'
  );
}

/**
 * 디스크의 build-info.json 이 현재 실행 중인 코드와 다른 빌드면 재로드가 필요하다.
 * 버전이 아니라 buildId 를 비교해야 같은 버전을 다시 빌드한 경우도 감지할 수 있다.
 */
export function shouldReloadForBuild(current: BuildInfo, next: BuildInfo | null | undefined): boolean {
  return Boolean(next && next.buildId !== current.buildId);
}
