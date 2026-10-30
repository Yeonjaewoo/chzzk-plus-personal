import { afterEach, describe, expect, it } from 'vitest';

import {
  LAYOUT_HIDDEN_ATTR,
  NOTICE_BUTTON_ID,
  NOTICE_ITEM_ID,
  applyLayoutCleanup,
  resetLayoutCleanup,
} from '../src/feature/layoutCleanup';
import {
  DEFAULT_LAYOUT_CLEANUP_SETTINGS,
  getActiveLayoutKeywords,
  matchesLayoutKeyword,
  normalizeCustomKeywords,
  normalizeDefaultKeywords,
  normalizeLayoutCleanupSettings,
  normalizeLayoutHeaderTabKeys,
  normalizeLayoutMenuKeys,
  normalizeLayoutText,
  type LayoutCleanupSettings,
} from '../src/utils/layoutCleanup';
import { formatNoticeDate, parseNoticeResponse } from '../src/utils/notice';
import {
  LAYOUT_HIDDEN_HEADER_TABS,
  LAYOUT_HIDDEN_MENUS,
  LAYOUT_HIDE_CHEATKEY,
  LAYOUT_HIDE_CHEESE,
  LAYOUT_HIDE_HOME_RECOMMEND,
  LAYOUT_HIDE_STUDIO,
  LAYOUT_WORD_FILTER_CUSTOM,
  LAYOUT_WORD_FILTER_DEFAULTS,
  LAYOUT_WORD_FILTER_ENABLE,
  NOTICE_ICON_ENABLE,
} from '../src/constants/storage';

const makeSettings = (overrides: Partial<LayoutCleanupSettings> = {}): LayoutCleanupSettings => ({
  ...DEFAULT_LAYOUT_CLEANUP_SETTINGS,
  ...overrides,
  wordFilterDefaults: overrides.wordFilterDefaults ?? [...DEFAULT_LAYOUT_CLEANUP_SETTINGS.wordFilterDefaults],
  wordFilterCustom: overrides.wordFilterCustom ?? [],
  hiddenMenus: overrides.hiddenMenus ?? [],
  hiddenHeaderTabs: overrides.hiddenHeaderTabs ?? [],
});

const addSidebar = () => {
  const sidebar = document.createElement('aside');
  sidebar.id = 'sidebar';
  sidebar.innerHTML = `
    <nav data-test="top">
      <ul>
        <li data-test="menu-lives"><a href="/lives">방송</a></li>
        <li data-test="menu-clips"><a href="/clips">클립</a></li>
        <li data-test="menu-category"><a href="/category">카테고리</a></li>
        <li data-test="menu-schedule"><a href="/schedule">편성표</a></li>
        <li data-test="menu-following"><a href="/following">팔로잉</a></li>
        <li data-test="menu-cheezefarm"><a href="/cheezefarm">치즈팜</a></li>
      </ul>
    </nav>
    <nav data-test="popular" aria-label="인기 카테고리">
      <ul><li><a href="/category/ETC/talk/lives">토크</a></li></ul>
    </nav>
    <nav data-test="schedule">
      <div><strong>방송일정</strong></div>
      <ul><li><a href="/channel/1">채널</a></li></ul>
    </nav>
    <nav data-test="partner">
      <div><strong><a href="/partner">파트너</a></strong></div>
      <ul><li><a href="/channel/2">채널</a></li></ul>
    </nav>
    <nav data-test="service">
      <span class="blind">서비스 바로가기</span>
      <ul><li><a href="https://game.naver.com">게임</a></li></ul>
    </nav>`;
  document.body.append(sidebar);
  return sidebar;
};

const addHeader = () => {
  const header = document.createElement('header');
  header.id = 'header';
  header.innerHTML = `
    <nav aria-label="주제 탭">
      <ul>
        <li data-test="tab-game"><a href="/home/game/HOME">게임</a></li>
        <li data-test="tab-esports"><a href="/home/esports/League_of_Legends">e스포츠</a></li>
        <li data-test="tab-sports"><a href="/home/sports/HOME">스포츠</a></li>
        <li data-test="tab-enterplus"><a href="/home/enterplus/HOME">엔터+</a></li>
      </ul>
    </nav>
    <div data-test="studio"><a href="https://studio.chzzk.naver.com/"></a></div>
    <div data-test="cheese"><a href="https://game.naver.com/profile#cash"></a></div>
    <div data-test="notify"><button type="button" aria-label="알림"></button></div>
    <div data-test="cheatkey"><a href="https://game.naver.com/profile#cheat_key"></a></div>`;
  document.body.append(header);
  return header;
};

