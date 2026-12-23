/**
 * 채널 홈 오프라인 방송창 이동 버튼.
 *
 * 치지직은 방송 중이 아니어도 /live/<channelId> 로 접속하면 오프라인 방송창(채팅 포함)이 열린다.
 * 채널 홈 페이지(chzzk.naver.com/<channelId>)가 오프라인일 때 기존 프로필/버튼 flex 레이아웃을
 * 건드리지 않고(줄바꿈·폭 축소 방지) `구독 선물` 버튼 바로 아래(8px 간격, 우측 끝 정렬)에
 * 현재 탭으로 /live/<channelId> 에 이동하는 버튼을 배치한다.
 */
import { OFFLINE_LIVE_BUTTON_ENABLE } from '../constants/storage';
import { getChannelLiveStatus } from '../utils/channel';
import { getChannelHomeId } from '../utils/page';

export const OFFLINE_LIVE_BTN_ID = 'czp-offline-live-btn';
export const OFFLINE_LIVE_ANCHOR_ATTR = 'data-czp-offline-live-anchor';
const STYLE_ID = 'czp-offline-live-btn-style';
const CACHE_TTL_MS = 30_000;
const VERTICAL_GAP_PX = 8;

interface CacheEntry {
  openLive: boolean | null;
  checkedAt: number;
}

let initialized = false;
let settingsReady = true;
let enabled = true;
let layoutObserver: ResizeObserver | null = null;
let observedAnchor: HTMLElement | null = null;
let observedTarget: HTMLButtonElement | null = null;
let resizeRafId: number | null = null;
let resizeListenerAttached = false;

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
    [${OFFLINE_LIVE_ANCHOR_ATTR}="true"] {
      position: relative !important;
    }
    #${OFFLINE_LIVE_BTN_ID} {
      position: absolute;
      z-index: 10;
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
      box-sizing: border-box;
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

const isIgnoredScope = (button: HTMLButtonElement): boolean => {
  return Boolean(button.closest(`#sidebar, #aside-chatting, #${OFFLINE_LIVE_BTN_ID}`));
};

const isFollowActionButton = (button: HTMLButtonElement): boolean => {
  if (isIgnoredScope(button)) return false;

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

const isGiftActionButton = (button: HTMLButtonElement): boolean => {
  if (isIgnoredScope(button)) return false;

  const text = getButtonLabelText(button);
  if (!text) return false;

  return (
    text.includes('구독 선물') ||
    text.includes('구독선물') ||
    /\bgift\s+sub(?:scription)?\b/i.test(text) ||
    /\bsub(?:scription)?\s+gift\b/i.test(text)
  );
};

const getChannelScope = (): HTMLElement | null => {
  return document.querySelector<HTMLElement>('main') ?? document.querySelector<HTMLElement>('#layout-body');
};

/** 채널 홈 상단 프로필 영역의 팔로우/팔로잉 버튼을 찾는다. */
export const findChannelFollowButton = (): HTMLButtonElement | null => {
  const scope = getChannelScope();
  if (!scope) return null;

  const candidates = Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).filter(isFollowActionButton);
  if (candidates.length === 0) return null;

  const profileMatch = candidates.find(btn =>
    btn.closest('[class*="channel_profile"], [class*="_profile_"], [class*="_information_"], [class*="_header_"]'),
  );
  return profileMatch ?? candidates[0];
};

/** 채널 홈 상단 프로필 영역의 구독 선물 버튼을 찾는다. */
export const findChannelGiftButton = (searchRoot?: ParentNode | null): HTMLButtonElement | null => {
  const scope = searchRoot ?? getChannelScope();
  if (!scope) return null;

  const candidates = Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).filter(isGiftActionButton);
  if (candidates.length === 0) return null;

  const profileMatch = candidates.find(btn =>
    btn.closest('[class*="channel_profile"], [class*="_profile_"], [class*="_information_"], [class*="_header_"]'),
  );
  return profileMatch ?? candidates[0];
};

const clipsOverflow = (el: Element): boolean => {
  try {
    const style = window.getComputedStyle(el);
    return (
      style.overflow === 'hidden' ||
      style.overflow === 'clip' ||
      style.overflowY === 'hidden' ||
      style.overflowY === 'clip' ||
      style.overflowX === 'hidden' ||
      style.overflowX === 'clip'
    );
  } catch {
    return false;
  }
};

/**
 * 기준 버튼(구독 선물 우선)의 좌표를 고정 참조할 수 있고 overflow로 잘리지 않는
 * 가장 가까운 상위 컨테이너를 고른다.
 */
export const resolveAnchorContainer = (targetButton: HTMLButtonElement): HTMLElement | null => {
  const boundary = getChannelScope();
  if (!boundary) return targetButton.parentElement;

  let cur: HTMLElement | null = targetButton.parentElement;
  while (cur && cur !== boundary) {
    if (!clipsOverflow(cur)) return cur;
    cur = cur.parentElement;
  }
  return boundary;
};

/**
 * 버튼을 위치시킬 기준 컨테이너와 정렬 기준 버튼(구독 선물 우선, 없으면 팔로우)을 찾는다.
 * 기존 flex 레이아웃의 줄바꿈·폭을 건드리지 않기 위해 position: absolute 기준점으로 사용한다.
 */
