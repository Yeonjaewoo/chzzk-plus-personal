/**
 * 외부 커뮤니티 등에 iframe 으로 삽입된 치지직 클립/임베드(`chzzk.naver.com/embed/*`, `iframe` 내부 `/clips/*`)에서
 * 볼륨·음소거 버튼 위 마우스 휠 음량 조절만 경량으로 활성화한다.
 * 일반 최상위 치지직 페이지(`content.tsx` 담당)와는 중복 실행되지 않도록 가드한다.
 */
import { WHEEL_VOLUME_TOOLTIP_ID, initWheelVolume, refreshWheelVolume } from './feature/wheelVolume';

const REFRESH_THROTTLE_MS = 250;

export const shouldRunEmbedWheel = (): boolean => {
  if (typeof window === 'undefined') return false;
  return window !== window.top || location.pathname.startsWith('/embed/');
};

export const startEmbedWheelLoader = (): (() => void) | null => {
  if (!shouldRunEmbedWheel()) return null;

  void initWheelVolume();
  refreshWheelVolume();

  let timer: number | null = null;
  let lastRefreshAt = 0;
  const scheduleRefresh = (): void => {
    const elapsed = Date.now() - lastRefreshAt;
    if (elapsed >= REFRESH_THROTTLE_MS) {
      lastRefreshAt = Date.now();
      refreshWheelVolume();
      return;
    }
    if (timer !== null) return;
    timer = window.setTimeout(() => {
      timer = null;
      lastRefreshAt = Date.now();
      refreshWheelVolume();
    }, REFRESH_THROTTLE_MS - elapsed);
  };

  const root = document.body || document.documentElement;
  const observer = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      const target = mutation.target;
      if (target instanceof Element && target.closest(`#${WHEEL_VOLUME_TOOLTIP_ID}`)) continue;
      scheduleRefresh();
      return;
    }
  });
  observer.observe(root, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };
};

startEmbedWheelLoader();
