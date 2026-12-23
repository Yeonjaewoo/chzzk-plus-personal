import { editLivePage } from './page/live';
import { editVideoPage } from './page/video';
import { editGlobalPage } from './page/global';

import { LAYOUT_WRAP } from './constants/class';
import { CONTENT_READY_MESSAGE } from './constants/update';
import { editLiveListPage } from './page/lives';
import { editCategoryPage } from './page/category';
import { editChannelPage } from './page/channel';
import { waitingElement } from './utils/dom';
import { initVideoFilter } from './feature/videoFilter';
import { initLiveNewTab } from './feature/liveNewTab';
import { initFollowNotify } from './feature/followNotify';
import { initTabViewerCount } from './feature/tabViewerCount';
import { initPowerCollect } from './feature/powerCollect';
import { initLayoutCustom } from './feature/layoutCustom';
import { initChatTimestamp } from './feature/chatTimestamp';
import { initChatEmojiSearch } from './feature/chatEmojiSearch';
import { initCheezeRankingRemover } from './feature/cheezeRankingRemover';
import { initChatBadgeRemover } from './feature/chatBadgeRemover';
import { initChatColor } from './feature/chatColor';
import { initQualityFix, syncQualityFix } from './feature/qualityFix';
import { initFollowingList } from './feature/followingList';
import { initWheelVolume } from './feature/wheelVolume';
import { initLayoutCleanup } from './feature/layoutCleanup';
import { initChatCollector } from './feature/chatCollector';
import { initBlindRestore } from './feature/blindRestore';
import { initScrollRestore, refreshScrollRestore } from './feature/scrollRestore';
import { initMultiview, onMultiviewRouteChange } from './feature/multiview';
import {
  initOfflineLiveButton,
  OFFLINE_LIVE_BTN_ID,
  OFFLINE_LIVE_BTN_ROW_ID,
  refreshOfflineLiveButton,
} from './feature/offlineLiveButton';

/**
 * MAIN world(페이지 컨텍스트)에서 동작하는 inject.js 를 주입한다.
 * content script(ISOLATED world)는 React 내부(__reactFiber$ 등)에 접근할 수 없으므로,
 * fiber 를 읽어 data-czp-* 속성을 찍어주는 스크립트를 페이지에 직접 삽입한다.
 */
const injectMainWorldScript = () => {
  try {
    const script = document.createElement('script');
    script.src = chrome.runtime.getURL('inject.js');
    script.onload = () => script.remove();
    (document.head || document.documentElement).appendChild(script);
  } catch {
    // 주입 실패해도 클래스 기반 폴백으로 동작하므로 무시
  }
};

const applyPageEdits = () => {
  editGlobalPage();
  editLivePage();
  editLiveListPage();
  editCategoryPage();
  editVideoPage();
  editChannelPage();
};

/**
 * 새 빌드가 적용된 뒤 사용자가 치지직 탭을 새로고침하면 실행 중인 확장의
 * 업데이트 배지를 지운다. 서비스 워커가 재시작 중이면 한 번 더 시도한다.
 */
const notifyContentReady = () => {
  try {
    chrome.runtime.sendMessage({ type: CONTENT_READY_MESSAGE }, () => {
      try {
        void chrome.runtime.lastError;
      } catch {
        // 확장 컨텍스트가 이미 무효화된 경우
      }
    });
  } catch {
    // 자동 업데이트 직후에는 컨텍스트가 사라져 있을 수 있다.
  }
};

/**
 * 재조정(reconcile): "이유 불문, 우리 UI 가 사라졌으면 다시 붙인다".
 *
 * 치지직은 넓은 화면 / 전체 화면 / 채팅 끄기 등으로 URL 변경 없이 DOM 을 통째로 재구성한다.
 * 그때마다 우리가 주입한 버튼/프리뷰가 함께 제거되므로, 다시 그려질 때 재부착해야 한다.
 * applyPageEdits 는 각 feature 가 idempotent(중복 생성 가드) 하므로 몇 번을 불러도 안전하다.
 *
 * 단, 호출 폭주를 막기 위해 throttle 한다. (구조 변경이 한꺼번에 쏟아져도 묶어서 1회 처리)
 */
const RECONCILE_THROTTLE = 250;
let lastReconcileAt = 0;
let reconcileTimer: number | null = null;
let lastRouteUrl = location.href;

const handleRouteChange = () => {
  if (location.href === lastRouteUrl) return;
  lastRouteUrl = location.href;
  // 새 페이지 플레이어가 초기화되기 전에 시작 화질 저장값을 갱신한다.
  syncQualityFix();
  // 비라이브 페이지 진입 시 스크롤 잠금 즉시 해제
  refreshScrollRestore();
  // 비라이브 이동 또는 다른 채널 수동 이동 시 멀티뷰 정리
  onMultiviewRouteChange();
  // 채널 홈이 아닌 페이지로 이동 시 오프라인 방송창 버튼 즉시 제거
  refreshOfflineLiveButton();
  // 새 페이지 DOM 은 시간차로 그려지지만, self-healing 옵저버가 등장하는 대로 잡아준다.
  scheduleReconcile();
};

const reconcile = () => {
  lastReconcileAt = Date.now();
  handleRouteChange();
  applyPageEdits();
};