export const resolveButtonMountPoint = (
  followButton: HTMLButtonElement,
): { anchor: HTMLElement; targetButton: HTMLButtonElement } | null => {
  const scope = getChannelScope();
  const profileSection =
    followButton.closest('[class*="channel_profile"], [class*="_profile_"], [class*="_information_"], section') ??
    scope;
  const giftButton = findChannelGiftButton(profileSection);
  const targetButton = giftButton ?? followButton;
  const anchor = resolveAnchorContainer(targetButton);
  if (!anchor) return null;

  return { anchor, targetButton };
};

const clearAnchorAttributes = (): void => {
  document.querySelectorAll(`[${OFFLINE_LIVE_ANCHOR_ATTR}]`).forEach(el => {
    el.removeAttribute(OFFLINE_LIVE_ANCHOR_ATTR);
  });
};

const positionButtonUnderTarget = (btn: HTMLElement, anchor: HTMLElement, targetButton: HTMLButtonElement): void => {
  const anchorRect = anchor.getBoundingClientRect();
  const targetRect = targetButton.getBoundingClientRect();
  if (anchorRect.width <= 0 || targetRect.width <= 0) return;

  const borderRight = anchor.clientWidth > 0 ? anchorRect.width - anchor.clientLeft - anchor.clientWidth : 0;
  const nextTop = `${Math.round(targetRect.bottom - (anchorRect.top + anchor.clientTop) + VERTICAL_GAP_PX)}px`;
  const nextRight = `${Math.round(anchorRect.right - borderRight - targetRect.right)}px`;

  if (btn.style.top !== nextTop) btn.style.top = nextTop;
  if (btn.style.right !== nextRight) btn.style.right = nextRight;
};

const onWindowResize = (): void => {
  if (resizeRafId !== null) return;
  resizeRafId = window.requestAnimationFrame(() => {
    resizeRafId = null;
    const btn = document.getElementById(OFFLINE_LIVE_BTN_ID);
    if (!btn || !observedAnchor || !observedTarget) return;
    if (!observedAnchor.isConnected || !observedTarget.isConnected) return;
    positionButtonUnderTarget(btn, observedAnchor, observedTarget);
  });
};

const attachLayoutWatchers = (anchor: HTMLElement, targetButton: HTMLButtonElement): void => {
  if (!resizeListenerAttached) {
    window.addEventListener('resize', onWindowResize);
    resizeListenerAttached = true;
  }

  if (observedAnchor === anchor && observedTarget === targetButton && layoutObserver) return;

  layoutObserver?.disconnect();
  observedAnchor = anchor;
  observedTarget = targetButton;

  if (typeof ResizeObserver !== 'undefined') {
    layoutObserver = new ResizeObserver(onWindowResize);
    layoutObserver.observe(anchor);
    layoutObserver.observe(targetButton);
  }
};

const detachLayoutWatchers = (): void => {
  layoutObserver?.disconnect();
  layoutObserver = null;
  observedAnchor = null;
  observedTarget = null;

  if (resizeRafId !== null) {
    window.cancelAnimationFrame(resizeRafId);
    resizeRafId = null;
  }

  if (resizeListenerAttached) {
    window.removeEventListener('resize', onWindowResize);
    resizeListenerAttached = false;
  }
};

export const removeOfflineLiveButton = (): void => {
  detachLayoutWatchers();
  document.getElementById(OFFLINE_LIVE_BTN_ID)?.remove();
  clearAnchorAttributes();
};

const ensureAnchorPositioned = (anchor: HTMLElement): void => {
  try {
    const position = window.getComputedStyle(anchor).position;
    if (!position || position === 'static') {
      anchor.setAttribute(OFFLINE_LIVE_ANCHOR_ATTR, 'true');
    }
  } catch {
    anchor.setAttribute(OFFLINE_LIVE_ANCHOR_ATTR, 'true');
  }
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

  const existingBtn = document.getElementById(OFFLINE_LIVE_BTN_ID);
  if (
    existingBtn instanceof HTMLAnchorElement &&
    existingBtn.dataset.channelId === channelId &&
    existingBtn.parentElement === mountPoint.anchor
  ) {
    ensureAnchorPositioned(mountPoint.anchor);
    positionButtonUnderTarget(existingBtn, mountPoint.anchor, mountPoint.targetButton);
    attachLayoutWatchers(mountPoint.anchor, mountPoint.targetButton);
    return;
  }

  removeOfflineLiveButton();
  ensureStyle();
  ensureAnchorPositioned(mountPoint.anchor);

  const button = createOfflineLiveButton(channelId);
  mountPoint.anchor.appendChild(button);
  positionButtonUnderTarget(button, mountPoint.anchor, mountPoint.targetButton);
  attachLayoutWatchers(mountPoint.anchor, mountPoint.targetButton);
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

  const existingBtn = document.getElementById(OFFLINE_LIVE_BTN_ID);
  if (existingBtn && existingBtn.getAttribute('data-channel-id') !== channelId) {
    removeOfflineLiveButton();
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
  detachLayoutWatchers();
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