const nav = (sidebar: HTMLElement, name: string) => sidebar.querySelector<HTMLElement>(`[data-test="${name}"]`)!;
const headerPart = (header: HTMLElement, name: string) => header.querySelector<HTMLElement>(`[data-test="${name}"]`)!;

const addHomeSections = () => {
  const main = document.createElement('main');
  main.id = 'layout-body';
  main.innerHTML = `
    <section data-test="recommend-content">
      <div class="_header_15p9d_2"><strong class="_title_15p9d_10">추천콘텐츠</strong></div>
      <div class="_list_15p9d_20"><a href="/live/1">방송</a></div>
    </section>
    <section data-test="recommended-channel">
      <div class="_header_15p9d_2"><strong class="_title_15p9d_10">이런 채널도 마음에 드실 거예요!</strong></div>
      <div class="_list_15p9d_20"><a href="/live/2">채널</a></div>
    </section>
    <section data-test="manual-group">
      <div class="_container_1ffmz_1">
        <div role="tablist">
          <button type="button" role="tab"><span class="_text_1ffmz_10">다시보기·하이라이트</span><span>동영상 3개</span></button>
          <button type="button" role="tab"><span class="_text_1ffmz_10">클립</span><span>클립 5개</span></button>
        </div>
      </div>
    </section>
    <section data-test="manual-group-target">
      <div class="_container_1ffmz_1">
        <div role="tablist">
          <button type="button" role="tab"><span class="_text_1ffmz_10">이런 채널도 마음에 드실거에요!</span><span>LIVE 2개</span></button>
        </div>
      </div>
    </section>
    <section data-test="other">
      <div class="_header_15p9d_2"><strong class="_title_15p9d_10">이 방송 어때요?</strong></div>
      <div class="_list_15p9d_20"><a href="/live/3">방송</a></div>
    </section>`;
  document.body.append(main);
  return main;
};

const homeSection = (main: HTMLElement, name: string) => main.querySelector<HTMLElement>(`[data-test="${name}"]`)!;

const addRecommendGroup = (main: HTMLElement, name: string, customArtwork: boolean): HTMLElement => {
  const section = document.createElement('section');
  section.dataset.test = name;
  const background = customArtwork ? ` style="background-image: url('https://example.com/group.png')"` : '';
  section.innerHTML = `
    <div class="_container_dxkkn_1">
      <div class="_visual_dxkkn_9"${background}>
        <span class="blind" id="${name}-tablist-title">수동추천 그룹핑 타이틀</span>
      </div>
      <div class="_content_dxkkn_18">
        <div role="tablist">
          <button type="button" role="tab"><span class="_text_dxkkn_82">삼국지 같이보기</span></button>
        </div>
      </div>
    </div>`;
  main.append(section);
  return section;
};

afterEach(() => {
  resetLayoutCleanup();
  document.body.replaceChildren();
  window.history.replaceState({}, '', '/');
});

