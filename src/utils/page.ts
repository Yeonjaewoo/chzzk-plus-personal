// 라이브 페이지 인지 확인
export const isLivePage = (): boolean => {
  return document.URL.includes('live/');
};

// 전체 라이브 페이지 인지 확인
export const isLiveListPage = (): boolean => {
  return document.URL.includes('lives');
};

// 비디오 페이지 인지 확인
export const isVideoPage = (): boolean => {
  return document.URL.includes('video/');
};

const CHANNEL_HOME_PATH_REGEX = /^\/(?:channel\/)?([0-9a-f]{32})(?:\/|$)/i;

// 채널 홈 페이지의 32자리 채널 ID 추출 (/live/<id>, /video/<id> 등은 제외)
export const getChannelHomeId = (url: string = document.URL): string => {
  try {
    const { pathname } = new URL(url, 'https://chzzk.naver.com');
    const match = pathname.match(CHANNEL_HOME_PATH_REGEX);
    return match ? match[1] : '';
  } catch {
    return '';
  }
};

// 채널 홈 페이지 인지 확인
export const isChannelPage = (url: string = document.URL): boolean => {
  return Boolean(getChannelHomeId(url));
};

// 카테고리 페이지 인지 확인
export const isCategoryPage = (): boolean => {
  return document.URL.includes('category');
};
