/**
 * 채널 홈 오프라인 방송창 이동 버튼.
 *
 * 치지직은 방송 중이 아니어도 /live/<channelId> 로 접속하면 오프라인 방송창(채팅 포함)이 열린다.
 * 채널 홈 페이지(chzzk.naver.com/<channelId>)가 오프라인일 때 상단 액션 줄(팔로우·구독·구독 선물)
 * 바로 아래줄(구독 선물 버튼 아래)에 현재 탭으로 /live/<channelId> 에 이동하는 버튼을 추가한다.
 */
import { OFFLINE_LIVE_BUTTON_ENABLE } from '../constants/storage';
import { getChannelLiveStatus } from '../utils/channel';
import { getChannelHomeId } from '../utils/page';

export const OFFLINE_LIVE_BTN_ID = 'czp-offline-live-btn';
export const OFFLINE_LIVE_BTN_ROW_ID = 'czp-offline-live-btn-row';
export const OFFLINE_LIVE_HOST_ATTR = 'data-czp-offline-live-host';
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
    [${OFFLINE_LIVE_HOST_ATTR}="true"] {
      flex-wrap: wrap !important;
      height: auto !important;
      row-gap: 8px !important;
    }
    #${OFFLINE_LIVE_BTN_ROW_ID} {
      flex: 0 0 100%;
      width: 100%;
      box-sizing: border-box;
      display: flex;
      justify-content: flex-end;
      align-items: center;
    }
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

const isIgnoredScope = (button: HTMLButtonElement): boolean => {
  return Boolean(button.closest(`#sidebar, #aside-chatting, #${OFFLINE_LIVE_BTN_ROW_ID}, #${OFFLINE_LIVE_BTN_ID}`));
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

  // 프로필/헤더 영역 안의 버튼을 우선 선택한다.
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

const findLowestCommonAncestor = (a: Element, b: Element, boundary: Element): HTMLElement | null => {
  const ancestors = new Set<Element>();
  let cur: Element | null = a.parentElement;
  while (cur && cur !== boundary) {
    ancestors.add(cur);
    cur = cur.parentElement;
  }

  cur = b.parentElement;
  while (cur && cur !== boundary) {
    if (ancestors.has(cur) && cur instanceof HTMLElement) return cur;
    cur = cur.parentElement;
  }
  return null;
};

/** 팔로우·구독·구독 선물 버튼들이 묶인 액션 행 컨테이너와 정렬 기준 버튼을 계산한다. */
export const resolveButtonMountPoint = (
  followButton: HTMLButtonElement,
): { parent: HTMLElement; alignTarget: HTMLButtonElement | null } | null => {
  const scope = getChannelScope();
  const profileSection =
    followButton.closest('[class*="channel_profile"], [class*="_profile_"], [class*="_information_"], section') ??
    scope;
  const giftButton = findChannelGiftButton(profileSection);

  if (giftButton && scope) {
    const lca = findLowestCommonAncestor(followButton, giftButton, scope);
    if (lca && lca.querySelectorAll('button').length <= 8) {
      return { parent: lca, alignTarget: giftButton };
    }
  }

  const directParent = followButton.parentElement;
  if (!directParent) return null;

  if (directParent.querySelectorAll('button').length >= 2) {
    return { parent: directParent, alignTarget: giftButton ?? followButton };
  }

  // React 가 개별 버튼을 래퍼 div 로 감싼 경우, 형제 버튼들이 모인 상위 줄을 사용한다.
  const grandParent = directParent.parentElement;
  if (grandParent && grandParent.querySelectorAll('button').length >= 2) {
    return { parent: grandParent, alignTarget: giftButton ?? followButton };
  }

  return { parent: directParent, alignTarget: giftButton ?? followButton };
};

const clearHostAttributes = (): void => {
  document.querySelectorAll(`[${OFFLINE_LIVE_HOST_ATTR}]`).forEach(el => {
    el.removeAttribute(OFFLINE_LIVE_HOST_ATTR);
  });
};

export const removeOfflineLiveButton = (): void => {
  document.getElementById(OFFLINE_LIVE_BTN_ROW_ID)?.remove();
  document.getElementById(OFFLINE_LIVE_BTN_ID)?.remove();
  clearHostAttributes();
};

const alignRowUnderTarget = (row: HTMLElement, host: HTMLElement, targetButton: HTMLButtonElement | null): void => {
  if (!targetButton) {
    row.style.paddingRight = '';
    return;
  }

  const hostRect = host.getBoundingClientRect();
  const targetRect = targetButton.getBoundingClientRect();
  if (hostRect.width <= 0 || targetRect.width <= 0) {
    row.style.paddingRight = '';
    return;
  }

  const rightOffset = Math.round(hostRect.right - targetRect.right);
  row.style.paddingRight = rightOffset > 2 ? `${rightOffset}px` : '';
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

  const existingRow = document.getElementById(OFFLINE_LIVE_BTN_ROW_ID);
  const existingBtn = document.getElementById(OFFLINE_LIVE_BTN_ID);
  if (
    existingRow &&
    existingBtn instanceof HTMLAnchorElement &&
    existingBtn.dataset.channelId === channelId &&
    existingRow.contains(existingBtn) &&
    existingRow.parentElement === mountPoint.parent &&
    mountPoint.parent.lastElementChild === existingRow
  ) {
    mountPoint.parent.setAttribute(OFFLINE_LIVE_HOST_ATTR, 'true');
    alignRowUnderTarget(existingRow, mountPoint.parent, mountPoint.alignTarget);
    return;
  }

  removeOfflineLiveButton();
  ensureStyle();

  const row = document.createElement('div');
  row.id = OFFLINE_LIVE_BTN_ROW_ID;
  row.dataset.channelId = channelId;

  const button = createOfflineLiveButton(channelId);
  row.appendChild(button);

  mountPoint.parent.setAttribute(OFFLINE_LIVE_HOST_ATTR, 'true');
  mountPoint.parent.appendChild(row);
  alignRowUnderTarget(row, mountPoint.parent, mountPoint.alignTarget);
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
