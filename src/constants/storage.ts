/*******************************************
 *
 * 크롬 Storage 관리
 *
 *******************************************/

export const MESSAGE_STORAGE_MODAL = 'czp-storage-modal';
export const SETTING_MODAL = 'czp-setting-modal';

// 네비게이터 갱신 모드
export const FOLLOWING_REFRESH_ENABLE = 'czp-following-refresh';

// 팔로잉 목록 정리 ('더보기' 자동 펼침 / 오프라인 채널 숨기기)
export const FOLLOWING_AUTO_EXPAND = 'czp-following-auto-expand';
export const FOLLOWING_HIDE_OFFLINE = 'czp-following-hide-offline';

// 채널 홈 오프라인 방송창 이동 버튼
export const OFFLINE_LIVE_BUTTON_ENABLE = 'czp-offline-live-button';

export const FAST_BUTTON = 'czp-fast-btn';
export const PIP_BUTTON = 'czp-pip-btn';
export const AUDIO_COMPRESSOR = 'czp-compressor-btn';
export const AUDIO_COMPRESSOR_AUTO = 'czp-compressor-auto'; // 라이브 진입 시 컴프레서 자동 ON

// 플레이어 위 마우스 휠로 방송 음량 조절
export const WHEEL_VOLUME_ENABLE = 'czp-wheel-volume';

// 채팅 색상 옵션
export const CHAT_COLOR_THEME = 'chat-color-theme';
export const CHAT_COLOR_OPTIONS: CHAT_COLOR_OPTION_TYPE[] = [
  '기본',
  // "테마",
  '커스텀',
];
export type CHAT_COLOR_OPTION_TYPE = '기본' | '커스텀';
export const CHAT_NAME_COLOR = 'czp-chat-name';
export const CHAT_TEXT_COLOR = 'czp-chat-text';
export const COLOR_PROPERTIES = [CHAT_NAME_COLOR, CHAT_TEXT_COLOR];
export const CHAT_SIZE = 'czp-chat-size';
export const CHAT_SIZE_OPTIONS = [
  '11',
  '12',
  '13',
  '기본(14)',
  '15',
  '16',
  '17',
  '18',
  '19',
  '20',
  '21',
  '22',
  '23',
  '24',
];
export const CHEEZE_REMOVER = 'czp-cheeze-remover'; // 치즈 제거 여부
export const BLIND_REMOVER = 'czp-blind-remover'; // 블라인드 챗 제거 여부
export const BLIND_RESTORE_ENABLE = 'czp-blind-restore-enable'; // 블라인드 챗 원문 복구 여부
export const BLIND_RESTORE_MODE = 'czp-blind-restore-mode'; // 블라인드 복구 모드 ('hover' | 'always')
export type BlindRestoreMode = 'hover' | 'always';
export const BLIND_RESTORE_MODE_DEFAULT: BlindRestoreMode = 'hover';

export const SUBSCRIBE_REMOVER = 'czp-subscribe-remover'; // 구독 챗 제거 여부
export const CHAT_BADGE_REMOVER = 'czp-chat-badge-remover'; // 채팅 뱃지 제거 여부
export const CHEEZE_RANKING_REMOVER = 'czp-cheeze-ranking-remover'; // 주간 후원 랭킹 제거 여부

// 채팅 모아보기 (Collector)
export const CHAT_COLLECTOR_ENABLE = 'czp-chat-collector-enable'; // 모아보기 기능 활성화
export const CHAT_COLLECTOR_ICON_ENABLE = 'czp-chat-collector-icon-enable'; // 채팅 헤더 아이콘 표시
export const CHAT_COLLECTOR_ROLES = 'czp-chat-collector-roles'; // 수집 대상 역할 (streamer, manager, donation)
export const CHAT_COLLECTOR_TARGET_USERS = 'czp-chat-collector-target-users'; // 지정 유저 닉네임 목록 (string[])
export const CHAT_COLLECTOR_PANEL_HEIGHT = 'czp-chat-collector-panel-height'; // 분할 창 높이 (px, 기본 220)
export const CHAT_COLLECTOR_ACTIVE = 'czp-chat-collector-active'; // 모아보기 창 열림/닫힘 상태
export const CHAT_COLLECTOR_DEFAULT_ROLES = ['streamer', 'manager', 'donation'];
export const CHAT_COLLECTOR_DEFAULT_HEIGHT = 220;

