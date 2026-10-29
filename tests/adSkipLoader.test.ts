import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AD_SKIP_ENABLE, GRID_BYPASS_ENABLE } from '../src/constants/storage';

type StorageListener = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void;

let store: Map<string, unknown>;
let listeners: Set<StorageListener>;
let postMessage: ReturnType<typeof vi.fn>;

function emitChange(key: string, newValue: unknown) {
  const changes = { [key]: { oldValue: store.get(key), newValue } };
  store.set(key, newValue);
  listeners.forEach(listener => listener(changes, 'local'));
}

beforeEach(() => {
  vi.resetModules();
  store = new Map([
    [AD_SKIP_ENABLE, true],
    [GRID_BYPASS_ENABLE, true],
  ]);
  listeners = new Set();
  postMessage = vi.fn();

  vi.spyOn(window, 'postMessage').mockImplementation(postMessage);
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get(keys: string[], callback: (items: Record<string, unknown>) => void) {
          const result: Record<string, unknown> = {};
          keys.forEach(key => {
            if (store.has(key)) result[key] = store.get(key);
          });
          callback(result);
        },
      },
      onChanged: {
        addListener(listener: StorageListener) {
          listeners.add(listener);
        },
      },
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('ad skip settings loader', () => {
  it('sends both ad and GRID settings to the main world script', async () => {
    await import('../src/adSkipLoader');

    expect(postMessage).toHaveBeenLastCalledWith({ source: 'czp-ad-skip', enabled: true, gridBypass: true }, '*');
  });

  it('keeps both toggles on when storage has no saved values yet', async () => {
    store.clear();
    await import('../src/adSkipLoader');

    expect(postMessage).toHaveBeenLastCalledWith({ source: 'czp-ad-skip', enabled: true, gridBypass: true }, '*');
  });

  it('replies to the main world request with the current settings', async () => {
    await import('../src/adSkipLoader');
    postMessage.mockClear();

    window.dispatchEvent(new MessageEvent('message', { data: { source: 'czp-ad-skip-request' } }));

    expect(postMessage).toHaveBeenCalledWith({ source: 'czp-ad-skip', enabled: true, gridBypass: true }, '*');
  });

  it('forwards only the changed GRID toggle', async () => {
    await import('../src/adSkipLoader');
    postMessage.mockClear();

    emitChange(GRID_BYPASS_ENABLE, false);

    expect(postMessage).toHaveBeenCalledWith({ source: 'czp-ad-skip', enabled: true, gridBypass: false }, '*');
  });

  it('forwards only the changed ad toggle', async () => {
    await import('../src/adSkipLoader');
    postMessage.mockClear();

    emitChange(AD_SKIP_ENABLE, false);

    expect(postMessage).toHaveBeenCalledWith({ source: 'czp-ad-skip', enabled: false, gridBypass: true }, '*');
  });
});
