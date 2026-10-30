/**
 * 화면 정리.
 *
 * - 사이드바 섹션 제목에 포함된 키워드로 섹션을 숨긴다.
 * - 사이드바 상단 메뉴 / 헤더 주제 탭 / 스튜디오·치즈·치트키 버튼을 숨긴다.
 * - 홈 화면의 개인화 추천 섹션을 제목으로 찾아 숨긴다.
 * - 알림 버튼 오른쪽에 공지사항 아이콘을 추가하고, 최근 공지를 드롭다운으로 보여준다.
 *
 * 치지직은 SPA 전환과 자동 새로고침 때 DOM 을 다시 그린다. 이 모듈은 content.tsx 의
 * 재조정 경로에서 매번 호출되어도 안전하도록, 마커를 지우고 다시 계산하는 방식으로 동작한다.
 * 숨김 표시는 class/style 이 아닌 data 속성이라 content.tsx 의 MutationObserver 가
 * 우리 변경 때문에 다시 돌지 않는다.
 */
import {
  CHZZK_NOTICE_API_URL,
  CHZZK_NOTICE_PAGE_URL,
  LAYOUT_HEADER_TAB_OPTIONS,
  LAYOUT_HOME_DEFAULT_RECOMMEND_IMAGE,
  LAYOUT_HOME_HIDDEN_SECTION_TITLE_PATTERN,
  LAYOUT_HOME_HIDDEN_SECTION_TITLES,
  LAYOUT_MENU_OPTIONS,
  type LayoutHeaderTabKey,
  type LayoutMenuKey,
} from '../constants/layout';
import {
  DEFAULT_LAYOUT_CLEANUP_SETTINGS,
  LAYOUT_CLEANUP_STORAGE_KEYS,
  getActiveLayoutKeywords,
  matchesLayoutKeyword,
  normalizeLayoutCleanupSettings,
  normalizeLayoutText,
  type LayoutCleanupSettings,
} from '../utils/layoutCleanup';
import { parseNoticeResponse, type ChzzkNotice } from '../utils/notice';
import { findHeaderToolbar } from '../utils/header';
import { getSidebarNavTitle, getSidebarNavs } from '../utils/sidebar';

export const LAYOUT_CLEANUP_STYLE_ID = 'czp-layout-cleanup-style';
export const LAYOUT_HIDDEN_ATTR = 'data-czp-layout-hidden';
export const NOTICE_ITEM_ID = 'czp-notice-item';
export const NOTICE_BUTTON_ID = 'czp-notice-button';
export const NOTICE_PANEL_ID = 'czp-notice-panel';

const NOTICE_CACHE_TTL = 5 * 60 * 1000;
const CHEATKEY_URL = 'https://game.naver.com/profile#cheat_key';
const CHEESE_URL = 'https://game.naver.com/profile#cash';
const STUDIO_LINK_SELECTOR = '#header a[href^="https://studio.chzzk.naver.com/"]';
const HOME_SECTION_ROOT_SELECTORS = ['#layout-body', 'main'] as const;
const HOME_HIDDEN_SECTION_TITLE_KEYS = new Set(
  LAYOUT_HOME_HIDDEN_SECTION_TITLES.map(title => normalizeLayoutText(title)),
);

const MEGAPHONE_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
  <path d="M6.2 12.1v3.8c0 .9.7 1.6 1.6 1.6h2.3l5.4 3.7c.9.6 2.1 0 2.1-1.1V5.9c0-1.1-1.2-1.7-2.1-1.1l-5.4 3.7H7.8c-.9 0-1.6.7-1.6 1.6Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="m9.9 17.5 1.3 5.1c.1.6.7 1 1.3 1h.7c.8 0 1.4-.8 1.2-1.5l-1.2-4.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M21.1 10.6c1.1.9 1.8 2.1 1.8 3.4s-.7 2.5-1.8 3.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
</svg>`;

const STYLE_TEXT = `
[${LAYOUT_HIDDEN_ATTR}="true"] {
  display: none !important;
}

#${NOTICE_ITEM_ID} {
  display: flex;
  align-items: center;
}

#${NOTICE_BUTTON_ID} {
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  display: grid;
  place-items: center;
  cursor: pointer;
}

#${NOTICE_BUTTON_ID}:hover,
#${NOTICE_BUTTON_ID}[data-czp-open="true"] {
  background: rgba(255, 255, 255, 0.1);
}

