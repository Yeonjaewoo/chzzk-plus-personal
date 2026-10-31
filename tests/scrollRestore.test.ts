import { beforeEach, describe, expect, it } from 'vitest';
import {
  ensureScrollRestoreStyle,
  initScrollRestore,
  refreshScrollRestore,
} from '../src/feature/scrollRestore';

describe('Scroll Restore (PiP 전환 및 메인 화면 스크롤 복원)', () => {
  beforeEach(() => {
    document.documentElement.removeAttribute('data-czp-page');
    document.documentElement.style.overflow = '';
    document.body.removeAttribute('data-czp-page');
    document.body.style.overflow = '';
    document.body.innerHTML = '';
  });

  it('전용 스타일 태그를 주입하고 data-czp-page="other" 규칙을 정의한다', () => {
    ensureScrollRestoreStyle();

    const style = document.getElementById('czp-scroll-restore-style') as HTMLStyleElement | null;
    expect(style).not.toBeNull();
    expect(style?.textContent).toContain('body[data-czp-page="other"]');
    expect(style?.textContent).toContain('overflow-y: auto !important');
  });

  it('initScrollRestore 호출 시 스타일 주입 및 스크롤 복원을 초기화한다', () => {
    initScrollRestore();

    expect(document.getElementById('czp-scroll-restore-style')).not.toBeNull();
    expect(document.documentElement.getAttribute('data-czp-page')).toBe('other');
  });

  it('비라이브 페이지에서 html, body 에 data-czp-page="other" 를 부여하고 잔류 overflow: hidden 을 해제한다', () => {
    // 치지직 라이브에서 남겨진 inline style 모사
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const layout = document.createElement('div');
    layout.id = 'layout-body';
    layout.style.overflow = 'hidden';
    layout.style.height = '100vh';
    document.body.appendChild(layout);

    // document.URL 기본값은 about:blank (라이브 아님)
    refreshScrollRestore();

    expect(document.documentElement.getAttribute('data-czp-page')).toBe('other');
    expect(document.body.getAttribute('data-czp-page')).toBe('other');
    expect(document.documentElement.style.overflow).toBe('');
    expect(document.body.style.overflow).toBe('');
    expect(layout.style.overflow).toBe('');
    expect(layout.style.height).toBe('');
  });
});
