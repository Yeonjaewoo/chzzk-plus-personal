import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import manifest from '../manifest.json';
import { canOpenSidePanel, getCurrentWindowId, openSettingsSidePanel } from '../src/utils/sidePanel';

const open = vi.fn();
const getCurrent = vi.fn();

beforeEach(() => {
  open.mockReset();
  open.mockResolvedValue(undefined);
  getCurrent.mockReset();
  getCurrent.mockImplementation((callback: (window: { id: number }) => void) => callback({ id: 7 }));

  vi.stubGlobal('chrome', {
    sidePanel: { open },
    windows: { getCurrent },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('settings side panel', () => {
  it('declares the side panel page and permission in the manifest', () => {
    expect(manifest.permissions).toContain('sidePanel');
    expect(manifest.side_panel.default_path).toBe('index.html');
  });

  it('opens the side panel for the current window', async () => {
    expect(canOpenSidePanel()).toBe(true);
    await expect(getCurrentWindowId()).resolves.toBe(7);

    await openSettingsSidePanel(7);
    expect(open).toHaveBeenCalledWith({ windowId: 7 });
  });

  it('reports unsupported when the side panel API is missing', () => {
    vi.stubGlobal('chrome', { windows: {} });
    expect(canOpenSidePanel()).toBe(false);
  });
});