const scheduleReconcile = () => {
  const elapsed = Date.now() - lastReconcileAt;
  if (elapsed >= RECONCILE_THROTTLE) {
    reconcile();
  } else if (reconcileTimer === null) {
    reconcileTimer = window.setTimeout(() => {
      reconcileTimer = null;
      reconcile();
    }, RECONCILE_THROTTLE - elapsed);
  }
};

const isIgnoredMutationTarget = (target: Node): boolean => {
  if (!(target instanceof Element)) return false;
  if (target.closest('[role="log"]')) return true;
  if (target.closest('[class*="_ranking_"], [class*="ranking"]')) return true;
  return Boolean(
    target.closest(
      [
        '#czp-global',
        '#chzzk-plus-preview',
        '#chzzk-plus-live-chattools',
        '#chzzk-plus-fast-btns',
        '#chzzk-plus-pip-btn',
        '#chzzk-plus-compr-btns',
        '#chzzk-plus-record-btns',
        '#chzzk-plus-capture-btns',
        '#chzzk-plus-screen-guard',
        '#chzzk-plus-favorite-btn',
        '#czp-notice-item',
        '#czp-notice-panel',
        '#czp-collector-panel',
        '#czp-collector-header-btn-wrap',
        '.czp-collector-panel',
        '#czp-mv-toggle-btn',
        `#${OFFLINE_LIVE_BTN_ROW_ID}`,
        `#${OFFLINE_LIVE_BTN_ID}`,
        '.czp-mv-cell',
        '.czp-mv-empty',
        '.czp-mv-toolbar',
        '.czp-mv-search',
        '.czp-mv-swap-cover',
      ].join(','),
    ),
  );
};

function installDocumentLayoutObserver() {
  const observer = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      if (isIgnoredMutationTarget(mutation.target)) continue;
      scheduleReconcile();
      return;
    }
  });

  observer.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'],
  });
}

const installRouteChangeObserver = () => {
  // 치지직은 React Router(history API) 로 페이지를 전환하므로 pushState/replaceState 후킹과
  // 크로미움 Navigation API(MAIN world SPA 전환 포함)로 내비게이션을 잡는다.
  const originalPushState = history.pushState;
  history.pushState = function (...args: Parameters<History['pushState']>) {
    const result = originalPushState.apply(this, args);
    window.setTimeout(handleRouteChange, 0);
    return result;
  };

  const originalReplaceState = history.replaceState;
  history.replaceState = function (...args: Parameters<History['replaceState']>) {
    const result = originalReplaceState.apply(this, args);
    window.setTimeout(handleRouteChange, 0);
    return result;
  };

  const navApi = (window as unknown as { navigation?: EventTarget }).navigation;
  navApi?.addEventListener('navigatesuccess', handleRouteChange);
  window.addEventListener('popstate', handleRouteChange);
  window.addEventListener('hashchange', handleRouteChange);
};

/**
 * self-healing 옵저버: $layout 하위에서 노드가 추가/제거될 때마다 재조정을 예약한다.
 * 이것이 넓은화면/전체화면/채팅끄기처럼 URL 없이 일어나는 DOM 재구성에 대한 핵심 대응이다.
 *
 * 채팅 메시지 스트림([role="log"]) 내부 변경은 초당 수십 건이라 무시한다.
 * (우리 UI 마운트 지점은 헤더 툴바/사이드바/플레이어/채팅 도구 등 로그 바깥에 있다)
 */
function installSelfHealingObserver($layout: HTMLElement) {
  const observer = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      const target = mutation.target;
      if (isIgnoredMutationTarget(target)) continue;
      scheduleReconcile();
      return;
    }
  });

  observer.observe($layout, { childList: true, subtree: true });
}

/**
 * $layout 직계 자식의 style 속성 변경 감지.
 * [T] 키로 live 방송 탭이 전환될 때 등을 잡기 위함 (좁은 범위만 관찰).
 */
function installChildStyleObserver($layout: HTMLElement) {
  const childStyleObserver = new MutationObserver(mutationsList => {
    for (const mutation of mutationsList) {
      if (mutation.type === 'attributes' && mutation.target.parentElement === $layout) {
        scheduleReconcile();
        break;
      }
    }
  });

  childStyleObserver.observe($layout, {
    attributes: true,
    attributeFilter: ['style'],
    subtree: true,
  });
}

// 진입점: 레이아웃이 그려질 때까지 기다린 뒤(폴링 대신 MutationObserver 기반) 기능을 주입한다.
(async () => {
  if (location.pathname.startsWith('/embed/')) return;
  injectMainWorldScript();
  initQualityFix();
  initVideoFilter();
  initLiveNewTab();
  initFollowNotify();
  initTabViewerCount();
  initPowerCollect();
  initCheezeRankingRemover();
  initChatBadgeRemover();
  initChatColor();
  initLayoutCustom();
  initChatTimestamp();
  initChatEmojiSearch();
  initFollowingList();
  initWheelVolume();
  initLayoutCleanup();
  initChatCollector();
  initBlindRestore();
  initScrollRestore();
  initMultiview();
  initOfflineLiveButton();
  installRouteChangeObserver();
  installDocumentLayoutObserver();
  notifyContentReady();
  window.setTimeout(notifyContentReady, 2000);

  const $layout = await waitingElement(`#${LAYOUT_WRAP}`, 30000);
  if (!$layout) return;

  applyPageEdits();
  installSelfHealingObserver($layout);
  installChildStyleObserver($layout);
})();
