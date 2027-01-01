/**
 * 팔로잉 목록 정리.
 *
 * - 자동 펼치기: 팔로잉 목록의 '더보기'를 한 번 눌러 전체 채널을 표시한다.
 * - 오프라인 숨기기: 방송 중이 아닌 채널 항목에 data 속성을 붙여 CSS 로 숨긴다.
 *
 * 치지직은 자동 새로고침·SPA 전환 때 사이드바를 통째로 다시 그리므로 사이드바 자체를
 * MutationObserver 로 관찰한다. 속성 변경으로 옵저버가 다시 돌지 않도록 childList 만 본다.
 * 사이드바 엘리먼트가 교체되면 content.tsx 재조정 경로(refreshFollowingList)에서 다시 붙인다.
 */
import { SIDEBAR } from '../constants/class';
import { FOLLOWING_AUTO_EXPAND, FOLLOWING_HIDE_OFFLINE } from '../constants/storage';
import { waitingElement } from '../utils/dom';
import {
  findFollowingMoreButton,
  findFollowingNav,
  getFollowingChannelItems,
  isFollowingItemLive,
} from '../utils/sidebar';

export const FOLLOWING_OFFLINE_ATTR = 'data-czp-offline';
const STYLE_ID = 'czp-following-style';
const APPLY_DEBOUNCE = 50;
const EXPAND_COOLDOWN_MS = 1500;

interface NavExpandState {
  clickedAt: number;
  itemCountBefore: number;
  peakItemCount: number;
}

export interface FollowingListOptions {
  autoExpand: boolean;
  hideOffline: boolean;
}

let initialized = false;
let settingsReady = false;
let options: FollowingListOptions = { autoExpand: true, hideOffline: true };
let observedSidebar: HTMLElement | null = null;
let observer: MutationObserver | null = null;
let applyTimer: number | undefined;

// 이미 펼친 '더보기' 버튼과 nav 별 확장 상태.
// - 같은 버튼 노드는 다시 누르지 않는다(수동 접기 존중).
// - React 가 버튼 노드를 갈아끼우더라도 같은 nav 에 연속 클릭(펼침↔접힘 반복)이 나지 않게 쿨다운·성공 여부를 검증한다.
const expandedMoreButtons = new WeakSet<Element>();
const navExpandState = new WeakMap<Element, NavExpandState>();

const ensureStyle = (): void => {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `#sidebar li[${FOLLOWING_OFFLINE_ATTR}="true"] { display: none !important; }`;
  (document.head || document.documentElement).appendChild(style);
};

const clearOfflineMarkers = (): void => {
  document.querySelectorAll<HTMLElement>(`${SIDEBAR} li[${FOLLOWING_OFFLINE_ATTR}]`).forEach(li => {
    li.removeAttribute(FOLLOWING_OFFLINE_ATTR);
  });
};

const syncNavPeakCount = (followingNav: HTMLElement, currentCount: number): NavExpandState | undefined => {
  const prev = navExpandState.get(followingNav);
  if (prev && currentCount > prev.peakItemCount) {
    prev.peakItemCount = currentCount;
  }
  return prev;
};

const expandFollowing = (): void => {
  const followingNav = findFollowingNav();
  if (!followingNav) return;

  const currentCount = getFollowingChannelItems(followingNav).length;
  const prev = syncNavPeakCount(followingNav, currentCount);

  const moreButton = findFollowingMoreButton();
  if (!moreButton || expandedMoreButtons.has(moreButton)) return;
  if (moreButton.getAttribute('aria-expanded') === 'true') return;

  const now = Date.now();
  if (prev) {
    if (now - prev.clickedAt < EXPAND_COOLDOWN_MS) return;

    const didExpand = prev.peakItemCount > prev.itemCountBefore;
    const wasReset = didExpand && currentCount < prev.peakItemCount;
    // 이전 클릭으로 항목이 늘지 않았거나 아직 펼쳐진 상태면 같은 nav 에서 다시 누르지 않는다.
    if (!wasReset) return;
  }

  expandedMoreButtons.add(moreButton);
  navExpandState.set(followingNav, {
    clickedAt: now,
    itemCountBefore: currentCount,
    peakItemCount: currentCount,
  });
  moreButton.click();
};

