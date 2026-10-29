import { useRef } from 'react';
import { act } from 'react-dom/test-utils';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SettingsNav, { type SettingsNavItem } from '../src/components/nav/settingsNav/SettingsNav';

const ITEMS: SettingsNavItem[] = [
  { id: 'section-sidebar', label: '사이드바' },
  { id: 'section-cleanup', label: '화면 정리' },
  { id: 'section-player', label: '플레이어' },
];

let root: Root | null;

function Harness() {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  return (
    <>
      <div ref={scrollContainerRef} className="settings-content">
        {ITEMS.map(item => (
          <section key={item.id} id={item.id} />
        ))}
      </div>
      <SettingsNav items={ITEMS} scrollContainerRef={scrollContainerRef} />
    </>
  );
}

function navElement() {
  return document.querySelector<HTMLElement>('.settings-nav')!;
}

function setHorizontalOverflow(element: HTMLElement, scrollWidth: number, clientWidth: number) {
  Object.defineProperty(element, 'scrollWidth', { configurable: true, value: scrollWidth });
  Object.defineProperty(element, 'clientWidth', { configurable: true, value: clientWidth });
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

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
    root!.render(<Harness />);
  });
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = null;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('settings nav wheel scrolling', () => {
  it('scrolls the horizontal tab strip with the vertical mouse wheel', () => {
    const nav = navElement();
    setHorizontalOverflow(nav, 600, 300);
    nav.scrollLeft = 0;

    const event = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    nav.dispatchEvent(event);

    expect(nav.scrollLeft).toBe(120);
    expect(event.defaultPrevented).toBe(true);
  });

  it('clamps at the end and leaves the wheel alone there', () => {
    const nav = navElement();
    setHorizontalOverflow(nav, 600, 300);
    nav.scrollLeft = 280;

    const event = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    nav.dispatchEvent(event);

    expect(nav.scrollLeft).toBe(300);
    expect(event.defaultPrevented).toBe(true);

    const atEnd = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    nav.dispatchEvent(atEnd);

    expect(nav.scrollLeft).toBe(300);
    expect(atEnd.defaultPrevented).toBe(false);
  });

  it('leaves the wheel alone when the tabs fit', () => {
    const nav = navElement();
    setHorizontalOverflow(nav, 300, 300);

    const event = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    nav.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });

  it('keeps native horizontal trackpad gestures', () => {
    const nav = navElement();
    setHorizontalOverflow(nav, 600, 300);
    nav.scrollLeft = 0;

    const event = new WheelEvent('wheel', { deltaX: 120, deltaY: 0, bubbles: true, cancelable: true });
    nav.dispatchEvent(event);

    expect(nav.scrollLeft).toBe(0);
    expect(event.defaultPrevented).toBe(false);
  });
});
