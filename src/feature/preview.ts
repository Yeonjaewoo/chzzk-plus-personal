import Preview from '../components/video/Preview/Preview';

import { createReactElement, waitingElement } from '../utils/dom';

import { CHAT_NAME_COLOR, CHAT_TEXT_COLOR, FOLLOWING_REFRESH_ENABLE, PREVIEW_ENABLE } from '../constants/storage';
import { CHAT_NAME_COLOR_DEFAULT, CHAT_TEXT_COLOR_DEFAULT } from '../constants/color';
import { SIDEBAR } from '../constants/class';
import { findFollowingRefreshButton } from '../utils/sidebar';

const FOLLOWING_REFRESH_INTERVAL_MS = 30_000;

let refresher: number | undefined;
let refresherInitialized = false;

const syncFollowingRefresher = (enabled: boolean): void => {
  if (refresher !== undefined) {
    window.clearInterval(refresher);
    refresher = undefined;
  }

  if (!enabled) return;

  refresher = window.setInterval(() => {
    const $refreshBtn = findFollowingRefreshButton();
    $refreshBtn?.click();
  }, FOLLOWING_REFRESH_INTERVAL_MS);
};

/** 팔로잉 자동 새로고침 타이머 (30초 간격, 설정 변경 즉시 반영). */
const setupFollowingRefresher = (): void => {
  if (refresherInitialized) return;
  refresherInitialized = true;

  chrome.storage.local.get(FOLLOWING_REFRESH_ENABLE, res => {
    syncFollowingRefresher(Boolean(res[FOLLOWING_REFRESH_ENABLE]));
  });

  chrome.storage.onChanged.addListener(changes => {
    if (!(FOLLOWING_REFRESH_ENABLE in changes)) return;
    syncFollowingRefresher(Boolean(changes[FOLLOWING_REFRESH_ENABLE].newValue));
  });
};

export async function previewSetting(): Promise<void> {
  const $sidebar = await waitingElement(SIDEBAR);
  if (!$sidebar) return;

  // 사이드바 리빌드에도 매번 자가복구되어야 하는 기능들 (가드 밖)
  setupFollowingRefresher();

  // Feat: Preview 썸네일 (Preview 컴포넌트는 document 이벤트 위임이라 사이드바 교체에 견딘다) =========
  if (!document.getElementById('chzzk-plus-preview')) {
    const $preview = document.createElement('div');
    $preview.id = 'chzzk-plus-preview';
    document.body.appendChild($preview);

    chrome.storage.local.get(PREVIEW_ENABLE, res => {
      if (res[PREVIEW_ENABLE]) createReactElement($preview, Preview);
    });

    // 색상 기본값 보존: CSS 변수 적용/갱신은 earlyStyle.ts(document_start)가 담당.
    // 여기서는 저장된 값이 없을 때만 기본값을 storage 에 1회 보존(설정 UI 표시용).
    chrome.storage.local.get([CHAT_NAME_COLOR, CHAT_TEXT_COLOR], res => {
      if (!res[CHAT_NAME_COLOR]) chrome.storage.local.set({ [CHAT_NAME_COLOR]: CHAT_NAME_COLOR_DEFAULT });
      if (!res[CHAT_TEXT_COLOR]) chrome.storage.local.set({ [CHAT_TEXT_COLOR]: CHAT_TEXT_COLOR_DEFAULT });
    });
  }
}
