import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOLLOWING_REFRESH_ENABLE, PREVIEW_ENABLE } from '../src/constants/storage';

type StorageChangeListener = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void;

const channelId = 'a'.repeat(32);

function mountFollowingSidebar() {
  const sidebar = document.createElement('aside');
  sidebar.id = 'sidebar';
  const nav = document.createElement('nav');
  nav.innerHTML = `
    <h2>팔로잉</h2>
    <button type="button" aria-label="팔로잉 목록 새로고침">새로고침</button>
    <ul>
      <li><a href="/live/${channelId}"><span>LIVE</span></a></li>
    </ul>
  `;
  sidebar.appendChild(nav);
  document.body.appendChild(sidebar);
  return nav.querySelector('button')!;
}

function createChromeMock(initial: Record<string, unknown>) {
  const listeners: StorageChangeListener[] = [];
  const get = vi.fn((keys: string | string[], callback: (items: Record<string, unknown>) => void) => {
    const result: Record<string, unknown> = {};
    const list = Array.isArray(keys) ? keys : [keys];
    for (const key of list) {
      if (key in initial) result[key] = initial[key];
    }
    callback(result);
  });
  const addListener = vi.fn((listener: StorageChangeListener) => {
    listeners.push(listener);
  });
  const emitChange = (key: string, newValue: unknown, oldValue?: unknown) => {
    for (const listener of listeners) {
      listener({ [key]: { newValue, oldValue } }, 'local');
    }
  };
  return {
    chrome: {
      storage: {
        local: { get, set: vi.fn() },
        onChanged: { addListener, removeListener: vi.fn() },
      },
    },
    listeners,
    addListener,
    emitChange,
  };
}

async function loadPreviewSetting() {
  const mod = await import('../src/feature/preview');
  return mod.previewSetting;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  document.body.replaceChildren();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('following auto refresh timer', () => {
  it('clicks the following refresh button every 30s when enabled (not at 10s)', async () => {
    const refreshBtn = mountFollowingSidebar();
    const clickSpy = vi.spyOn(refreshBtn, 'click');
    const mock = createChromeMock({
      [FOLLOWING_REFRESH_ENABLE]: true,
      [PREVIEW_ENABLE]: false,
    });
    vi.stubGlobal('chrome', mock.chrome);

    const previewSetting = await loadPreviewSetting();
    await previewSetting();

    vi.advanceTimersByTime(10_000);
    expect(clickSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(19_999);
    expect(clickSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(30_000);
    expect(clickSpy).toHaveBeenCalledTimes(2);
  });

  it('starts and stops immediately when the setting changes via storage.onChanged', async () => {
    const refreshBtn = mountFollowingSidebar();
    const clickSpy = vi.spyOn(refreshBtn, 'click');
    const mock = createChromeMock({
      [FOLLOWING_REFRESH_ENABLE]: false,
      [PREVIEW_ENABLE]: false,
    });
    vi.stubGlobal('chrome', mock.chrome);

    const previewSetting = await loadPreviewSetting();
    await previewSetting();

    vi.advanceTimersByTime(60_000);
    expect(clickSpy).not.toHaveBeenCalled();

    mock.emitChange(FOLLOWING_REFRESH_ENABLE, true, false);
    vi.advanceTimersByTime(30_000);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    mock.emitChange(FOLLOWING_REFRESH_ENABLE, false, true);
    vi.advanceTimersByTime(60_000);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('does not register duplicate timers or listeners when previewSetting runs again', async () => {
    const refreshBtn = mountFollowingSidebar();
    const clickSpy = vi.spyOn(refreshBtn, 'click');
    const mock = createChromeMock({
      [FOLLOWING_REFRESH_ENABLE]: true,
      [PREVIEW_ENABLE]: false,
    });
    vi.stubGlobal('chrome', mock.chrome);

    const previewSetting = await loadPreviewSetting();
    await previewSetting();
    await previewSetting();

    expect(mock.addListener).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30_000);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('ignores unrelated storage key changes', async () => {
    const refreshBtn = mountFollowingSidebar();
    const clickSpy = vi.spyOn(refreshBtn, 'click');
    const mock = createChromeMock({
      [FOLLOWING_REFRESH_ENABLE]: true,
      [PREVIEW_ENABLE]: false,
    });
    vi.stubGlobal('chrome', mock.chrome);

    const previewSetting = await loadPreviewSetting();
    await previewSetting();

    vi.advanceTimersByTime(15_000);
    mock.emitChange(PREVIEW_ENABLE, true, false);
    vi.advanceTimersByTime(15_000);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});
