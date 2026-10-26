import { PREFERRED_QUALITY, QUALITY_FIX_ENABLE } from '../constants/storage';
import { applyQualityPreference, clearQualityPreference } from '../utils/quality';

let initialized = false;
let settingsLoaded = false;
let enabled = false;
let preferredQuality: unknown = undefined;

const readSettings = (done?: () => void) => {
  chrome.storage.local.get([QUALITY_FIX_ENABLE, PREFERRED_QUALITY], res => {
    enabled = res[QUALITY_FIX_ENABLE] === true;
    preferredQuality = res[PREFERRED_QUALITY];
    settingsLoaded = true;
    done?.();
  });
};

/**
 * SPA 로 라이브/다시보기 페이지에 진입할 때 호출한다.
 * document_start 로더가 전체 새로고침을 담당하고, 이 함수는 URL 전환을 담당한다.
 */
export const syncQualityFix = () => {
  // 설정을 아직 읽지 못한 상태에서 호출되면 로더가 심은 값을 지울 수 있으므로 건너뛴다.
  if (!initialized || !settingsLoaded) return;
  if (enabled) applyQualityPreference(preferredQuality);
  else clearQualityPreference();
};

export const initQualityFix = () => {
  if (initialized) return;
  initialized = true;

  readSettings(syncQualityFix);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (!(QUALITY_FIX_ENABLE in changes) && !(PREFERRED_QUALITY in changes)) return;
    readSettings(syncQualityFix);
  });
};
