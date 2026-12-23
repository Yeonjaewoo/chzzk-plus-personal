import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OFFLINE_LIVE_ANCHOR_ATTR,
  OFFLINE_LIVE_BTN_ID,
  findChannelFollowButton,
  findChannelGiftButton,
  refreshOfflineLiveButton,
  resetOfflineLiveButtonCache,
  resolveAnchorContainer,
  setOfflineLiveButtonEnabled,
} from '../src/feature/offlineLiveButton';
import { initLiveNewTab } from '../src/feature/liveNewTab';
import { LIVE_NEW_TAB } from '../src/constants/storage';
import { getChannelHomeId, isChannelPage } from '../src/utils/page';

const OFFLINE_ID = 'a'.repeat(32);
const LIVE_ID = 'b'.repeat(32);

const setUrl = (path: string) => {
  window.history.replaceState({}, '', path);
};

const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

const makeRect = (left: number, top: number, width: number, height: number): DOMRect => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
  x: left,
  y: top,
  toJSON: () => ({}),
});

const renderChannelHome = (opts?: {
  withGift?: boolean;
  overflowHiddenParent?: boolean;
  followerCount?: boolean;
  sidebarFollow?: boolean;
}) => {
  const withGift = opts?.withGift ?? true;

  if (opts?.sidebarFollow) {
    const sidebar = document.createElement('aside');
    sidebar.id = 'sidebar';
    sidebar.innerHTML = '<button>팔로우</button>';
    document.body.append(sidebar);
  }

  const main = document.createElement('main');
  main.innerHTML = `
    <section class="channel_profile_header">
      <div class="profile_info">
        <strong>강지</strong>
        ${opts?.followerCount ? '<button type="button">팔로워 32.2만명</button>' : ''}
      </div>
      <div class="actions"${opts?.overflowHiddenParent ? ' style="overflow: hidden;"' : ''}>
        <button type="button">팔로우</button>
        <button type="button">구독</button>
        ${withGift ? '<button type="button">구독 선물</button>' : ''}
      </div>
    </section>`;
  document.body.append(main);
  return main;
};

const mockFetchOpenLive = (openLive: boolean | Error) => {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
    if (openLive instanceof Error) throw openLive;
    return {
      ok: true,
      json: async () => ({ content: { openLive } }),
    } as Response;
  });
};