describe('화면 정리 설정 정규화', () => {
  it('공백을 무시하고 키워드를 비교한다', () => {
    expect(normalizeLayoutText(' 방송 일정 ')).toBe('방송일정');
    expect(matchesLayoutKeyword('방송일정', '방송 일정')).toBe(true);
    expect(matchesLayoutKeyword('인기 카테고리', '카테고리')).toBe(true);
    expect(matchesLayoutKeyword('', '카테고리')).toBe(false);
    expect(matchesLayoutKeyword('인기 카테고리', '')).toBe(false);
  });

  it('기본 키워드는 상수 표기로 맞추고, 커스텀 키워드의 중복을 제거한다', () => {
    expect(normalizeDefaultKeywords(['방송일정', '없는 키워드'])).toEqual(['방송 일정']);
    expect(normalizeCustomKeywords([' 방송 일정 ', '공지', '공지', ''], ['방송 일정'])).toEqual(['공지']);
    expect(getActiveLayoutKeywords(['인기 카테고리'], ['공지'])).toEqual(['인기 카테고리', '공지']);
  });

  it('메뉴는 최대 5개까지만 유지한다', () => {
    expect(normalizeLayoutMenuKeys(['lives', 'clips', 'category', 'schedule', 'following', 'cheezefarm'])).toEqual([
      'lives',
      'clips',
      'category',
      'schedule',
      'following',
    ]);
    expect(normalizeLayoutMenuKeys(['invalid', 'clips'])).toEqual(['clips']);
  });

  it('헤더 탭은 알려진 값만 남긴다', () => {
    expect(normalizeLayoutHeaderTabKeys(['game', 'invalid', 'enterplus'])).toEqual(['game', 'enterplus']);
  });

  it('저장값이 없으면 안전한 기본값을 사용한다', () => {
    expect(normalizeLayoutCleanupSettings({})).toEqual(DEFAULT_LAYOUT_CLEANUP_SETTINGS);
  });

  it('저장값을 정규화해 읽는다', () => {
    const settings = normalizeLayoutCleanupSettings({
      [LAYOUT_WORD_FILTER_ENABLE]: true,
      [LAYOUT_WORD_FILTER_DEFAULTS]: ['방송일정', '인기 카테고리'],
      [LAYOUT_WORD_FILTER_CUSTOM]: ['공지', '방송 일정'],
      [LAYOUT_HIDDEN_MENUS]: ['lives', 'clips', 'category', 'schedule', 'following', 'cheezefarm'],
      [LAYOUT_HIDDEN_HEADER_TABS]: ['game', 'sports', 'invalid'],
      [LAYOUT_HIDE_STUDIO]: true,
      [LAYOUT_HIDE_CHEESE]: true,
      [LAYOUT_HIDE_CHEATKEY]: true,
      [LAYOUT_HIDE_HOME_RECOMMEND]: true,
      [NOTICE_ICON_ENABLE]: true,
    });

    expect(settings.wordFilterEnabled).toBe(true);
    expect(settings.wordFilterDefaults).toEqual(['인기 카테고리', '방송 일정']);
    expect(settings.wordFilterCustom).toEqual(['공지']);
    expect(settings.hiddenMenus).toEqual(['lives', 'clips', 'category', 'schedule', 'following']);
    expect(settings.hiddenHeaderTabs).toEqual(['game', 'sports']);
    expect(settings.hideStudio).toBe(true);
    expect(settings.hideCheese).toBe(true);
    expect(settings.hideCheatkey).toBe(true);
    expect(settings.hideHomeRecommend).toBe(true);
    expect(settings.noticeIconEnabled).toBe(true);
  });
});

