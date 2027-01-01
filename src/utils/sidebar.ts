import { SIDEBAR, SIDEBAR_MENU } from '../constants/class';

const CHANNEL_LINK_REGEX = /^\/(?:live\/|channel\/)?[0-9a-f]{32}(?:[/?#]|$)/i;

const normalizeText = (text: string | null | undefined): string => {
  return text?.replace(/\s+/g, ' ').trim() ?? '';
};

export const getSidebarNavs = (): HTMLElement[] => {
  const sidebar = document.querySelector<HTMLElement>(SIDEBAR);
  if (!sidebar) return [];

  const semanticNavs = Array.from(sidebar.querySelectorAll<HTMLElement>('nav'));
  if (semanticNavs.length > 0) return semanticNavs;

  return Array.from(sidebar.querySelectorAll<HTMLElement>(SIDEBAR_MENU));
};

export const getSidebarNavTitle = (nav: Element): string => {
  // 인기 카테고리처럼 제목 요소 없이 nav 의 aria-label 로만 이름을 가진 섹션도 있다.
  const ariaLabel = normalizeText(nav.getAttribute('aria-label'));
  if (ariaLabel) return ariaLabel;

  // 제목이 header div 안에 들어 있는 섹션(방송일정·파트너)도 있다.
  // li 안의 strong 은 항목 이름일 수 있으므로 nav 바로 아래 또는 header 바로 아래만 본다.
  const heading = nav.querySelector(
    [
      ':scope > h1',
      ':scope > h2',
      ':scope > h3',
      ':scope > strong',
      ':scope > [role="heading"]',
      ':scope > div > h1',
      ':scope > div > h2',
      ':scope > div > h3',
      ':scope > div > strong',
      ':scope > div > [role="heading"]',
      ':scope > header > h1',
      ':scope > header > h2',
      ':scope > header > h3',
      ':scope > header > strong',
      ':scope > header > [role="heading"]',
    ].join(', '),
  );
  const headingText = normalizeText(heading?.textContent);
  if (headingText) return headingText;

  const firstChild = Array.from(nav.children).find(child => {
    return child.querySelectorAll('a[href], button').length === 0 && normalizeText(child.textContent);
  });
  return normalizeText(firstChild?.textContent);
};

export const hasChannelLinks = (nav: Element): boolean => {
  return Array.from(nav.querySelectorAll<HTMLAnchorElement>('a[href]')).some(anchor => {
    return CHANNEL_LINK_REGEX.test(anchor.getAttribute('href') ?? '');
  });
};

const findButtonByLabels = (root: Element, labels: string[]): HTMLButtonElement | null => {
  return (
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(button => {
      const label = normalizeText(button.getAttribute('aria-label'));
      const text = normalizeText(button.textContent);
      return labels.some(candidate => label.includes(candidate) || text.includes(candidate));
    }) ?? null
  );
};

export const findFollowingNav = (): HTMLElement | null => {
  return (
    getSidebarNavs().find(nav => {
      const title = getSidebarNavTitle(nav);
      const text = normalizeText(nav.textContent);
      return hasChannelLinks(nav) && (title.includes('팔로잉') || text.startsWith('팔로잉'));
    }) ?? null
  );
};

const MORE_BUTTON_LABELS = ['더보기', 'more'];
const EXCLUDED_MORE_BUTTON_LABELS = [
  '접기',
  '접힘',
  '펼치기',
  '펼쳐짐',
  '전체보기',
  '새로고침',
  'refresh',
  'collapse',
  'fold',
  'less',
];

const isExcludedMoreButton = (button: HTMLButtonElement): boolean => {
  const label = normalizeText(button.getAttribute('aria-label')).toLowerCase();
  const text = normalizeText(button.textContent).toLowerCase();
  return EXCLUDED_MORE_BUTTON_LABELS.some(word => label.includes(word) || text.includes(word));
};

export const findFollowingMoreButton = (): HTMLButtonElement | null => {
  const followingNav = findFollowingNav();
  if (!followingNav) return null;

  const candidates = Array.from(followingNav.querySelectorAll<HTMLButtonElement>('button')).filter(button => {
    if (button.getAttribute('aria-expanded') === 'true') return false;
    return !isExcludedMoreButton(button);
  });

  const byLabel = candidates.find(button => {
    const label = normalizeText(button.getAttribute('aria-label')).toLowerCase();
    const text = normalizeText(button.textContent).toLowerCase();
    return MORE_BUTTON_LABELS.some(candidate => label.includes(candidate) || text.includes(candidate));
  });
  if (byLabel) return byLabel;

  return (
    candidates.find(button => {
      return button.getAttribute('aria-expanded') === 'false' && (button.className || '').includes('_more_button_');
    }) ?? null
  );
};

export const findFollowingRefreshButton = (): HTMLButtonElement | null => {
  const followingNav = findFollowingNav();
  if (!followingNav) return null;
  return findButtonByLabels(followingNav, ['새로고침', 'refresh']);
};

/** 팔로잉 nav 안에서 실제 채널 링크를 가진 li 항목만 고른다. (헤더/더보기 버튼 제외) */
export const getFollowingChannelItems = (nav: Element): HTMLLIElement[] => {
  return Array.from(nav.querySelectorAll<HTMLLIElement>('li')).filter(li => {
    const anchor = li.querySelector<HTMLAnchorElement>('a[href]');
    return CHANNEL_LINK_REGEX.test(anchor?.getAttribute('href') ?? '');
  });
};

/**
 * 팔로잉 항목이 방송 중인지 판별한다.
 * - 라이브 페이지 링크(/live/<id>) 이거나
 * - 라이브 표시 클래스(_is_live_) 또는 LIVE 텍스트가 있으면 라이브.
 */
export const isFollowingItemLive = (li: Element): boolean => {
  const anchor = li.querySelector<HTMLAnchorElement>('a[href]');
  if ((anchor?.getAttribute('href') ?? '').includes('/live/')) return true;
  if (li.querySelector('[class*="_is_live_"]')) return true;
  return /\bLIVE\b/i.test(li.textContent ?? '');
};