// 미리보기
export const PREVIEW_ENABLE = 'czp-preview-enable';
export const PREVIEW_VOLUME = 'czp-preview-volume'; // 프리뷰 볼륨 0~1 (기본 0=음소거)

// 즐겨찾기한 스트리머 (레거시: string[]. 읽을 때 그룹으로 자동 마이그레이션됨)
export const FAVORITE_STREAMER = 'czp-favorite-streamer';
// 즐겨찾기 기능 활성화 여부 (팔로우 채널 nav 최상단 정렬)
export const FAVORITE_ENABLE = 'czp-favorite-enable';
// 즐겨찾기 그룹 (단일 진실 공급원). 구조는 utils/favoriteStore.ts 참고.
export const FAVORITE_GROUPS = 'czp-favorite-groups';

// 채팅 저장소
export const CHAT_STORAGE = 'czp-chat-storage';
export const CHAT_STORAGE_ENABLE = 'czp-chat-storage-enable';

// 채팅 이모티콘
export const CHAT_EMOJI_SEARCH_ENABLE = 'czp-chat-emoji-search-enable';
// 이모티콘별 사용자 태그: Record<emojiId, string[]>
export const CHAT_EMOJI_TAGS = 'czp-chat-emoji-tags';
// 태그 편집 모달 열림 플래그 (MESSAGE_STORAGE_MODAL 패턴)
export const CHAT_EMOJI_TAG_MODAL = 'czp-chat-emoji-tag-modal';
// 태그 chip 클릭 → 검색창에 적용할 태그 검색어 전달용 (일회성, 수신 후 삭제)
export const CHAT_EMOJI_TAG_QUERY = 'czp-chat-emoji-tag-query';

// 생방송 새로고침
export const ONLIVE_REFRESH = 'czp-live-refresh';

// 차단 방송
export const BLOCKED_STREAMER = 'czp-blocked-card';

// 기록 (녹화, 스크린샷)
export const RECORD_ENABLE = 'czp-record-enable';
export const CAPTURE_ENABLE = 'czp-capture-enable';
export const CAPTURE_MODE = 'czp-capture-mode';
export type CaptureMode = 'file' | 'clipboard' | 'both';
export const CAPTURE_MODE_DEFAULT: CaptureMode = 'file';
export const CAPTURE_MODE_OPTIONS: { name: string; value: CaptureMode }[] = [
  { name: '파일로 저장', value: 'file' },
  { name: '클립보드에 복사', value: 'clipboard' },
  { name: '파일 + 클립보드', value: 'both' },
];
export const normalizeCaptureMode = (value: unknown): CaptureMode =>
  value === 'file' || value === 'clipboard' || value === 'both' ? value : CAPTURE_MODE_DEFAULT;

// 자동 넓은 화면
export const AUTO_WIDE_MODE = 'czp-auto-wide';

// 메시지 고정 유저 리스트
export const MESSAGE_PIN_USERS = 'czp-message-pin-users';

// 메시지 고정 여부
export const MESSAGE_PIN_ENABLE = 'czp-message-pin-enable';

// 화면 보호기
export const GUARD_ENALBE = 'czp-guard-enable';

// 비디오 필터 (SVG 필터로 영상에 적용). 기본값은 "효과 없음".
export const VIDEO_BRIGHTNESS = 'czp-video-brightness'; // 밝기 0~2 (기본 1)
export const VIDEO_CONTRAST = 'czp-video-contrast'; // 대비 0~2 (기본 1)
export const VIDEO_SATURATION = 'czp-video-saturation'; // 채도 0~3 (기본 1)
export const VIDEO_GAMMA = 'czp-video-gamma'; // 감마 0~3 (기본 1)
export const VIDEO_SHARPNESS = 'czp-video-sharpness'; // 선명도 0~10 (기본 0)

export const VIDEO_FILTER_KEYS = [VIDEO_BRIGHTNESS, VIDEO_CONTRAST, VIDEO_SATURATION, VIDEO_GAMMA, VIDEO_SHARPNESS];
export const VIDEO_FILTER_DEFAULTS: Record<string, number> = {
  [VIDEO_BRIGHTNESS]: 1,
  [VIDEO_CONTRAST]: 1,
  [VIDEO_SATURATION]: 1,
  [VIDEO_GAMMA]: 1,
  [VIDEO_SHARPNESS]: 0,
};

