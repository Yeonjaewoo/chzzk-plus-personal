/**
 * 시작 화질 고정 — document_start 로더.
 *
 * 치지직 플레이어는 페이지의 localStorage `live-player-video-track` 을 읽어
 * 시작 화질을 결정한다. 다만 품질 목록 클릭은 페이지가 `event.isTrusted` 로
 * 막고 있어 확장 프로그램이 DOM 클릭으로 화질을 바꿀 수 없다.
 *
 * 그래서 플레이어가 초기화되기 전에 원하는 화질을 저장해 둔다.
 * 이 스크립트는 chrome.storage 만 읽고, 페이지 저장소에 값만 심는다.
 */
import { PREFERRED_QUALITY, QUALITY_FIX_ENABLE } from './constants/storage';
import { applyQualityPreference, clearQualityPreference } from './utils/quality';

const sync = () => {
  chrome.storage.local.get([QUALITY_FIX_ENABLE, PREFERRED_QUALITY], res => {
    if (res[QUALITY_FIX_ENABLE] === true) {
      applyQualityPreference(res[PREFERRED_QUALITY]);
    } else {
      // 기능을 끄면 우리가 심었던 값만 걷어내고 사용자의 원래 선택을 복원한다.
      clearQualityPreference();
    }
  });
};

sync();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (QUALITY_FIX_ENABLE in changes || PREFERRED_QUALITY in changes) sync();
});