describe('사이드바 숨김', () => {
  it('기본 키워드에 해당하는 섹션만 숨긴다', () => {
    const sidebar = addSidebar();

    applyLayoutCleanup(makeSettings({ wordFilterEnabled: true }));

    expect(nav(sidebar, 'popular').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(nav(sidebar, 'schedule').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(nav(sidebar, 'partner').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(nav(sidebar, 'service').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(nav(sidebar, 'top').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });

  it('기능이 꺼져 있으면 섹션을 숨기지 않는다', () => {
    const sidebar = addSidebar();

    applyLayoutCleanup(makeSettings({ wordFilterEnabled: false }));

    expect(nav(sidebar, 'popular').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
    expect(nav(sidebar, 'schedule').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });

  it('커스텀 키워드로도 섹션을 숨긴다', () => {
    const sidebar = addSidebar();

    applyLayoutCleanup(makeSettings({ wordFilterEnabled: true, wordFilterDefaults: [], wordFilterCustom: ['방송'] }));

    expect(nav(sidebar, 'schedule').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(nav(sidebar, 'popular').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });

  it('상단 메뉴는 href 로 정확히 찾아 숨긴다', () => {
    const sidebar = addSidebar();

    applyLayoutCleanup(makeSettings({ hiddenMenus: ['lives', 'clips'] }));

    expect(nav(sidebar, 'menu-lives').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(nav(sidebar, 'menu-clips').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(nav(sidebar, 'menu-category').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });
});

describe('홈 추천 섹션 숨김', () => {
  it('홈에서 제목이 일치하는 섹션만 숨긴다', () => {
    const main = addHomeSections();

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(homeSection(main, 'recommend-content').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(homeSection(main, 'recommended-channel').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(homeSection(main, 'manual-group-target').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(homeSection(main, 'manual-group').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
    expect(homeSection(main, 'other').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });

  it('기능이 꺼져 있으면 홈 추천 섹션을 숨기지 않는다', () => {
    const main = addHomeSections();

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: false }));

    expect(homeSection(main, 'recommend-content').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
    expect(homeSection(main, 'recommended-channel').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
    expect(homeSection(main, 'manual-group-target').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });

  it("'거예요' 와 '거에요' 표기를 모두 숨긴다", () => {
    const main = addHomeSections();
    const heading = homeSection(main, 'recommended-channel').querySelector('strong')!;

    heading.textContent = '이런 채널도 마음에 드실 거예요!';
    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));
    expect(homeSection(main, 'recommended-channel').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');

    heading.textContent = '이런 채널도 마음에 드실거에요!';
    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));
    expect(homeSection(main, 'recommended-channel').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
  });

  it('제목의 공백 차이를 무시하고 숨긴다', () => {
    const main = addHomeSections();
    homeSection(main, 'recommend-content').querySelector('strong')!.textContent = '  추천 콘텐츠  ';

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(homeSection(main, 'recommend-content').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
  });

  it("'컨텐츠' 표기도 숨긴다", () => {
    const main = addHomeSections();
    homeSection(main, 'recommend-content').querySelector('strong')!.textContent = '추천컨텐츠';

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(homeSection(main, 'recommend-content').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
  });

  it('제목이 한 단계 더 들어가 있어도 숨긴다', () => {
    const main = addHomeSections();
    const header = homeSection(main, 'recommend-content').querySelector('div')!;
    header.innerHTML = '<div class="_title_row_15p9d_2"><strong class="_title_15p9d_10">추천컨텐츠</strong></div>';

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(homeSection(main, 'recommend-content').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
  });

  it('카드 제목만으로 다른 섹션을 숨기지 않는다', () => {
    const main = addHomeSections();
    const section = homeSection(main, 'other');
    section.querySelector('strong')!.remove();
    section
      .querySelector('div')!
      .insertAdjacentHTML('beforeend', '<div class="_card_15p9d_30"><strong>추천컨텐츠 모음</strong></div>');

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(section.hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });

  it('카드 제목이 있는 수동 추천 그룹도 탭 이름으로 숨긴다', () => {
    const main = addHomeSections();
    homeSection(main, 'manual-group-target')
      .querySelector('div')!
      .insertAdjacentHTML('beforeend', '<div class="_card_15p9d_30"><strong>채널 이름</strong></div>');

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(homeSection(main, 'manual-group-target').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
  });

  it('기본 아트워크를 쓰는 치지직 추천 콘텐츠 묶음을 숨긴다', () => {
    const main = addHomeSections();
    const group = addRecommendGroup(main, 'default-group', false);

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(group.getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
  });

  it('커스텀 아트워크가 있는 추천 묶음은 숨기지 않는다', () => {
    const main = addHomeSections();
    const group = addRecommendGroup(main, 'custom-group', true);

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(group.hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });

  it("제목이 '치지직 추천 콘텐츠'여도 숨긴다", () => {
    const main = addHomeSections();
    homeSection(main, 'recommend-content').querySelector('strong')!.textContent = '치지직 추천 콘텐츠';

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(homeSection(main, 'recommend-content').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
  });

  it('제목이 정확히 일치하지 않으면 숨기지 않는다', () => {
    const main = addHomeSections();
    homeSection(main, 'recommend-content').querySelector('strong')!.textContent = '추천콘텐츠 모음';

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(homeSection(main, 'recommend-content').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });

  it('홈 최상위 경로가 아니면 숨기지 않는다', () => {
    const main = addHomeSections();
    window.history.replaceState({}, '', '/lives');

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(homeSection(main, 'recommend-content').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
    expect(homeSection(main, 'recommended-channel').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);

    window.history.replaceState({}, '', '/');
    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));
    expect(homeSection(main, 'recommend-content').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
  });

  it('SPA 재렌더로 섹션이 교체되어도 다시 숨긴다', () => {
    const main = addHomeSections();
    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    const oldSection = homeSection(main, 'recommend-content');
    const replacement = oldSection.cloneNode(true) as HTMLElement;
    replacement.removeAttribute(LAYOUT_HIDDEN_ATTR);
    oldSection.replaceWith(replacement);
    expect(replacement.hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(replacement.getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
  });

  it('제목이 없는 수동 추천 그룹은 탭 이름으로 숨긴다', () => {
    const main = addHomeSections();

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(homeSection(main, 'manual-group-target').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(homeSection(main, 'manual-group').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });

  it('다른 제목이 있는 섹션은 탭 이름만으로 숨기지 않는다', () => {
    const main = addHomeSections();
    homeSection(main, 'manual-group-target').insertAdjacentHTML(
      'afterbegin',
      '<div class="_header_15p9d_2"><strong class="_title_15p9d_10">다른 추천</strong></div>',
    );

    applyLayoutCleanup(makeSettings({ hideHomeRecommend: true }));

    expect(homeSection(main, 'manual-group-target').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });
});

describe('헤더 숨김과 공지 아이콘', () => {
  it('선택한 주제 탭만 숨긴다', () => {
    const header = addHeader();

    applyLayoutCleanup(makeSettings({ hiddenHeaderTabs: ['game', 'sports'] }));

    expect(headerPart(header, 'tab-game').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(headerPart(header, 'tab-sports').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(headerPart(header, 'tab-esports').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
    expect(headerPart(header, 'tab-enterplus').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });

  it('모든 주제 탭을 숨기면 탭 영역 자체를 숨긴다', () => {
    const header = addHeader();

    applyLayoutCleanup(makeSettings({ hiddenHeaderTabs: ['game', 'esports', 'sports', 'enterplus'] }));

    expect(header.querySelector('nav[aria-label="주제 탭"]')!.getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
  });

  it('스튜디오·치즈·치트키 버튼을 각각 숨긴다', () => {
    const header = addHeader();

    applyLayoutCleanup(makeSettings({ hideStudio: true, hideCheese: true, hideCheatkey: true }));

    expect(headerPart(header, 'studio').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(headerPart(header, 'cheese').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(headerPart(header, 'cheatkey').getAttribute(LAYOUT_HIDDEN_ATTR)).toBe('true');
    expect(headerPart(header, 'notify').hasAttribute(LAYOUT_HIDDEN_ATTR)).toBe(false);
  });

  it('공지 아이콘을 알림과 치트키 사이에 한 번만 넣는다', () => {
    const header = addHeader();

    applyLayoutCleanup(makeSettings({ noticeIconEnabled: true }));

    const notice = header.querySelector<HTMLElement>(`#${NOTICE_ITEM_ID}`);
    expect(notice).not.toBeNull();
    expect(notice!.previousElementSibling).toBe(headerPart(header, 'notify'));
    expect(notice!.nextElementSibling).toBe(headerPart(header, 'cheatkey'));
    expect(notice!.querySelector(`#${NOTICE_BUTTON_ID}`)!.getAttribute('aria-label')).toBe('공지사항');

    applyLayoutCleanup(makeSettings({ noticeIconEnabled: true }));
    expect(header.querySelectorAll(`#${NOTICE_ITEM_ID}`)).toHaveLength(1);
  });

  it('공지 아이콘을 끄면 제거한다', () => {
    const header = addHeader();

    applyLayoutCleanup(makeSettings({ noticeIconEnabled: true }));
    expect(header.querySelector(`#${NOTICE_ITEM_ID}`)).not.toBeNull();

    applyLayoutCleanup(makeSettings({ noticeIconEnabled: false }));
    expect(header.querySelector(`#${NOTICE_ITEM_ID}`)).toBeNull();
  });
});

describe('공지 응답 파싱', () => {
  it('공지 목록을 안전한 형태로 정리한다', () => {
    const parsed = parseNoticeResponse({
      item: [
        {
          id: 1,
          title: ' 공지 ',
          viewUrl: 'https://notice.naver.com/notices/CHZZK/1',
          regDate: '2026-10-15T14:37:39',
          isPinned: true,
          isNew: true,
        },
        {
          id: 2,
          title: '잘못된 주소',
          viewUrl: 'https://evil.example/notice',
          regDate: '2026-10-01',
        },
        { id: 3, title: '', viewUrl: 'https://notice.naver.com/notices/CHZZK/3' },
        { title: 'id 없음', viewUrl: 'https://notice.naver.com/notices/CHZZK/4' },
      ],
    });

    expect(parsed).toHaveLength(2);
    expect(parsed![0]).toMatchObject({
      id: 1,
      title: '공지',
      url: 'https://notice.naver.com/notices/CHZZK/1',
      date: '2026.10.15',
      pinned: true,
      isNew: true,
    });
    expect(parsed![1].url).toBe('https://notice.naver.com/notices/CHZZK/2');
  });

  it('형식이 다른 응답은 거부한다', () => {
    expect(parseNoticeResponse(null)).toBeNull();
    expect(parseNoticeResponse({})).toBeNull();
    expect(parseNoticeResponse({ item: 'nope' })).toBeNull();
    expect(formatNoticeDate('2026-10-01T00:00:00')).toBe('2026.10.01');
    expect(formatNoticeDate('invalid')).toBe('');
  });
});