// 오디오 컴프레서 세밀 조작 + 게인(볼륨 증폭). AUDIO_COMPRESSOR(on/off)와 함께 사용.
export const AUDIO_GAIN = 'czp-audio-gain'; // 볼륨 게인 0~3 (기본 1)
export const COMP_THRESHOLD = 'czp-comp-threshold'; // -100~0 dB (기본 -50)
export const COMP_KNEE = 'czp-comp-knee'; // 0~40 dB (기본 40)
export const COMP_RATIO = 'czp-comp-ratio'; // 1~20 (기본 12)
export const COMP_ATTACK = 'czp-comp-attack'; // 0~1 s (기본 0)
export const COMP_RELEASE = 'czp-comp-release'; // 0~1 s (기본 0.25)

export const AUDIO_PARAM_KEYS = [AUDIO_GAIN, COMP_THRESHOLD, COMP_KNEE, COMP_RATIO, COMP_ATTACK, COMP_RELEASE];
export const AUDIO_PARAM_DEFAULTS: Record<string, number> = {
  [AUDIO_GAIN]: 1,
  [COMP_THRESHOLD]: -50,
  [COMP_KNEE]: 40,
  [COMP_RATIO]: 12,
  [COMP_ATTACK]: 0,
  [COMP_RELEASE]: 0.25,
};

// 비디오 지연(버퍼) 시간을 채팅 입력창 placeholder 에 표시
export const BUFFER_DISPLAY_ENABLE = 'czp-buffer-display';

// 방송(/live/**) 링크 클릭 시 새 탭으로 열기 + 백그라운드로 열기(하위)
export const LIVE_NEW_TAB = 'czp-live-new-tab';
export const LIVE_NEW_TAB_BACKGROUND = 'czp-live-new-tab-bg';

// 팔로잉 채널 변경 알림 (토스트). multiselect: 시작/종료
export const FOLLOW_NOTIFY_START = 'czp-follow-notify-start';
export const FOLLOW_NOTIFY_END = 'czp-follow-notify-end';

// 브라우저 탭(title)에 시청자 수 표기
export const TAB_VIEWER_COUNT = 'czp-tab-viewer-count';

// 통나무(파워) 자동 수집
export const POWER_COLLECT_ENABLE = 'czp-power-collect';
// 자동 통나무 수집 탭 리더 정보 (사용자 설정 아님, 다중 탭 중복 수집 방지)
export const POWER_COLLECT_LEADER = 'czp-power-collect-leader';

// 광고 차단 (public/ad-skip.js, MAIN world fetch/XHR 후킹)
export const AD_SKIP_ENABLE = 'czp-ad-skip';

// GRID(P2P) 우회. 광고 차단과 별도로 끌 수 있다. (macOS 등에서는 보통 불필요)
export const GRID_BYPASS_ENABLE = 'czp-grid-bypass';

// 시작 화질 고정
// 치지직 플레이어는 localStorage 의 live-player-video-track 을 읽어 시작 화질을 정한다.
// 목록 클릭은 isTrusted 검사로 막혀 있으므로, 플레이어 초기화 전에 저장값을 심는 방식을 쓴다.
export const QUALITY_FIX_ENABLE = 'czp-quality-fix';
export const PREFERRED_QUALITY = 'czp-preferred-quality';
export type PreferredQuality = '1080p' | '720p' | '480p' | '360p';
export const PREFERRED_QUALITY_DEFAULT: PreferredQuality = '1080p';
export const PREFERRED_QUALITY_OPTIONS: { name: string; value: PreferredQuality }[] = [
  { name: '1080p (원본)', value: '1080p' },
  { name: '720p', value: '720p' },
  { name: '480p', value: '480p' },
  { name: '360p', value: '360p' },
];
export const normalizePreferredQuality = (value: unknown): PreferredQuality => {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  const match = raw.match(/^(1080|720|480|360)p/);
  return (match ? `${match[1]}p` : PREFERRED_QUALITY_DEFAULT) as PreferredQuality;
};

