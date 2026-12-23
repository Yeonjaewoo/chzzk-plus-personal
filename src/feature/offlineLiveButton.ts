/**
 * 채널 홈 오프라인 방송창 이동 버튼.
 *
 * 치지직은 방송 중이 아니어도 /live/<channelId> 로 접속하면 오프라인 방송창(채팅 포함)이 열린다.
 * 채널 홈 페이지(chzzk.naver.com/<channelId>)가 오프라인일 때 상단 팔로우 버튼 옆에
 * 현재 탭으로 /live/<channelId> 에 이동하는 버튼을 추가한다.
 */
import { OFFLINE_LIVE_BUTTON_ENABLE } from '../constants/storage';
import { getChannelLiveStatus } from '../utils/channel';
import { getChannelHomeId } from '../utils/page';

export const OFFLINE_LIVE_BTN_ID = 'czp-offline-live-btn';
const STYLE_ID = 'czp-offline-live-btn-style';
const CACHE_TTL_MS = 30_000;

interface CacheEntry {
  openLive: boolean | null;
  checkedAt: number;
}

let initialized = false;
let settingsReady = true;
let enabled = true;

const statusCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<boolean | null>>();

const normalizeText = (value: string | null | undefined): string => {
  return (value ?? '').replace(/\s+/g, ' ').trim();
};

const readBoolean = (value: unknown, fallback: boolean): boolean => {
  return typeof value === 'boolean' ? value : fallback;
};

const ensureStyle = (): void => {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    #${OFFLINE_LIVE_BTN_ID} {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 36px;
      padding: 0 14px;
      border-radius: 9999px;
      border: 1px solid rgba(0, 255, 163, 0.45);
      background: rgba(0, 255, 163, 0.12);
      color: #00ffa3;
      font-size: 13px;
      font-weight: 700;
      line-height: 1;
      text-decoration: none;
      white-space: nowrap;
      flex-shrink: 0;
      cursor: pointer;
      transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    #${OFFLINE_LIVE_BTN_ID}:hover {
      background: rgba(0, 255, 163, 0.22);
      border-color: rgba(0, 255, 163, 0.78);
      color: #66ffc7;
    }
    #${OFFLINE_LIVE_BTN_ID}:focus-visible {
      outline: 2px solid #00ffa3;
      outline-offset: 2px;
    }
    #${OFFLINE_LIVE_BTN_ID} svg {
      width: 15px;
      height: 15px;
      flex-shrink: 0;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
};

const getButtonLabelText = (button: HTMLButtonElement): string => {
  return normalizeText([button.textContent, button.getAttribute('aria-label'), button.getAttribute('title')].join(' '));
};

const isFollowActionButton = (button: HTMLButtonElement): boolean => {
  if (button.closest(`#sidebar, #aside-chatting, #${OFFLINE_LIVE_BTN_ID}`)) return false;

  const text = getButtonLabelText(button);
  if (!text) return false;
  // "팔로워 12.3만명" 같은 통계 텍스트는 제외한다.
  if (text.includes('팔로워') && !text.includes('팔로우') && !text.includes('팔로잉')) return false;

  return (
    /^(?:팔로우|팔로잉|follow|following)$/i.test(text) ||
    text.includes('팔로우') ||
    text.includes('팔로잉') ||
    /\bfollow(?:ing)?\b/i.test(text)
  );
};

/** 채널 홈 상단 프로필 영역의 팔로우/팔로잉 버튼을 찾는다. */
export const findChannelFollowButton = (): HTMLButtonElement | null => {
  const scope = document.querySelector<HTMLElement>('main') ?? document.querySelector<HTMLElement>('#layout-body');
  if (!scope) return null;

  const candidates = Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).filter(isFollowActionButton);
  if (candidates.length === 0) return null;

  // 프로필/헤더 영역 안의 버튼을 우선 선택한다.
  const profileMatch = candidates.find(btn =>
    btn.closest('[class*="channel_profile"], [class*="_profile_"], [class*="_information_"], [class*="_header_"]'),
  );
  return profileMatch ?? candidates[0];
};

/** 팔로우 버튼 바로 옆에 버튼을 끼워 넣을 부모/기준 요소를 계산한다. */
export const resolveButtonMountPoint = (
  followButton: HTMLButtonElement,
): { parent: HTMLElement; afterNode: Element } | null => {
  const directParent = followButton.parentElement;
  if (!directParent) return null;

  const directButtonCount = directParent.querySelectorAll('button').length;
  if (directButtonCount >= 2) {
    return { parent: directParent, afterNode: followButton };
  }

  // React 가 개별 버튼을 래퍼 div 로 감싼 경우, 형제 버튼들이 모인 상위 줄에 삽입한다.
  const grandParent = directParent.parentElement;
  if (grandParent && grandParent.querySelectorAll('button').length >= 2) {
    return { parent: grandParent, afterNode: directParent };
  }

  return { parent: directParent, afterNode: followButton };
};

export const removeOfflineLiveButton = (): void => {
  document.getElementById(OFFLINE_LIVE_BTN_ID)?.remove();
};

