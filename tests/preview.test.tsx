import { act } from 'react-dom/test-utils';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Preview from '../src/components/video/Preview/Preview';
import { getLiveDetail } from '../src/utils/stream';

vi.mock('../src/utils/stream', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/utils/stream')>();
  return {
    ...actual,
    getLiveDetail: vi.fn(async () => ({
      hlsUrl: null,
      title: '',
      thumbnail: '',
      openDate: null,
      category: '',
      adult: false,
    })),
  };
});

const channelId = 'a'.repeat(32);
let root: Root | null;

function addSidebar() {
  const sidebar = document.createElement('aside');
  sidebar.id = 'sidebar';
  sidebar.innerHTML = `<ul><li><a href="/live/${channelId}"><span>LIVE</span></a></li>
    <li><a href="/${'b'.repeat(32)}">Offline</a></li></ul>`;
  document.body.append(sidebar);
  return sidebar;
}

async function mouse(target: Element, type: string, relatedTarget: EventTarget | null = null) {
  await act(async () => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: type !== 'mouseleave', relatedTarget }));
  });
}

async function advanceHideTimer() {
  await act(async () => {
    vi.advanceTimersByTime(100);
  });
}

function preview() {
  return document.querySelector<HTMLDivElement>('.czp-preview')!;
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('chrome', { storage: { local: { get: vi.fn((_keys, callback) => callback({})), set: vi.fn() } } });
  addSidebar();
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<Preview />);
  });
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('sidebar preview', () => {
  it('opens on the replacement sidebar after layout changes, without remounting', async () => {
    const original = document.querySelector('#sidebar')!;
    await mouse(original.querySelector('span')!, 'mouseover');
    expect(preview().style.display).toBe('block');
    await mouse(original, 'mouseout', document.body);
    await mouse(original, 'mouseleave', document.body);
    await advanceHideTimer();
    expect(preview().style.display).toBe('none');

    for (let i = 0; i < 3; i++) {
      document.querySelector('#sidebar')!.remove();
      const replacement = addSidebar();
      await mouse(replacement.querySelector('span')!, 'mouseover');
      expect(preview().style.display).toBe('block');
      expect(getLiveDetail).toHaveBeenLastCalledWith(channelId);
      await mouse(replacement, 'mouseout', document.body);
      await mouse(replacement, 'mouseleave', document.body);
      await advanceHideTimer();
      expect(preview().style.display).toBe('none');
    }
    expect(getLiveDetail).toHaveBeenCalledTimes(4);
  });

  it('ignores channel links outside the sidebar and offline entries', async () => {
    const outside = document.createElement('a');
    outside.href = `/live/${channelId}`;
    document.body.append(outside);
    await mouse(outside, 'mouseover');
    await mouse(document.querySelector('#sidebar li:last-child a')!, 'mouseover');
    expect(preview().style.display).toBe('none');
    expect(getLiveDetail).not.toHaveBeenCalled();
  });

  it('keeps the preview open while moving between sidebar children', async () => {
    const span = document.querySelector('#sidebar span')!;
    await mouse(span, 'mouseover');
    await mouse(span, 'mouseout', span.parentElement);
    await advanceHideTimer();
    expect(preview().style.display).toBe('block');
  });

  it('allows entering the preview before the hide delay expires', async () => {
    const sidebar = document.querySelector('#sidebar')!;
    await mouse(sidebar.querySelector('span')!, 'mouseover');
    await mouse(sidebar, 'mouseout', preview());
    await mouse(sidebar, 'mouseleave', preview());
    await mouse(preview(), 'mouseover', sidebar);
    await advanceHideTimer();
    expect(preview().style.display).toBe('block');
    await mouse(preview(), 'mouseout', document.body);
    await advanceHideTimer();
    expect(preview().style.display).toBe('none');
  });

  it('keeps pinned previews visible when leaving the sidebar', async () => {
    const sidebar = document.querySelector('#sidebar')!;
    await mouse(sidebar.querySelector('span')!, 'mouseover');
    await act(async () => {
      document.querySelector<HTMLButtonElement>('.czp-preview-pin')!.click();
    });
    await mouse(sidebar, 'mouseout', document.body);
    await mouse(sidebar, 'mouseleave', document.body);
    await advanceHideTimer();
    expect(preview().style.display).toBe('block');
  });

  it('hides when the pointer leaves the browser from the sidebar', async () => {
    const sidebar = document.querySelector('#sidebar')!;
    await mouse(sidebar.querySelector('span')!, 'mouseover');
    await mouse(sidebar.querySelector('span')!, 'mouseout');
    await advanceHideTimer();
    expect(preview().style.display).toBe('none');
  });

  it('removes document listeners and pending hide timers on unmount', async () => {
    const removeListener = vi.spyOn(document, 'removeEventListener');
    const sidebar = document.querySelector('#sidebar')!;
    await mouse(sidebar.querySelector('span')!, 'mouseover');
    await mouse(sidebar, 'mouseout', document.body);
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => {
      root!.unmount();
    });
    root = null;
    expect(vi.getTimerCount()).toBe(0);
    expect(removeListener).toHaveBeenCalledWith('mouseover', expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith('mouseout', expect.any(Function));
    vi.mocked(getLiveDetail).mockClear();
    await mouse(sidebar.querySelector('span')!, 'mouseover');
    expect(getLiveDetail).not.toHaveBeenCalled();
  });

  it('renders title in the bottom footer below the video media', async () => {
    vi.mocked(getLiveDetail).mockResolvedValueOnce({
      hlsUrl: null,
      title: '테스트 방송 제목입니다',
      thumbnail: '',
      openDate: null,
    });

    const sidebar = document.querySelector('#sidebar')!;
    await mouse(sidebar.querySelector('span')!, 'mouseover');

    // 비디오 아래 footer 영역에 제목이 위치하는지 확인
    const footerTitle = document.querySelector<HTMLDivElement>('.czp-preview-footer .czp-preview-title');
    expect(footerTitle).not.toBeNull();
    expect(footerTitle!.textContent).toContain('테스트 방송 제목입니다');

    // 상단에는 미디어 및 핀/이동 버튼이 존재하는지 확인
    expect(document.querySelector('.czp-preview-media .czp-preview-video')).not.toBeNull();
    expect(document.querySelector('.czp-preview-top-actions .czp-preview-move')).not.toBeNull();
    expect(document.querySelector('.czp-preview-top-actions .czp-preview-pin')).not.toBeNull();
  });

  it('displays live uptime badge and updates it every second', async () => {
    // 2026-10-31 05:00:00 KST에 시작한 방송 가정 (2026-10-30 20:00:00Z)
    vi.setSystemTime(new Date('2026-10-31T05:30:00+09:00')); // 시작 후 30분 시점

    vi.mocked(getLiveDetail).mockResolvedValueOnce({
      hlsUrl: null,
      title: '업타임 검증 방송',
      thumbnail: '',
      openDate: '2026-10-31 05:00:00',
    });

    const sidebar = document.querySelector('#sidebar')!;
    await mouse(sidebar.querySelector('span')!, 'mouseover');

    const uptimeEl = document.querySelector<HTMLSpanElement>('.czp-preview-footer .czp-preview-uptime');
    expect(uptimeEl).not.toBeNull();
    expect(uptimeEl!.textContent).toBe('00:30:00');

    // 5초 경과 시뮬레이션
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });

    expect(uptimeEl!.textContent).toBe('00:30:05');
  });

  it('renders category badge in footer meta row when category is provided', async () => {
    vi.mocked(getLiveDetail).mockResolvedValueOnce({
      hlsUrl: null,
      title: '카테고리 테스트 방송',
      thumbnail: '',
      openDate: null,
      category: '발로란트',
      adult: false,
    });

    const sidebar = document.querySelector('#sidebar')!;
    await mouse(sidebar.querySelector('span')!, 'mouseover');

    const categoryEl = document.querySelector<HTMLSpanElement>('.czp-preview-footer .czp-preview-category');
    expect(categoryEl).not.toBeNull();
    expect(categoryEl!.textContent).toBe('발로란트');
    expect(categoryEl!.title).toBe('발로란트');
  });

  it('renders 19+ badge and adult overlay when stream is age-restricted and stream is unavailable', async () => {
    vi.mocked(getLiveDetail).mockResolvedValueOnce({
      hlsUrl: null,
      title: '연령 제한 방송',
      thumbnail: 'https://example.com/thumb.jpg',
      openDate: null,
      category: '토크',
      adult: true,
    });

    const sidebar = document.querySelector('#sidebar')!;
    await mouse(sidebar.querySelector('span')!, 'mouseover');

    // 좌상단 19금 빨간 뱃지 확인
    const adultBadge = document.querySelector<HTMLSpanElement>('.czp-preview-badge-group .czp-preview-adult-badge');
    expect(adultBadge).not.toBeNull();
    expect(adultBadge!.textContent).toBe('19');

    // 스트림이 없을 때 안내 오버레이 확인
    const adultOverlay = document.querySelector<HTMLDivElement>('.czp-preview-media .czp-preview-adult-overlay');
    expect(adultOverlay).not.toBeNull();
    expect(adultOverlay!.textContent).toContain('연령 제한 방송입니다');
  });

  it('positions preview element clamped inside viewport bounds on hover', async () => {
    const link = document.querySelector<HTMLAnchorElement>('#sidebar li:first-child a')!;
    vi.spyOn(link, 'getBoundingClientRect').mockReturnValue({
      top: 650,
      bottom: 690,
      left: 0,
      right: 200,
      width: 200,
      height: 40,
      x: 0,
      y: 650,
      toJSON: () => {},
    });

    await mouse(link.querySelector('span')!, 'mouseover');

    const p = preview();
    expect(p.style.display).toBe('block');
    // window.innerHeight (jsdom 기본 768) - 340 (기본높이) - 12 (패딩) = 416
    expect(parseInt(p.style.top, 10)).toBeLessThanOrEqual(window.innerHeight - 340);
    expect(parseInt(p.style.left, 10)).toBe(208); // 200 + 8
  });
});