// 채팅 타임스탬프 (채팅 생성 시각 표시)
export const CHAT_TIMESTAMP_ENABLE = 'czp-chat-timestamp';
export const CHAT_TIMESTAMP_FORMAT = 'czp-chat-timestamp-format';
export const CHAT_TIMESTAMP_FORMAT_DEFAULT = 'HH:mm:ss';
export const CHAT_TIMESTAMP_FORMAT_OPTIONS = ['HH:mm:ss', 'HH:mm', 'HH:mm:ss.SSS', 'A h:mm:ss', 'MM-DD HH:mm:ss'];

// 레이아웃 커스텀 (사이드바/채팅 너비 드래그 조절)
export const LAYOUT_CUSTOM_ENABLE = 'czp-layout-custom'; // 기능 on/off (드래그 핸들)
export const LAYOUT_CUSTOM_PERSIST = 'czp-layout-custom-persist'; // 항상 적용(페이지 이동/새로고침에도 저장값 반영)
export const LAYOUT_SIDEBAR_WIDTH = 'czp-layout-sidebar-width'; // px (기본 240)
export const LAYOUT_CHAT_WIDTH = 'czp-layout-chat-width'; // px (기본 353)

// 화면 정리 (사이드바 키워드 필터·메뉴/헤더 숨김·공지 아이콘)
export const LAYOUT_WORD_FILTER_ENABLE = 'czp-layout-word-filter-enable';
export const LAYOUT_WORD_FILTER_DEFAULTS = 'czp-layout-word-filter-defaults';
export const LAYOUT_WORD_FILTER_CUSTOM = 'czp-layout-word-filter-custom';
export const LAYOUT_HIDDEN_MENUS = 'czp-layout-hidden-menus';
export const LAYOUT_HIDDEN_HEADER_TABS = 'czp-layout-hidden-header-tabs';
export const LAYOUT_HIDE_STUDIO = 'czp-layout-hide-studio';
export const LAYOUT_HIDE_CHEESE = 'czp-layout-hide-cheese';
export const LAYOUT_HIDE_CHEATKEY = 'czp-layout-hide-cheatkey';
export const LAYOUT_HIDE_HOME_RECOMMEND = 'czp-layout-hide-home-recommend';
export const NOTICE_ICON_ENABLE = 'czp-notice-icon-enable';

// 멀티뷰 (메인 1 + 사이드 서브 3/5/7)
export const MULTIVIEW_ENABLE = 'czp-multiview-enable';
export const MULTIVIEW_GRID_SIZE = 'czp-multiview-grid';
export type MultiviewGridSize = 2 | 3 | 4;
export const MULTIVIEW_GRID_SIZE_DEFAULT: MultiviewGridSize = 2;
export const MULTIVIEW_GRID_OPTIONS: { name: string; value: string }[] = [
  { name: '메인 1 + 서브 3 (4칸)', value: '2' },
  { name: '메인 1 + 서브 5 (6칸)', value: '3' },
  { name: '메인 1 + 서브 7 (8칸)', value: '4' },
];
export const normalizeMultiviewGridSize = (value: unknown): MultiviewGridSize => {
  const num = typeof value === 'number' ? value : Number(value);
  return num === 2 || num === 3 || num === 4 ? num : MULTIVIEW_GRID_SIZE_DEFAULT;
};

export const MULTIVIEW_SUB_QUALITY = 'czp-multiview-sub-quality';
export type MultiviewSubQuality = 'auto' | '360' | '480' | '720' | '1080';
export const MULTIVIEW_SUB_QUALITY_DEFAULT: MultiviewSubQuality = 'auto';
export const MULTIVIEW_SUB_QUALITY_OPTIONS: { name: string; value: MultiviewSubQuality }[] = [
  { name: '자동 (창 크기 맞춤)', value: 'auto' },
  { name: '360p (저부하)', value: '360' },
  { name: '480p', value: '480' },
  { name: '720p', value: '720' },
  { name: '1080p (원본)', value: '1080' },
];
export const normalizeMultiviewSubQuality = (value: unknown): MultiviewSubQuality =>
  value === 'auto' || value === '360' || value === '480' || value === '720' || value === '1080'
    ? value
    : MULTIVIEW_SUB_QUALITY_DEFAULT;