const hideOfflineChannels = (): void => {
  const followingNav = findFollowingNav();
  if (!followingNav) return;

  for (const li of getFollowingChannelItems(followingNav)) {
    if (isFollowingItemLive(li)) {
      if (li.hasAttribute(FOLLOWING_OFFLINE_ATTR)) li.removeAttribute(FOLLOWING_OFFLINE_ATTR);
      continue;
    }

    if (li.getAttribute(FOLLOWING_OFFLINE_ATTR) !== 'true') {
      li.setAttribute(FOLLOWING_OFFLINE_ATTR, 'true');
    }
  }
};

/** 현재 사이드바 DOM 에 설정을 한 번 적용한다. 중복 호출해도 안전하다. */
export const applyFollowingListOptions = (next: FollowingListOptions): void => {
  options = next;

  if (next.hideOffline) {
    ensureStyle();
  } else {
    clearOfflineMarkers();
  }

  if (next.autoExpand) expandFollowing();
  if (next.hideOffline) hideOfflineChannels();
};

const applyNow = (): void => {
  // 저장값을 읽기 전에는 기본값으로 먼저 숨겼다가 되돌리는 깜빡임을 만들지 않는다.
  if (!settingsReady) return;
  applyFollowingListOptions(options);
};

const scheduleApply = (): void => {
  if (applyTimer !== undefined) return;

  applyTimer = window.setTimeout(() => {
    applyTimer = undefined;
    applyNow();
  }, APPLY_DEBOUNCE);
};

const observeSidebar = (sidebar: HTMLElement): void => {
  if (observedSidebar === sidebar && observer) return;

  observer?.disconnect();
  observedSidebar = sidebar;
  observer = new MutationObserver(scheduleApply);
  observer.observe(sidebar, { childList: true, subtree: true });
};

/** 사이드바가 다시 그려졌을 때 content.tsx 재조정 경로에서 호출한다. */
export const refreshFollowingList = (): void => {
  const sidebar = document.querySelector<HTMLElement>(SIDEBAR);
  if (!sidebar) return;

  observeSidebar(sidebar);
  applyNow();
};

const readBoolean = (value: unknown, fallback: boolean): boolean => {
  return typeof value === 'boolean' ? value : fallback;
};

export async function initFollowingList(): Promise<void> {
  if (initialized) return;
  initialized = true;

  chrome.storage.local.get([FOLLOWING_AUTO_EXPAND, FOLLOWING_HIDE_OFFLINE], result => {
    options = {
      autoExpand: readBoolean(result[FOLLOWING_AUTO_EXPAND], true),
      hideOffline: readBoolean(result[FOLLOWING_HIDE_OFFLINE], true),
    };
    settingsReady = true;
    applyNow();
  });

  chrome.storage.onChanged.addListener(changes => {
    const autoExpandChanged = FOLLOWING_AUTO_EXPAND in changes;
    const hideOfflineChanged = FOLLOWING_HIDE_OFFLINE in changes;
    if (!autoExpandChanged && !hideOfflineChanged) return;

    applyFollowingListOptions({
      autoExpand: autoExpandChanged ? readBoolean(changes[FOLLOWING_AUTO_EXPAND].newValue, true) : options.autoExpand,
      hideOffline: hideOfflineChanged
        ? readBoolean(changes[FOLLOWING_HIDE_OFFLINE].newValue, true)
        : options.hideOffline,
    });
  });

  const sidebar = await waitingElement(SIDEBAR, 30000);
  if (!sidebar) return;

  observeSidebar(sidebar);
  applyNow();
}
