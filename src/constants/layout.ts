// 화면 정리 기능에서 공유하는 선택지와 기본값.
// 설정 UI(src/components/layoutCleanup)와 실제 주입 로직(src/feature/layoutCleanup)이 함께 사용한다.

export const LAYOUT_MENU_OPTIONS = [
  { key: 'lives', label: '전체 방송', path: '/lives' },
  { key: 'clips', label: '인기 클립', path: '/clips' },
  { key: 'category', label: '카테고리', path: '/category' },
  { key: 'schedule', label: '편성표', path: '/schedule' },
  { key: 'following', label: '팔로잉', path: '/following' },
  { key: 'cheezefarm', label: '치즈팜', path: '/cheezefarm' },
] as const;

export type LayoutMenuKey = (typeof LAYOUT_MENU_OPTIONS)[number]['key'];

// 사이드바 상단 메뉴는 최소 하나를 남겨 둔다.
export const LAYOUT_MAX_HIDDEN_MENUS = 5;

export const LAYOUT_HEADER_TAB_OPTIONS = [
  { key: 'game', label: '게임', pathPrefix: '/home/game/' },
  { key: 'esports', label: 'e스포츠', pathPrefix: '/home/esports/' },
  { key: 'sports', label: '스포츠', pathPrefix: '/home/sports/' },
  { key: 'enterplus', label: '엔터+', pathPrefix: '/home/enterplus/' },
] as const;

export type LayoutHeaderTabKey = (typeof LAYOUT_HEADER_TAB_OPTIONS)[number]['key'];

export const LAYOUT_DEFAULT_KEYWORDS = ['인기 카테고리', '방송 일정', '파트너', '서비스 바로가기'] as const;
export type LayoutDefaultKeyword = (typeof LAYOUT_DEFAULT_KEYWORDS)[number];

export const LAYOUT_MAX_CUSTOM_KEYWORDS = 20;

// 홈 화면에서 숨길 개인화 추천 섹션 제목.
// 치지직이 서버에서 내려주는 slotTitle 이므로 제목이 바뀌면 이 목록도 갱신한다.
// '이런 채널도 마음에 드실 거예요!' 는 실제 서버 표기이고, '거에요' 는 사용자 표기 폴백이다.
// '컨텐츠' 는 치지직이 일부 슬롯에서 쓰는 표기라 '콘텐츠' 와 함께 허용한다.
export const LAYOUT_HOME_HIDDEN_SECTION_TITLES = [
  '추천콘텐츠',
  '추천컨텐츠',
  '이런 채널도 마음에 드실 거예요!',
  '이런 채널도 마음에 드실거에요!',
] as const;

// '치지직 추천 콘텐츠'처럼 앞에 서비스명이 붙거나 '컨텐츠'로 적히는 변형까지 함께 잡는다.
// normalizeLayoutText 를 거친 값(공백 제거·소문자)에 적용한다.
export const LAYOUT_HOME_HIDDEN_SECTION_TITLE_PATTERN = /^(?:치지직)?추천(?:콘|컨)텐츠[!?]?$/;

// 수동 추천 그룹이 커스텀 아트워크 없이 쓸 때 표시되는 기본 이미지.
// 이 이미지에는 '치지직 추천 콘텐츠' 문구가 그림으로 들어 있어 DOM 텍스트로는 찾을 수 없다.
export const LAYOUT_HOME_DEFAULT_RECOMMEND_IMAGE = 'pc_group_default.png';

export const CHZZK_NOTICE_PAGE_URL = 'https://notice.naver.com/notices/CHZZK';
export const CHZZK_NOTICE_API_URL =
  'https://notice.naver.com/api/v1/services/CHZZK/notices?page=1&pageSize=8&newNoticeHour=168&noticePriority=ALL';
export const CHZZK_NOTICE_ITEM_LIMIT = 8;
