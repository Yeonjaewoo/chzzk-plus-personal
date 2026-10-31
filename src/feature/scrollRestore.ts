/**
 * 메인 화면 및 비(非)라이브 페이지 스크롤 복원.
 *
 * 치지직 라이브 시청 페이지(/live/...)는 뷰포트(100vh)를 꽉 채우도록
 * html, body, #layout-body 에 overflow: hidden / height: 100% 스타일이 적용된다.
 *
 * 치지직 자체의 PiP(또는 미니스크린)를 켠 상태로 메인화면(/)으로 이동할 때,
 * 백그라운드 영상 재생 유지를 위해 라이브 레이아웃이 완전히 언마운트되지 않아
 * 위 스타일이 해제되지 않는 경우가 있다.
 *
 * macOS 트랙패드는 overflow 속성을 엄격하게 판별하므로 overflow: hidden 이 남아있으면
 * 스크롤 제스처 자체가 먹통이 된다.
 *
 * 이 모듈은 비라이브 페이지 진입 시:
 * 1. html, body, #layout-body 의 잔류 overflow: hidden / height: 100% 인라인 스타일을 해제한다.
 * 2. data-czp-page="other" 속성과 전용 <style> 규칙으로 overflow-y: auto 를 강제 보장한다.
 */
import { LAYOUT_WRAP } from '../constants/class';
import { isLivePage } from '../utils/page';

const STYLE_ID = 'czp-scroll-restore-style';

let initialized = false;

export const ensureScrollRestoreStyle = (): void => {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    html[data-czp-page="other"],
    body[data-czp-page="other"],
    body[data-czp-page="other"] #${LAYOUT_WRAP} {
      overflow-y: auto !important;
      height: auto !important;
      max-height: none !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
};

export const refreshScrollRestore = (): void => {
  const isLive = isLivePage();
  const pageMode = isLive ? 'live' : 'other';

  if (document.documentElement.getAttribute('data-czp-page') !== pageMode) {
    document.documentElement.setAttribute('data-czp-page', pageMode);
  }
  if (document.body.getAttribute('data-czp-page') !== pageMode) {
    document.body.setAttribute('data-czp-page', pageMode);
  }

  if (!isLive) {
    // 비(非)라이브 페이지(메인 화면 등)에서 PiP 실행 후 남겨진 overflow: hidden 해제
    if (document.documentElement.style.overflow === 'hidden' || document.documentElement.style.overflowY === 'hidden') {
      document.documentElement.style.overflow = '';
      document.documentElement.style.overflowY = '';
    }
    if (document.body.style.overflow === 'hidden' || document.body.style.overflowY === 'hidden') {
      document.body.style.overflow = '';
      document.body.style.overflowY = '';
    }
    const layout = document.getElementById(LAYOUT_WRAP);
    if (layout) {
      if (layout.style.overflow === 'hidden' || layout.style.overflowY === 'hidden') {
        layout.style.overflow = '';
        layout.style.overflowY = '';
      }
      if (layout.style.height === '100%' || layout.style.height === '100vh') {
        layout.style.height = '';
      }
    }
  }

  ensureScrollRestoreStyle();
};

export const initScrollRestore = (): void => {
  if (initialized) return;
  initialized = true;

  ensureScrollRestoreStyle();
  refreshScrollRestore();
};