beforeEach(() => {
  setUrl('/');
  resetOfflineLiveButtonCache();
  document.body.replaceChildren();
  document.getElementById('czp-offline-live-btn-style')?.remove();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('getChannelHomeId / isChannelPage', () => {
  it('채널 홈과 하위 탭 경로에서 채널 ID를 추출한다', () => {
    expect(getChannelHomeId(`https://chzzk.naver.com/${OFFLINE_ID}`)).toBe(OFFLINE_ID);
    expect(getChannelHomeId(`https://chzzk.naver.com/${OFFLINE_ID}/videos`)).toBe(OFFLINE_ID);
    expect(getChannelHomeId(`https://chzzk.naver.com/channel/${OFFLINE_ID}`)).toBe(OFFLINE_ID);
    expect(isChannelPage(`https://chzzk.naver.com/${OFFLINE_ID}`)).toBe(true);
  });

  it('라이브·비디오·목록·홈 경로는 제외한다', () => {
    expect(getChannelHomeId(`https://chzzk.naver.com/live/${OFFLINE_ID}`)).toBe('');
    expect(getChannelHomeId('https://chzzk.naver.com/video/12345')).toBe('');
    expect(getChannelHomeId('https://chzzk.naver.com/clips/abc123')).toBe('');
    expect(getChannelHomeId('https://chzzk.naver.com/lives')).toBe('');
    expect(getChannelHomeId('https://chzzk.naver.com/')).toBe('');
    expect(isChannelPage(`https://chzzk.naver.com/live/${OFFLINE_ID}`)).toBe(false);
  });
});

describe('채널 프로필 버튼 탐색', () => {
  it('사이드바 버튼과 팔로워 통계 버튼은 무시하고 프로필 팔로우·구독 선물 버튼을 선택한다', () => {
    renderChannelHome({ followerCount: true, sidebarFollow: true });
    const followBtn = findChannelFollowButton();
    const giftBtn = findChannelGiftButton();
    expect(followBtn?.textContent?.trim()).toBe('팔로우');
    expect(followBtn?.closest('#sidebar')).toBeNull();
    expect(giftBtn?.textContent?.trim()).toBe('구독 선물');
  });

  it('직계 부모가 overflow: hidden이면 잘리지 않는 상위 컨테이너를 앵커로 고른다', () => {
    const main = renderChannelHome({ overflowHiddenParent: true });
    const giftBtn = findChannelGiftButton(main)!;
    const anchor = resolveAnchorContainer(giftBtn);
    expect(anchor?.className).toBe('channel_profile_header');
  });
});

describe('오프라인 방송창 이동 버튼', () => {
  it('기존 flex 레이아웃을 건드리지 않고 구독 선물 버튼 바로 아래(8px, 우측 끝 정렬)에 배치한다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    const main = renderChannelHome();
    const actions = main.querySelector<HTMLElement>('.actions')!;
    const giftBtn = findChannelGiftButton(main)!;

    vi.spyOn(actions, 'getBoundingClientRect').mockReturnValue(makeRect(200, 100, 500, 40));
    vi.spyOn(giftBtn, 'getBoundingClientRect').mockReturnValue(makeRect(390, 100, 110, 36));
    const fetchSpy = mockFetchOpenLive(false);

    refreshOfflineLiveButton();
    await flushPromises();

    const btn = document.getElementById(OFFLINE_LIVE_BTN_ID) as HTMLAnchorElement | null;
    expect(btn).not.toBeNull();
    expect(btn?.parentElement).toBe(actions);
    expect(actions.getAttribute(OFFLINE_LIVE_ANCHOR_ATTR)).toBe('true');
    // 구독 선물 bottom(136) - anchor top(100) + 8 = 44px, anchor right(700) - gift right(500) = 200px
    expect(btn?.style.top).toBe('44px');
    expect(btn?.style.right).toBe('200px');
    expect(btn?.getAttribute('href')).toBe(`/live/${OFFLINE_ID}`);
    expect(btn?.dataset.czpSameTab).toBe('true');
    expect(btn?.textContent?.trim()).toBe('방송창 이동');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(`https://api.chzzk.naver.com/service/v1/channels/${OFFLINE_ID}`);
  });

  it('구독 선물 버튼이 없으면 팔로우 버튼을 기준으로 바로 아래에 배치한다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    const main = renderChannelHome({ withGift: false });
    const actions = main.querySelector<HTMLElement>('.actions')!;
    const followBtn = findChannelFollowButton()!;

    vi.spyOn(actions, 'getBoundingClientRect').mockReturnValue(makeRect(200, 100, 300, 40));
    vi.spyOn(followBtn, 'getBoundingClientRect').mockReturnValue(makeRect(210, 102, 88, 36));
    mockFetchOpenLive(false);

    refreshOfflineLiveButton();
    await flushPromises();

    const btn = document.getElementById(OFFLINE_LIVE_BTN_ID)!;
    // follow bottom(138) - anchor top(100) + 8 = 46px, anchor right(500) - follow right(298) = 202px
    expect(btn.style.top).toBe('46px');
    expect(btn.style.right).toBe('202px');
  });

  it('생방송 중인 채널에서는 버튼을 표시하지 않는다', async () => {
    setUrl(`/${LIVE_ID}`);
    renderChannelHome();
    mockFetchOpenLive(true);

    refreshOfflineLiveButton();
    await flushPromises();

    expect(document.getElementById(OFFLINE_LIVE_BTN_ID)).toBeNull();
  });

  it('API 요청이 실패하면 오프라인으로 오인하지 않고 버튼을 표시하지 않는다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    renderChannelHome();
    mockFetchOpenLive(new Error('network error'));

    refreshOfflineLiveButton();
    await flushPromises();

    expect(document.getElementById(OFFLINE_LIVE_BTN_ID)).toBeNull();
  });

  it('반복 호출 시 캐시를 재사용하고 버튼을 중복 생성하지 않는다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    renderChannelHome();
    const fetchSpy = mockFetchOpenLive(false);

    refreshOfflineLiveButton();
    await flushPromises();
    refreshOfflineLiveButton();
    refreshOfflineLiveButton();

    expect(document.querySelectorAll(`#${OFFLINE_LIVE_BTN_ID}`)).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('설정을 끄면 버튼과 앵커 속성을 제거하고 다시 켜면 복원한다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    const main = renderChannelHome();
    const actions = main.querySelector<HTMLElement>('.actions')!;
    mockFetchOpenLive(false);

    refreshOfflineLiveButton();
    await flushPromises();
    expect(document.getElementById(OFFLINE_LIVE_BTN_ID)).not.toBeNull();
    expect(actions.hasAttribute(OFFLINE_LIVE_ANCHOR_ATTR)).toBe(true);

    setOfflineLiveButtonEnabled(false);
    expect(document.getElementById(OFFLINE_LIVE_BTN_ID)).toBeNull();
    expect(actions.hasAttribute(OFFLINE_LIVE_ANCHOR_ATTR)).toBe(false);

    setOfflineLiveButtonEnabled(true);
    expect(document.getElementById(OFFLINE_LIVE_BTN_ID)).not.toBeNull();
    expect(actions.hasAttribute(OFFLINE_LIVE_ANCHOR_ATTR)).toBe(true);
  });

  it('채널 홈을 벗어나면 버튼과 앵커 속성을 즉시 제거한다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    const main = renderChannelHome();
    const actions = main.querySelector<HTMLElement>('.actions')!;
    mockFetchOpenLive(false);

    refreshOfflineLiveButton();
    await flushPromises();
    expect(document.getElementById(OFFLINE_LIVE_BTN_ID)).not.toBeNull();

    setUrl(`/live/${OFFLINE_ID}`);
    refreshOfflineLiveButton();
    expect(document.getElementById(OFFLINE_LIVE_BTN_ID)).toBeNull();
    expect(actions.hasAttribute(OFFLINE_LIVE_ANCHOR_ATTR)).toBe(false);
  });

  it('응답 대기 중 다른 페이지로 이동하면 이전 채널 버튼을 붙이지 않는다', async () => {
    let resolveFetch!: (res: Response) => void;
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise<Response>(resolve => {
          resolveFetch = resolve;
        }),
    );

    setUrl(`/${OFFLINE_ID}`);
    renderChannelHome();
    refreshOfflineLiveButton();

    setUrl(`/live/${LIVE_ID}`);
    resolveFetch({
      ok: true,
      json: async () => ({ content: { openLive: false } }),
    } as Response);
    await flushPromises();

    expect(document.getElementById(OFFLINE_LIVE_BTN_ID)).toBeNull();
  });

  it('liveNewTab 설정이 켜져 있어도 data-czp-same-tab 링크는 새 탭으로 가로채지 않는다', () => {
    let listener: ((changes: Record<string, chrome.storage.StorageChange>) => void) | null = null;
    const sendMessage = vi.fn();
    (globalThis as unknown as { chrome: unknown }).chrome = {
      storage: {
        local: {
          get: (_keys: unknown, cb: (res: Record<string, unknown>) => void) => cb({ [LIVE_NEW_TAB]: true }),
        },
        onChanged: {
          addListener: (fn: (changes: Record<string, chrome.storage.StorageChange>) => void) => {
            listener = fn;
          },
        },
      },
      runtime: { sendMessage },
    };

    initLiveNewTab();
    listener?.({ [LIVE_NEW_TAB]: { newValue: true, oldValue: false } });

    const anchor = document.createElement('a');
    anchor.href = `/live/${OFFLINE_ID}`;
    anchor.dataset.czpSameTab = 'true';
    document.body.append(anchor);

    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    anchor.dispatchEvent(event);

    expect(sendMessage).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});
