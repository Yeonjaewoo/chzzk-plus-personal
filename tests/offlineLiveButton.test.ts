import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OFFLINE_LIVE_BTN_ID,
  OFFLINE_LIVE_BTN_ROW_ID,
  OFFLINE_LIVE_HOST_ATTR,
  findChannelFollowButton,
  findChannelGiftButton,
  refreshOfflineLiveButton,
  resetOfflineLiveButtonCache,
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

const renderChannelHome = (opts?: {
  wrapped?: boolean;
  splitGroups?: boolean;
  followerCount?: boolean;
  sidebarFollow?: boolean;
}) => {
  if (opts?.sidebarFollow) {
    const sidebar = document.createElement('aside');
    sidebar.id = 'sidebar';
    sidebar.innerHTML = '<button>팔로우</button>';
    document.body.append(sidebar);
  }

  const main = document.createElement('main');
  let actionsHtml = `
      <div class="actions">
        <button type="button">팔로우</button>
        <button type="button">구독</button>
        <button type="button">구독 선물</button>
      </div>`;

  if (opts?.wrapped) {
    actionsHtml = `
      <div class="actions">
        <div class="wrap"><button type="button">팔로우</button></div>
        <div class="wrap"><button type="button">구독</button></div>
        <div class="wrap"><button type="button">구독 선물</button></div>
      </div>`;
  } else if (opts?.splitGroups) {
    actionsHtml = `
      <div class="actions">
        <div class="follow-group"><button type="button">팔로우</button></div>
        <div class="sub-group">
          <button type="button">구독</button>
          <button type="button">구독 선물</button>
        </div>
      </div>`;
  }

  main.innerHTML = `
    <section class="channel_profile_header">
      ${opts?.followerCount ? '<button type="button">팔로워 12.3만</button>' : ''}
      ${actionsHtml}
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
});

describe('오프라인 방송창 이동 버튼', () => {
  it('오프라인 채널 홈의 액션 줄 바로 아래줄에 현재 탭 이동 버튼을 표시한다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    const main = renderChannelHome();
    const fetchSpy = mockFetchOpenLive(false);

    refreshOfflineLiveButton();
    await flushPromises();

    const actions = main.querySelector<HTMLElement>('.actions')!;
    const row = document.getElementById(OFFLINE_LIVE_BTN_ROW_ID);
    const btn = document.getElementById(OFFLINE_LIVE_BTN_ID) as HTMLAnchorElement | null;

    expect(row).not.toBeNull();
    expect(btn).not.toBeNull();
    expect(actions.getAttribute(OFFLINE_LIVE_HOST_ATTR)).toBe('true');
    expect(actions.lastElementChild).toBe(row);
    expect(row?.contains(btn)).toBe(true);
    expect(btn?.getAttribute('href')).toBe(`/live/${OFFLINE_ID}`);
    expect(btn?.dataset.czpSameTab).toBe('true');
    expect(btn?.textContent?.trim()).toBe('방송창 이동');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(`https://api.chzzk.naver.com/service/v1/channels/${OFFLINE_ID}`);
  });

  it('팔로우·구독·구독 선물 버튼이 래퍼나 그룹으로 나뉘어 있어도 공통 액션 줄 아래에 배치한다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    renderChannelHome({ wrapped: true });
    mockFetchOpenLive(false);

    refreshOfflineLiveButton();
    await flushPromises();
    expect(document.getElementById(OFFLINE_LIVE_BTN_ROW_ID)?.parentElement?.className).toBe('actions');

    document.body.replaceChildren();
    renderChannelHome({ splitGroups: true });
    refreshOfflineLiveButton();
    await flushPromises();
    expect(document.getElementById(OFFLINE_LIVE_BTN_ROW_ID)?.parentElement?.className).toBe('actions');
  });

  it('구독 선물 버튼 오른쪽에 여백이나 다른 요소가 있으면 paddingRight로 우측 끝을 맞춘다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    const main = renderChannelHome();
    const actions = main.querySelector<HTMLElement>('.actions')!;
    const giftBtn = findChannelGiftButton(main)!;

    vi.spyOn(actions, 'getBoundingClientRect').mockReturnValue({
      width: 400,
      height: 36,
      top: 0,
      left: 0,
      right: 400,
      bottom: 36,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    vi.spyOn(giftBtn, 'getBoundingClientRect').mockReturnValue({
      width: 90,
      height: 36,
      top: 0,
      left: 266,
      right: 356,
      bottom: 36,
      x: 266,
      y: 0,
      toJSON: () => ({}),
    });

    mockFetchOpenLive(false);
    refreshOfflineLiveButton();
    await flushPromises();

    expect(document.getElementById(OFFLINE_LIVE_BTN_ROW_ID)?.style.paddingRight).toBe('44px');
  });

  it('생방송 중인 채널에서는 버튼을 표시하지 않는다', async () => {
    setUrl(`/${LIVE_ID}`);
    renderChannelHome();
    mockFetchOpenLive(true);

    refreshOfflineLiveButton();
    await flushPromises();

    expect(document.getElementById(OFFLINE_LIVE_BTN_ID)).toBeNull();
    expect(document.getElementById(OFFLINE_LIVE_BTN_ROW_ID)).toBeNull();
  });

  it('API 요청이 실패하면 오프라인으로 오인하지 않고 버튼을 표시하지 않는다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    renderChannelHome();
    mockFetchOpenLive(new Error('network error'));

    refreshOfflineLiveButton();
    await flushPromises();

    expect(document.getElementById(OFFLINE_LIVE_BTN_ID)).toBeNull();
  });

  it('반복 호출 시 캐시를 재사용하고 버튼 행을 중복 생성하지 않는다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    renderChannelHome();
    const fetchSpy = mockFetchOpenLive(false);

    refreshOfflineLiveButton();
    await flushPromises();
    refreshOfflineLiveButton();
    refreshOfflineLiveButton();

    expect(document.querySelectorAll(`#${OFFLINE_LIVE_BTN_ROW_ID}`)).toHaveLength(1);
    expect(document.querySelectorAll(`#${OFFLINE_LIVE_BTN_ID}`)).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('설정을 끄면 버튼 행과 호스트 속성을 제거하고 다시 켜면 복원한다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    const main = renderChannelHome();
    const actions = main.querySelector<HTMLElement>('.actions')!;
    mockFetchOpenLive(false);

    refreshOfflineLiveButton();
    await flushPromises();
    expect(document.getElementById(OFFLINE_LIVE_BTN_ROW_ID)).not.toBeNull();
    expect(actions.hasAttribute(OFFLINE_LIVE_HOST_ATTR)).toBe(true);

    setOfflineLiveButtonEnabled(false);
    expect(document.getElementById(OFFLINE_LIVE_BTN_ROW_ID)).toBeNull();
    expect(document.getElementById(OFFLINE_LIVE_BTN_ID)).toBeNull();
    expect(actions.hasAttribute(OFFLINE_LIVE_HOST_ATTR)).toBe(false);

    setOfflineLiveButtonEnabled(true);
    expect(document.getElementById(OFFLINE_LIVE_BTN_ROW_ID)).not.toBeNull();
    expect(actions.hasAttribute(OFFLINE_LIVE_HOST_ATTR)).toBe(true);
  });

  it('채널 홈을 벗어나면 버튼 행과 호스트 속성을 즉시 제거한다', async () => {
    setUrl(`/${OFFLINE_ID}`);
    const main = renderChannelHome();
    const actions = main.querySelector<HTMLElement>('.actions')!;
    mockFetchOpenLive(false);

    refreshOfflineLiveButton();
    await flushPromises();
    expect(document.getElementById(OFFLINE_LIVE_BTN_ROW_ID)).not.toBeNull();

    setUrl(`/live/${OFFLINE_ID}`);
    refreshOfflineLiveButton();
    expect(document.getElementById(OFFLINE_LIVE_BTN_ROW_ID)).toBeNull();
    expect(actions.hasAttribute(OFFLINE_LIVE_HOST_ATTR)).toBe(false);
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
    expect(document.getElementById(OFFLINE_LIVE_BTN_ROW_ID)).toBeNull();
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