#${NOTICE_PANEL_ID} {
  position: fixed;
  z-index: 2147483000;
  width: 360px;
  max-width: calc(100vw - 16px);
  max-height: min(520px, calc(100vh - 80px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;
  border: 1px solid var(--color-border-04-transparent40, rgba(255, 255, 255, 0.12));
  border-radius: 12px;
  background: var(--sem-color-surface-neutral-weaker-static, #1c1d1f);
  color: var(--color-content-01, #fff);
  box-shadow: 0 12px 32px var(--color-shadow-layer06-01, rgba(0, 0, 0, 0.7));
  font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Segoe UI", "Malgun Gothic",
    "맑은 고딕", helvetica, Roboto, Arial, sans-serif;
  font-size: 13px;
  letter-spacing: normal;
  opacity: 0;
  visibility: hidden;
  transform: translateY(-4px);
  pointer-events: none;
  transition: opacity 0.12s ease, transform 0.12s ease, visibility 0.12s;
}

#${NOTICE_PANEL_ID}[data-czp-open="true"] {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
  pointer-events: auto;
}

#${NOTICE_PANEL_ID} .czp-notice-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px 10px;
}

#${NOTICE_PANEL_ID} .czp-notice-heading {
  font-size: 15px;
  font-weight: 700;
}

#${NOTICE_PANEL_ID} .czp-notice-all,
#${NOTICE_PANEL_ID} .czp-notice-footer a {
  color: var(--ref-color-brand-30, #76d1ab);
  font-size: 12px;
  text-decoration: none;
}

#${NOTICE_PANEL_ID} .czp-notice-all:hover,
#${NOTICE_PANEL_ID} .czp-notice-footer a:hover {
  text-decoration: underline;
}

#${NOTICE_PANEL_ID} .czp-notice-list {
  list-style: none;
  margin: 0;
  padding: 0 8px 8px;
  overflow-y: auto;
}

#${NOTICE_PANEL_ID} .czp-notice-link {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px 8px;
  border-radius: 8px;
  color: inherit;
  text-decoration: none;
}

#${NOTICE_PANEL_ID} .czp-notice-link:hover {
  background: rgba(255, 255, 255, 0.06);
}

#${NOTICE_PANEL_ID} .czp-notice-link-title {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-height: 1.4;
}

#${NOTICE_PANEL_ID} .czp-notice-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--color-content-02, #dfe2ea);
  font-size: 11px;
  opacity: 0.8;
}

#${NOTICE_PANEL_ID} .czp-notice-badge {
  padding: 1px 5px;
  border-radius: 999px;
  background: rgba(0, 255, 163, 0.16);
  color: var(--ref-color-brand-30, #76d1ab);
  font-size: 10px;
  font-weight: 700;
  line-height: 1.4;
}

#${NOTICE_PANEL_ID} .czp-notice-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 26px 16px;
  color: var(--color-content-02, #dfe2ea);
  text-align: center;
}

#${NOTICE_PANEL_ID} .czp-notice-retry {
  padding: 4px 10px;
  border: 1px solid var(--color-border-04-transparent40, rgba(255, 255, 255, 0.16));
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

#${NOTICE_PANEL_ID} .czp-notice-retry:hover {
  background: rgba(255, 255, 255, 0.08);
}

#${NOTICE_PANEL_ID} .czp-notice-footer {
  padding: 10px 16px;
  border-top: 1px solid var(--color-border-04-transparent40, rgba(255, 255, 255, 0.1));
  text-align: center;
}

