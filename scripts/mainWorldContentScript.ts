import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * CRXJS 는 manifest.content_scripts 의 js 항목을 모두 번들 입력으로 취급하고
 * chrome.runtime.getURL 를 쓰는 로더를 만든다. 로더는 MAIN world 에서 chrome API
 * 접근이 불가능하므로, 정적 public/ad-skip.js 를 MAIN world content script 로
 * 직접 가리키도록 빌드 산출물의 manifest 를 마지막에 패치한다.
 */
export const MAIN_WORLD_AD_SKIP_CONTENT_SCRIPT = {
  matches: ['*://chzzk.naver.com/*'],
  js: ['ad-skip.js'],
  run_at: 'document_start',
  all_frames: true,
  world: 'MAIN',
  exclude_globs: ['*://api.chzzk.naver.com/*'],
} as const;

export const EMBED_WHEEL_CONTENT_SCRIPT = {
  matches: ['*://chzzk.naver.com/embed/*', '*://chzzk.naver.com/clips/*'],
  js: ['embed-wheel.js'],
  all_frames: true,
} as const;

type ManifestContentScript = {
  js?: string[];
  [key: string]: unknown;
};

type ManifestWithContentScripts = {
  content_scripts?: ManifestContentScript[];
  [key: string]: unknown;
};

export function addMainWorldAdSkipContentScript(
  manifestPath: string = resolve(process.cwd(), 'dist/manifest.json'),
): void {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as ManifestWithContentScripts;
  const scripts = manifest.content_scripts ?? [];

  // 이미 정적 항목이 있으면 중복 추가하지 않는다.
  if (scripts.some(script => Array.isArray(script.js) && script.js.includes('ad-skip.js'))) {
    return;
  }

  const loaderIndex = scripts.findIndex(
    script => Array.isArray(script.js) && script.js.some(file => file.includes('adSkipLoader')),
  );
  scripts.splice(loaderIndex >= 0 ? loaderIndex : scripts.length, 0, {
    ...MAIN_WORLD_AD_SKIP_CONTENT_SCRIPT,
  });
  manifest.content_scripts = scripts;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

/**
 * 외부 커뮤니티에 삽입된 치지직 클립/임베드 iframe 은 최상위 origin 이 외부 사이트이므로,
 * CRXJS 동적 import(web_accessible_resources) 대신 단일 IIFE 정적 content script 로 등록한다.
 */
export function addEmbedWheelContentScript(
  manifestPath: string = resolve(process.cwd(), 'dist/manifest.json'),
): void {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as ManifestWithContentScripts;
  const scripts = manifest.content_scripts ?? [];

  if (scripts.some(script => Array.isArray(script.js) && script.js.includes('embed-wheel.js'))) {
    return;
  }

  scripts.push({ ...EMBED_WHEEL_CONTENT_SCRIPT });
  manifest.content_scripts = scripts;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}
