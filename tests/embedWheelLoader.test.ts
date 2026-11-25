import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetWheelVolume, WHEEL_VOLUME_TOOLTIP_ID } from '../src/feature/wheelVolume';
import { shouldRunEmbedWheel, startEmbedWheelLoader } from '../src/embedWheelLoader';
import { addEmbedWheelContentScript, EMBED_WHEEL_CONTENT_SCRIPT } from '../scripts/mainWorldContentScript';

describe('embedWheelLoader', () => {
  let stopLoader: (() => void) | null = null;

  beforeEach(() => {
    resetWheelVolume();
    window.history.replaceState(null, '', '/');
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn((_keys: unknown, cb?: (res: Record<string, unknown>) => void) => cb?.({})),
        },
        onChanged: {
          addListener: vi.fn(),
        },
      },
    });
  });

  afterEach(() => {
    stopLoader?.();
    stopLoader = null;
    resetWheelVolume();
    document.body.replaceChildren();
    window.history.replaceState(null, '', '/');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('일반 최상위 치지직 페이지(/live 등)에서는 중복 실행하지 않는다', () => {
    window.history.replaceState(null, '', '/clips/1234');
    expect(shouldRunEmbedWheel()).toBe(false);
    expect(startEmbedWheelLoader()).toBeNull();
  });

  it('/embed/clip 페이지에서는 나중에 렌더되는 클립 음소거 버튼에도 휠 음량 조절이 자동 연결된다', async () => {
    window.history.replaceState(null, '', '/embed/clip/4199');
    expect(shouldRunEmbedWheel()).toBe(true);

    stopLoader = startEmbedWheelLoader();

    // React 가 뒤늦게 클립 플레이어 DOM 을 렌더링하는 상황 시뮬레이션
    const wrap = document.createElement('div');
    wrap.className = 'clip-embed-player';
    wrap.innerHTML = `
      <video></video>
      <button type="button" aria-label="음소거">🔊</button>
    `;
    document.body.appendChild(wrap);

    const video = wrap.querySelector('video')!;
    video.volume = 0.5;
    video.muted = false;

    await vi.waitFor(() => {
      const btn = wrap.querySelector('button')!;
      btn.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
      expect(video.volume).toBeCloseTo(0.45, 5);
    });

    expect(document.getElementById(WHEEL_VOLUME_TOOLTIP_ID)?.textContent).toBe('45%');

    // 영상 위(버튼 밖)에서는 조절되지 않아야 한다.
    const onVideo = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
    video.dispatchEvent(onVideo);
    expect(onVideo.defaultPrevented).toBe(false);
    expect(video.volume).toBeCloseTo(0.45, 5);
  });

  it('addEmbedWheelContentScript 는 정적 embed-wheel.js 항목을 1회만 등록한다', () => {
    const dir = mkdtempSync(join(tmpdir(), 'czp-embed-manifest-'));
    try {
      const manifestPath = join(dir, 'manifest.json');
      writeFileSync(manifestPath, JSON.stringify({ content_scripts: [] }));

      addEmbedWheelContentScript(manifestPath);
      addEmbedWheelContentScript(manifestPath);

      const parsed = JSON.parse(readFileSync(manifestPath, 'utf8'));
      expect(parsed.content_scripts).toEqual([EMBED_WHEEL_CONTENT_SCRIPT]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