const createOfflineLiveButton = (channelId: string): HTMLAnchorElement => {
  const anchor = document.createElement('a');
  anchor.id = OFFLINE_LIVE_BTN_ID;
  anchor.href = `/live/${channelId}`;
  anchor.dataset.channelId = channelId;
  // 라이브 새 탭 열기 설정이 켜져 있어도 이 버튼은 현재 탭에서 이동한다.
  anchor.dataset.czpSameTab = 'true';
  anchor.setAttribute('aria-label', '방송창으로 이동');
  anchor.title = '방송 중이 아니어도 방송창(채팅)으로 이동합니다';

  const svgNs = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(svgNs, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '2');
  icon.setAttribute('stroke-linecap', 'round');
  icon.setAttribute('stroke-linejoin', 'round');
  icon.setAttribute('aria-hidden', 'true');

  const rect = document.createElementNS(svgNs, 'rect');
  rect.setAttribute('x', '2');
  rect.setAttribute('y', '4');
  rect.setAttribute('width', '20');
  rect.setAttribute('height', '14');
  rect.setAttribute('rx', '2');

  const path = document.createElementNS(svgNs, 'path');
  path.setAttribute('d', 'm10 8 5 3-5 3V8Z');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('stroke', 'none');

  const stand = document.createElementNS(svgNs, 'path');
  stand.setAttribute('d', 'M8 21h8M12 18v3');

  icon.append(rect, path, stand);

  const label = document.createElement('span');
  label.textContent = '방송창 이동';

  anchor.append(icon, label);
  return anchor;
};

const mountOfflineLiveButton = (channelId: string): void => {
  const followButton = findChannelFollowButton();
  if (!followButton) return;

  const mountPoint = resolveButtonMountPoint(followButton);
  if (!mountPoint) return;

  const existing = document.getElementById(OFFLINE_LIVE_BTN_ID);
  if (
    existing instanceof HTMLAnchorElement &&
    existing.dataset.channelId === channelId &&
    mountPoint.parent.contains(existing) &&
    mountPoint.afterNode.nextElementSibling === existing
  ) {
    return;
  }

  existing?.remove();
  ensureStyle();
  const button = createOfflineLiveButton(channelId);
  mountPoint.afterNode.insertAdjacentElement('afterend', button);
};

const fetchChannelStatusWithCache = (channelId: string): Promise<boolean | null> => {
  const existing = inFlightRequests.get(channelId);
  if (existing) return existing;

  const request = getChannelLiveStatus(channelId)
    .then(openLive => {
      statusCache.set(channelId, { openLive, checkedAt: Date.now() });
      return openLive;
    })
    .finally(() => {
      if (inFlightRequests.get(channelId) === request) {
        inFlightRequests.delete(channelId);
      }
    });

  inFlightRequests.set(channelId, request);
  return request;
};

const getFreshCachedStatus = (channelId: string): CacheEntry | null => {
  const entry = statusCache.get(channelId);
  if (!entry) return null;
  if (Date.now() - entry.checkedAt >= CACHE_TTL_MS) return null;
  return entry;
};

/** 현재 페이지가 오프라인 채널 홈이면 버튼을 부착하고, 아니면 제거한다. idempotent. */
export const refreshOfflineLiveButton = (): void => {
  if (!settingsReady) return;

  if (!enabled) {
    removeOfflineLiveButton();
    return;
  }

  const channelId = getChannelHomeId(document.URL);
  if (!channelId) {
    removeOfflineLiveButton();
    return;
  }

  const existing = document.getElementById(OFFLINE_LIVE_BTN_ID);
  if (existing && existing.getAttribute('data-channel-id') !== channelId) {
    existing.remove();
  }

  const cached = getFreshCachedStatus(channelId);
  if (cached) {
    if (cached.openLive === false) {
      mountOfflineLiveButton(channelId);
    } else {
      removeOfflineLiveButton();
    }
    return;
  }

  void fetchChannelStatusWithCache(channelId).then(openLive => {
    if (!enabled) {
      removeOfflineLiveButton();
      return;
    }
    // 응답 대기 중 다른 페이지로 이동했다면 반영하지 않는다.
    if (getChannelHomeId(document.URL) !== channelId) return;

    if (openLive === false) {
      mountOfflineLiveButton(channelId);
    } else {
      removeOfflineLiveButton();
    }
  });
};

export const resetOfflineLiveButtonCache = (): void => {
  statusCache.clear();
  inFlightRequests.clear();
  enabled = true;
  settingsReady = true;
};

export const setOfflineLiveButtonEnabled = (next: boolean): void => {
  enabled = next;
  settingsReady = true;
  refreshOfflineLiveButton();
};

export const initOfflineLiveButton = (): void => {
  if (initialized) return;
  initialized = true;
  settingsReady = false;

  chrome.storage.local.get(OFFLINE_LIVE_BUTTON_ENABLE, result => {
    enabled = readBoolean(result[OFFLINE_LIVE_BUTTON_ENABLE], true);
    settingsReady = true;
    refreshOfflineLiveButton();
  });

  chrome.storage.onChanged.addListener(changes => {
    if (!(OFFLINE_LIVE_BUTTON_ENABLE in changes)) return;
    enabled = readBoolean(changes[OFFLINE_LIVE_BUTTON_ENABLE].newValue, true);
    settingsReady = true;
    refreshOfflineLiveButton();
  });
};