@media (prefers-reduced-motion: reduce) {
  #${NOTICE_PANEL_ID} {
    transition: none;
  }
}`;

let initialized = false;
let settingsReady = false;
let settings: LayoutCleanupSettings = { ...DEFAULT_LAYOUT_CLEANUP_SETTINGS };
let noticeWrapper: HTMLElement | null = null;
let noticeButton: HTMLButtonElement | null = null;
let noticePanel: HTMLElement | null = null;
let noticeOpen = false;
let noticeCache: { at: number; items: ChzzkNotice[] } | null = null;
let noticeRequest: Promise<ChzzkNotice[]> | null = null;
let noticeLoadToken = 0;

const ensureStyle = (): void => {
  if (document.getElementById(LAYOUT_CLEANUP_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = LAYOUT_CLEANUP_STYLE_ID;
  style.textContent = STYLE_TEXT;
  (document.head || document.documentElement).appendChild(style);
};

const clearHiddenMarks = (): void => {
  document.querySelectorAll<HTMLElement>(`[${LAYOUT_HIDDEN_ATTR}="true"]`).forEach(element => {
    element.removeAttribute(LAYOUT_HIDDEN_ATTR);
  });
};

const hideElement = (element: Element | null): void => {
  if (element) element.setAttribute(LAYOUT_HIDDEN_ATTR, 'true');
};

const getPathname = (href: string): string => {
  try {
    const pathname = new URL(href, location.origin).pathname;
    return pathname.replace(/\/+$/, '') || '/';
  } catch {
    return '';
  }
};

const applySidebarSectionFilter = (keywords: string[]): void => {
  if (keywords.length === 0) return;

  for (const nav of getSidebarNavs()) {
    const title = getSidebarNavTitle(nav);
    if (!title) continue;
    if (keywords.some(keyword => matchesLayoutKeyword(title, keyword))) {
      hideElement(nav);
    }
  }
};

const applySidebarMenuHiding = (hiddenMenus: LayoutMenuKey[]): void => {
  if (hiddenMenus.length === 0) return;

  const topMenu = getSidebarNavs()[0];
  if (!topMenu) return;

  const hidden = new Set(hiddenMenus);
  for (const option of LAYOUT_MENU_OPTIONS) {
    if (!hidden.has(option.key)) continue;

    const anchor = Array.from(topMenu.querySelectorAll<HTMLAnchorElement>('a[href]')).find(candidate => {
      return getPathname(candidate.getAttribute('href') ?? '') === option.path;
    });
    if (anchor) hideElement(anchor.closest('li') ?? anchor.parentElement);
  }
};

const applyHeaderTabHiding = (hiddenTabs: LayoutHeaderTabKey[]): void => {
  if (hiddenTabs.length === 0) return;

  const topicNav = document.querySelector<HTMLElement>('#header nav[aria-label="주제 탭"]');
  if (!topicNav) return;

  const hidden = new Set(hiddenTabs);
  for (const option of LAYOUT_HEADER_TAB_OPTIONS) {
    if (!hidden.has(option.key)) continue;

    const prefix = option.pathPrefix.replace(/\/+$/, '');
    const anchor = Array.from(topicNav.querySelectorAll<HTMLAnchorElement>('a[href]')).find(candidate => {
      return getPathname(candidate.getAttribute('href') ?? '').startsWith(prefix);
    });
    if (anchor) hideElement(anchor.closest('li') ?? anchor.parentElement);
  }

  if (LAYOUT_HEADER_TAB_OPTIONS.every(option => hidden.has(option.key))) {
    hideElement(topicNav);
  }
};

const findDirectLinkWrappers = (href: string): HTMLElement[] => {
  return Array.from(document.querySelectorAll<HTMLElement>('#header div')).filter(wrapper => {
    return Array.from(wrapper.children).some(child => {
      return child instanceof HTMLAnchorElement && child.getAttribute('href') === href;
    });
  });
};

const hasDirectButton = (element: Element): boolean => {
  return Array.from(element.children).some(child => child.tagName === 'BUTTON');
};

const findNotificationWrapper = (): HTMLElement | null => {
  // 치트키 버튼 앞쪽에서 가장 가까운 버튼 감싸개가 알림 버튼이다.
  // 우리가 삽입한 공지 아이콘은 건너뛴다.
  const cheatkey = findDirectLinkWrappers(CHEATKEY_URL)[0];
  let candidate = cheatkey?.previousElementSibling;
  while (candidate) {
    if (candidate instanceof HTMLElement && candidate.id !== NOTICE_ITEM_ID && hasDirectButton(candidate)) {
      return candidate;
    }
    candidate = candidate.previousElementSibling;
  }

  // 구조가 바뀌어도 바로 다음 형제에 치트키 링크가 있는 버튼 감싸개를 찾는다.
  for (const wrapper of document.querySelectorAll<HTMLElement>('#header div')) {
    if (wrapper.id === NOTICE_ITEM_ID || !hasDirectButton(wrapper)) continue;
    const next = wrapper.nextElementSibling;
    if (next?.querySelector(`a[href="${CHEATKEY_URL}"]`)) return wrapper;
  }

  return null;
};

const hideStudioButton = (): void => {
  document.querySelectorAll<HTMLAnchorElement>(STUDIO_LINK_SELECTOR).forEach(anchor => {
    const wrapper = anchor.closest('div');
    // 스튜디오 링크만 들어 있는 감싸개면 감싸개째 숨겨 여백을 남기지 않는다.
    const onlyStudio = wrapper && wrapper.querySelectorAll('a, button').length <= 1;
    hideElement(onlyStudio ? wrapper : anchor);
  });
};

const applyHeaderButtonHiding = (current: LayoutCleanupSettings): void => {
  if (current.hideStudio) hideStudioButton();

  if (current.hideCheese) {
    findDirectLinkWrappers(CHEESE_URL).forEach(element => hideElement(element));
  }

  if (current.hideCheatkey) {
    findDirectLinkWrappers(CHEATKEY_URL).forEach(element => hideElement(element));
  }
};

const isHomeRootPath = (): boolean => {
  const pathname = location.pathname.replace(/\/+$/, '') || '/';
  return pathname === '/';
};

const getHomeSectionRoot = (): ParentNode | null => {
  for (const selector of HOME_SECTION_ROOT_SELECTORS) {
    const root = document.querySelector<HTMLElement>(selector);
    if (root) return root;
  }
  return null;
};

const getSectionHeadingTexts = (section: Element): string[] => {
  const labels: string[] = [];

  // 표준 홈 섹션은 section > div(header) > strong(title) 구조다.
  for (const child of Array.from(section.children)) {
    if (!(child instanceof HTMLElement) || child.tagName !== 'DIV') continue;

    for (const heading of Array.from(child.children)) {
      if (!['STRONG', 'H1', 'H2', 'H3'].includes(heading.tagName)) continue;
      const text = heading.textContent?.replace(/\s+/g, ' ').trim();
      if (text) labels.push(text);
    }
  }

  return labels;
};

const getSectionFallbackTitle = (section: Element): string => {
  // 일부 추천 슬롯은 제목이 header 바로 아래가 아니라 한 단계 더 들어가 있다.
  // 카드 제목과 헷갈리지 않도록 문서 순서상 첫 제목 요소만 후보로 쓴다.
  const heading = section.querySelector('strong, h1, h2, h3, h4');
  return heading?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
};

const getSectionAriaLabel = (section: Element): string => {
  return section.getAttribute('aria-label')?.replace(/\s+/g, ' ').trim() ?? '';
};

const getSectionTabTexts = (section: Element): string[] => {
  const labels: string[] = [];

  // 수동 추천 그룹은 제목 없이 role="tab" 버튼의 span 에 그룹 이름을 표시한다.
  for (const tab of Array.from(section.querySelectorAll<HTMLElement>('[role="tab"]'))) {
    if (tab.closest('section') !== section) continue;

    for (const child of Array.from(tab.children)) {
      if (child.tagName !== 'SPAN') continue;
      const text = child.textContent?.replace(/\s+/g, ' ').trim();
      if (text) labels.push(text);
    }
  }

  return labels;
};

const matchesHomeHiddenSectionTitle = (text: string): boolean => {
  const normalized = normalizeLayoutText(text);
  return HOME_HIDDEN_SECTION_TITLE_KEYS.has(normalized) || LAYOUT_HOME_HIDDEN_SECTION_TITLE_PATTERN.test(normalized);
};

const isDefaultRecommendGroup = (section: Element): boolean => {
  // 수동 추천 그룹은 제목 없이 아트워크에 '치지직 추천 콘텐츠' 문구가 들어간다.
  // 그룹마다 붙는 숨김용 탭 제목(id=...-tablist-title)의 부모가 아트워크 영역이다.
  const tablistTitle = section.querySelector('[id$="-tablist-title"]');
  const visual = tablistTitle?.parentElement;
  if (!(visual instanceof HTMLElement)) return false;

  // 커스텀 그룹은 inline 배경 이미지를 쓰고, 기본 그룹은 기본 이미지(pc_group_default)를 쓴다.
  const inlineBackground = visual.style.backgroundImage;
  const computedBackground = typeof getComputedStyle === 'function' ? getComputedStyle(visual).backgroundImage : '';
  const background = inlineBackground || computedBackground;

  return background === '' || background.includes(LAYOUT_HOME_DEFAULT_RECOMMEND_IMAGE);
};

const applyHomeSectionHiding = (): void => {
  // 개인화 추천 섹션은 홈 최상위 경로에서만 숨긴다.
  if (!isHomeRootPath()) return;

  const root = getHomeSectionRoot();
  if (!root) return;

  for (const section of Array.from(root.querySelectorAll<HTMLElement>('section'))) {
    const headingTexts = getSectionHeadingTexts(section);
    const fallbackTitle = headingTexts.length === 0 ? getSectionFallbackTitle(section) : '';
    const ariaLabel = getSectionAriaLabel(section);
    const matchesHeading =
      (ariaLabel !== '' && matchesHomeHiddenSectionTitle(ariaLabel)) ||
      headingTexts.some(matchesHomeHiddenSectionTitle) ||
      (fallbackTitle !== '' && matchesHomeHiddenSectionTitle(fallbackTitle));

    // 제목이 있는 섹션은 제목만 신뢰한다. 탭 이름만으로 다른 콘텐츠를 통째로 숨기지 않는다.
    const matchesTab = headingTexts.length === 0 && getSectionTabTexts(section).some(matchesHomeHiddenSectionTitle);

    if (matchesHeading || matchesTab || isDefaultRecommendGroup(section)) hideElement(section);
  }
};

interface NoticeSlot {
  parent: Element;
  /** 이 엘리먼트 뒤에 넣는다. (알림 버튼) */
  after: Element | null;
  /** 이 엘리먼트 앞에 넣는다. (치트키 버튼) */
  before: Element | null;
}

const findNoticeSlot = (): NoticeSlot | null => {
  const notification = findNotificationWrapper();
  if (notification?.parentElement) {
    return { parent: notification.parentElement, after: notification, before: null };
  }

  const cheatkey = findDirectLinkWrappers(CHEATKEY_URL)[0];
  if (cheatkey?.parentElement) {
    return { parent: cheatkey.parentElement, after: null, before: cheatkey };
  }

  const toolbar = findHeaderToolbar();
  if (toolbar) return { parent: toolbar, after: null, before: null };

  return null;
};

const setNoticeOpen = (open: boolean): void => {
  noticeOpen = open;
  noticeButton?.setAttribute('aria-expanded', String(open));
  noticeButton?.setAttribute('data-czp-open', String(open));
  noticePanel?.setAttribute('data-czp-open', String(open));
};

const closeNoticePanel = (): void => {
  setNoticeOpen(false);
};

const positionNoticePanel = (): void => {
  if (!noticePanel || !noticeButton) return;

  const buttonRect = noticeButton.getBoundingClientRect();
  const panelRect = noticePanel.getBoundingClientRect();
  const panelWidth = Math.min(360, window.innerWidth - 16);
  const left = Math.min(Math.max(8, buttonRect.right - panelWidth), window.innerWidth - panelWidth - 8);
  const top = Math.min(Math.max(8, buttonRect.bottom + 8), Math.max(8, window.innerHeight - panelRect.height - 8));

  noticePanel.style.left = `${left}px`;
  noticePanel.style.top = `${top}px`;
};

const renderNoticeState = (message: string, retry: boolean): void => {
  if (!noticePanel) return;

  const body = noticePanel.querySelector<HTMLElement>('.czp-notice-body');
  if (!body) return;

  const state = document.createElement('div');
  state.className = 'czp-notice-state';
  const text = document.createElement('span');
  text.textContent = message;
  state.append(text);

  if (retry) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'czp-notice-retry';
    button.textContent = '다시 시도';
    button.addEventListener('click', () => {
      void loadNoticePanel(true);
    });
    state.append(button);
  }

  body.replaceChildren(state);
  positionNoticePanel();
};

const renderNoticeList = (items: ChzzkNotice[]): void => {
  if (!noticePanel) return;

  if (items.length === 0) {
    renderNoticeState('표시할 공지사항이 없습니다.', false);
    return;
  }

  const body = noticePanel.querySelector<HTMLElement>('.czp-notice-body');
  if (!body) return;

  const list = document.createElement('ul');
  list.className = 'czp-notice-list';

  for (const notice of items) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'czp-notice-link';
    link.href = notice.url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.addEventListener('click', closeNoticePanel);

    const title = document.createElement('span');
    title.className = 'czp-notice-link-title';
    title.textContent = notice.title;

    const meta = document.createElement('span');
    meta.className = 'czp-notice-meta';

    if (notice.pinned) {
      const badge = document.createElement('span');
      badge.className = 'czp-notice-badge';
      badge.textContent = '고정';
      meta.append(badge);
    }
    if (notice.isNew) {
      const badge = document.createElement('span');
      badge.className = 'czp-notice-badge';
      badge.textContent = 'NEW';
      meta.append(badge);
    }

    if (notice.date) {
      const date = document.createElement('span');
      date.textContent = notice.date;
      meta.append(date);
    }

    link.append(title, meta);
    item.append(link);
    list.append(item);
  }

  body.replaceChildren(list);
  positionNoticePanel();
};

const fetchNotices = async (force: boolean): Promise<ChzzkNotice[]> => {
  if (!force && noticeCache && Date.now() - noticeCache.at < NOTICE_CACHE_TTL) {
    return noticeCache.items;
  }

  if (noticeRequest) return noticeRequest;

  noticeRequest = (async () => {
    const response = await fetch(CHZZK_NOTICE_API_URL, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`notice request failed: ${response.status}`);

    const data: unknown = await response.json();
    const items = parseNoticeResponse(data);
    if (items === null) throw new Error('unexpected notice response');

    noticeCache = { at: Date.now(), items };
    return items;
  })().finally(() => {
    noticeRequest = null;
  });

  return noticeRequest;
};

const loadNoticePanel = async (force = false): Promise<void> => {
  const token = ++noticeLoadToken;
  renderNoticeState('공지사항을 불러오는 중...', false);

  try {
    const items = await fetchNotices(force);
    if (!noticeOpen || token !== noticeLoadToken) return;
    renderNoticeList(items);
  } catch {
    if (!noticeOpen || token !== noticeLoadToken) return;
    renderNoticeState('공지사항을 불러오지 못했습니다.', true);
  }
};

const ensureNoticePanel = (): HTMLElement => {
  if (noticePanel) return noticePanel;

  const panel = document.createElement('div');
  panel.id = NOTICE_PANEL_ID;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '치지직 공지사항');
  panel.setAttribute('data-czp-open', 'false');

  const header = document.createElement('div');
  header.className = 'czp-notice-header';

  const heading = document.createElement('strong');
  heading.className = 'czp-notice-heading';
  heading.textContent = '공지사항';

  const allLink = document.createElement('a');
  allLink.className = 'czp-notice-all';
  allLink.href = CHZZK_NOTICE_PAGE_URL;
  allLink.target = '_blank';
  allLink.rel = 'noreferrer';
  allLink.textContent = '전체 보기';
  allLink.addEventListener('click', closeNoticePanel);

  const body = document.createElement('div');
  body.className = 'czp-notice-body';

  const footer = document.createElement('div');
  footer.className = 'czp-notice-footer';
  const footerLink = document.createElement('a');
  footerLink.href = CHZZK_NOTICE_PAGE_URL;
  footerLink.target = '_blank';
  footerLink.rel = 'noreferrer';
  footerLink.textContent = '치지직 공지사항 열기';
  footerLink.addEventListener('click', closeNoticePanel);
  footer.append(footerLink);

  header.append(heading, allLink);
  panel.append(header, body, footer);
  document.body.append(panel);

  noticePanel = panel;
  return panel;
};

const toggleNoticePanel = (): void => {
  if (noticeOpen) {
    closeNoticePanel();
    return;
  }

  ensureNoticePanel();
  setNoticeOpen(true);
  positionNoticePanel();
  void loadNoticePanel();
};

const createNoticeIcon = (): void => {
  const wrapper = document.createElement('div');
  wrapper.id = NOTICE_ITEM_ID;

  const button = document.createElement('button');
  button.type = 'button';
  button.id = NOTICE_BUTTON_ID;
  button.setAttribute('aria-label', '공지사항');
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.title = '공지사항';
  button.innerHTML = MEGAPHONE_SVG;
  button.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    toggleNoticePanel();
  });

  wrapper.append(button);
  noticeWrapper = wrapper;
  noticeButton = button;
};

const removeNoticeIcon = (): void => {
  closeNoticePanel();
  noticeLoadToken += 1;
  noticeWrapper?.remove();
  noticePanel?.remove();
  noticeWrapper = null;
  noticeButton = null;
  noticePanel = null;
};

const refreshNoticeIcon = (): void => {
  if (!settings.noticeIconEnabled) {
    removeNoticeIcon();
    return;
  }

  const slot = findNoticeSlot();
  if (!slot) {
    removeNoticeIcon();
    return;
  }

  if (!noticeWrapper || !noticeButton || !noticeWrapper.isConnected || !noticeButton.isConnected) {
    removeNoticeIcon();
    createNoticeIcon();
  }

  if (!noticeWrapper || !noticeButton) return;

  if (slot.after) {
    if (noticeWrapper.previousElementSibling !== slot.after) slot.after.after(noticeWrapper);
  } else if (slot.before) {
    if (noticeWrapper.nextElementSibling !== slot.before) slot.parent.insertBefore(noticeWrapper, slot.before);
  } else if (noticeWrapper.parentElement !== slot.parent || noticeWrapper.nextElementSibling !== null) {
    slot.parent.append(noticeWrapper);
  }

  if (noticeOpen) positionNoticePanel();
};

/** 현재 DOM 에 설정을 한 번 적용한다. 중복 호출해도 안전하다. */
export const refreshLayoutCleanup = (): void => {
  if (!settingsReady) return;

  ensureStyle();
  clearHiddenMarks();

  const activeKeywords = settings.wordFilterEnabled
    ? getActiveLayoutKeywords(settings.wordFilterDefaults, settings.wordFilterCustom)
    : [];
  if (activeKeywords.length > 0) applySidebarSectionFilter(activeKeywords);

  applySidebarMenuHiding(settings.hiddenMenus);
  applyHeaderTabHiding(settings.hiddenHeaderTabs);
  applyHeaderButtonHiding(settings);
  if (settings.hideHomeRecommend) applyHomeSectionHiding();
  refreshNoticeIcon();
};

/** 테스트에서 storage 없이 설정을 적용할 때 사용한다. */
export const applyLayoutCleanup = (next: LayoutCleanupSettings): void => {
  settings = {
    ...next,
    wordFilterDefaults: [...next.wordFilterDefaults],
    wordFilterCustom: [...next.wordFilterCustom],
    hiddenMenus: [...next.hiddenMenus],
    hiddenHeaderTabs: [...next.hiddenHeaderTabs],
  };
  settingsReady = true;
  refreshLayoutCleanup();
};

/** 테스트·정리용. 주입한 마커와 공지 UI, 스타일을 제거한다. */
export const resetLayoutCleanup = (): void => {
  settingsReady = false;
  settings = {
    ...DEFAULT_LAYOUT_CLEANUP_SETTINGS,
    wordFilterDefaults: [...DEFAULT_LAYOUT_CLEANUP_SETTINGS.wordFilterDefaults],
    wordFilterCustom: [],
    hiddenMenus: [],
    hiddenHeaderTabs: [],
  };
  clearHiddenMarks();
  removeNoticeIcon();
  document.getElementById(LAYOUT_CLEANUP_STYLE_ID)?.remove();
};

const isLayoutCleanupKey = (key: string): boolean => {
  return (LAYOUT_CLEANUP_STORAGE_KEYS as readonly string[]).includes(key);
};

export async function initLayoutCleanup(): Promise<void> {
  if (initialized) return;
  initialized = true;

  chrome.storage.local.get([...LAYOUT_CLEANUP_STORAGE_KEYS], result => {
    settings = normalizeLayoutCleanupSettings(result);
    settingsReady = true;
    refreshLayoutCleanup();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (!Object.keys(changes).some(isLayoutCleanupKey)) return;

    chrome.storage.local.get([...LAYOUT_CLEANUP_STORAGE_KEYS], result => {
      settings = normalizeLayoutCleanupSettings(result);
      settingsReady = true;
      refreshLayoutCleanup();
    });
  });

  // 드롭다운 바깥 클릭 / ESC 로 닫기. 문서당 한 번만 등록된다.
  document.addEventListener(
    'pointerdown',
    event => {
      if (!noticeOpen) return;
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (noticePanel?.contains(target) || noticeButton?.contains(target)) return;
      closeNoticePanel();
    },
    true,
  );

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && noticeOpen) closeNoticePanel();
  });

  const reposition = (): void => {
    if (noticeOpen) positionNoticePanel();
  };
  window.addEventListener('resize', reposition);
  window.addEventListener('scroll', reposition, true);
}
