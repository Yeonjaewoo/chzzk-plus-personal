import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import manifest from '../manifest.json';
import {
  canOpenSidePanel,
  disableSidePanelActionClick,
  getCurrentWindowId,
  openSettingsSidePanel,
} from '../src/utils/sidePanel';

const open = vi.fn();
const getCurrent = vi.fn();
const setPanelBehavior = vi.fn();

beforeEach(() => {
  open.mockReset();
  open.mockResolvedValue(undefined);
  getCurrent.mockReset();
  getCurrent.mockImplementation((callback: (window: { id: number }) => void) => callback({ id: 7 }));
  setPanelBehavior.mockReset();
  setPanelBehavior.mockResolvedValue(undefined);

  vi.stubGlobal('chrome', {
    sidePanel: { open, setPanelBehavior },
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

  it('keeps the toolbar action opening the settings popup', async () => {
    disableSidePanelActionClick();
    expect(setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: false });
    await Promise.resolve();
  });

  it('ignores browsers without the panel behavior API', () => {
    vi.stubGlobal('chrome', { sidePanel: { open } });
    expect(() => disableSidePanelActionClick()).not.toThrow();
  });

  it('does not apply the narrow layout at the Chrome popup minimum size', () => {
    const appCss = readFileSync(resolve(process.cwd(), 'src/App.css'), 'utf8');
    const navCss = readFileSync(resolve(process.cwd(), 'src/components/nav/settingsNav/SettingsNav.css'), 'utf8');

    expect(appCss).toContain('@media (min-width: 240px) and (max-width: 799px)');
    expect(navCss).toContain('@media (min-width: 240px) and (max-width: 799px)');
  });
});
