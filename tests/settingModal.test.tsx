import { act } from 'react-dom/test-utils';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import App from '../src/App';
import SettingModal from '../src/components/modal/settingModal/SettingModal';
import { SETTING_MODAL } from '../src/constants/storage';

type StorageListener = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, areaName: string) => void;

let root: Root | null;
let store: Map<string, unknown>;
let listeners: Set<StorageListener>;
const sidePanelOpen = vi.fn();
const getCurrentWindow = vi.fn();

function emitChange(key: string, newValue: unknown) {
  const changes = { [key]: { oldValue: store.get(key), newValue } };
  store.set(key, newValue);
  listeners.forEach(listener => listener(changes, 'local'));
}

function openModal() {
  return act(async () => {
    emitChange(SETTING_MODAL, true);
  });
}

function modal() {
  return document.querySelector<HTMLDivElement>('.czp-setting-modal');
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  store = new Map();
  listeners = new Set();
  sidePanelOpen.mockReset();
  sidePanelOpen.mockResolvedValue(undefined);
  getCurrentWindow.mockReset();
  getCurrentWindow.mockImplementation((callback: (window: { id: number }) => void) => callback({ id: 7 }));

  const local = {
    get(keys: string | string[] | Record<string, unknown> | null, callback: (items: Record<string, unknown>) => void) {
      const result: Record<string, unknown> = {};
      if (keys == null) {
        store.forEach((value, key) => {
          result[key] = value;
        });
      } else if (typeof keys === 'string') {
        if (store.has(keys)) result[keys] = store.get(keys);
      } else if (Array.isArray(keys)) {
        keys.forEach(key => {
          if (store.has(key)) result[key] = store.get(key);
        });
      } else {
        Object.entries(keys).forEach(([key, fallback]) => {
          result[key] = store.has(key) ? store.get(key) : fallback;
        });
      }
      callback(result);
    },
    set(items: Record<string, unknown>, callback?: () => void) {
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      Object.entries(items).forEach(([key, value]) => {
        changes[key] = { oldValue: store.get(key), newValue: value };
        store.set(key, value);
      });
      listeners.forEach(listener => listener(changes, 'local'));
      callback?.();
    },
    remove(keys: string | string[], callback?: () => void) {
      const list = Array.isArray(keys) ? keys : [keys];
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      list.forEach(key => {
        changes[key] = { oldValue: store.get(key), newValue: undefined };
        store.delete(key);
      });
      listeners.forEach(listener => listener(changes, 'local'));
      callback?.();
    },
  };

  vi.stubGlobal('chrome', {
    storage: {
      local,
      onChanged: {
        addListener(listener: StorageListener) {
          listeners.add(listener);
        },
        removeListener(listener: StorageListener) {
          listeners.delete(listener);
        },
      },
    },
    runtime: {
      lastError: undefined,
      sendMessage(_message: unknown, callback?: (response: unknown) => void) {
        callback?.(undefined);
      },
      getURL(path: string) {
        return `/${path}`;
      },
    },
    windows: {
      getCurrent: getCurrentWindow,
    },
    sidePanel: {
      open: sidePanelOpen,
    },
  });

  class MockIntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<SettingModal />);
  });
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('injected setting modal', () => {
  it('opens from storage changes and exposes dialog semantics', async () => {
    expect(modal()).toBeNull();

    await openModal();

    const dialog = modal();
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('role')).toBe('dialog');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById('czp-setting-modal-title')?.textContent).toBe('치즈 플러스');
    expect(document.querySelector('a[href="https://github.com/kyechan99/chzzk-plus/issues"]')).toBeNull();
    expect(document.querySelector('.czp-panel-open-btn')).toBeNull();
  });

  it('closes on Escape and removes the keydown listener', async () => {
    await openModal();
    const removeListener = vi.spyOn(window, 'removeEventListener');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });

    expect(modal()).toBeNull();
    expect(removeListener).toHaveBeenCalledWith('keydown', expect.any(Function));
  });

  it('closes on an outside mousedown but ignores clicks inside the dialog', async () => {
    await openModal();

    const dialog = modal()!;
    await act(async () => {
      dialog.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(modal()).not.toBeNull();

    const layer = document.querySelector<HTMLDivElement>('.czp-setting-modal-layer')!;
    await act(async () => {
      layer.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(modal()).toBeNull();
  });

  it('closes with the close button and cleans up storage listeners on unmount', async () => {
    await openModal();

    const closeButton = document.querySelector<HTMLButtonElement>('.czp-setting-modal-head .czp-close-button')!;
    await act(async () => {
      closeButton.click();
    });
    expect(modal()).toBeNull();

    await act(async () => {
      root?.unmount();
    });
    root = null;
    expect(listeners.size).toBe(0);
  });

  it('opens the Chrome side panel from the popup header', async () => {
    await act(async () => {
      root!.render(<App showSidePanelButton />);
    });

    const button = Array.from(document.querySelectorAll('button')).find(
      element => element.textContent === '크롬 패널에서 열기',
    );
    expect(button).toBeTruthy();

    await act(async () => {
      button!.click();
    });

    expect(getCurrentWindow).toHaveBeenCalled();
    expect(sidePanelOpen).toHaveBeenCalledWith({ windowId: 7 });
  });
});
