interface ChzzkMedia {
  mediaId: string;
  protocol: string;
  path: string;
  latency?: string;
}

interface ChzzkPlayback {
  media: ChzzkMedia[];
}

/**
 * 재생 정보에서 저지연(LL-HLS)을 우선 선택하고, 없으면 일반 HLS 경로를 반환한다.
 */
const pickBestHlsPath = (mediaList?: ChzzkMedia[]): string | null => {
  if (!mediaList || mediaList.length === 0) return null;
  const hlsMedia = mediaList.filter(m => m.protocol === 'HLS');
  const lowLatency = hlsMedia.find(m => m.mediaId === 'LLHLS' || m.latency === 'lowLatency');
  return (lowLatency ?? hlsMedia[0])?.path ?? null;
};

export interface LiveDetail {
  hlsUrl: string | null;
  title: string;
  thumbnail: string;
  openDate: string | null;
  category: string;
  adult: boolean;
}

export interface PreviewPosition {
  left: number;
  top: number;
}

export interface RectLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * 올인원 스타일: 사이드바 호버 앵커 위치를 기준으로 미리보기 팝업이
 * 화면 밖(하단/우측 등)으로 짤리지 않도록 뷰포트 내 안전 영역으로 보정한다.
 */
export const calculatePreviewPosition = (
  anchorRect: RectLike,
  previewWidth = 440,
  previewHeight = 340,
  viewportWidth: number = typeof window !== 'undefined' ? window.innerWidth : 1920,
  viewportHeight: number = typeof window !== 'undefined' ? window.innerHeight : 1080,
  padding = 12
): PreviewPosition => {
  // 가로 (X축) 위치: 기본 앵커 우측 + 8px
  let left = anchorRect.right + 8;
  if (left + previewWidth > viewportWidth - padding) {
    const leftCandidate = anchorRect.left - previewWidth - 8;
    if (leftCandidate >= padding) {
      left = leftCandidate;
    } else {
      left = Math.max(padding, viewportWidth - previewWidth - padding);
    }
  }

  // 세로 (Y축) 위치: 기본 앵커 상단과 일치
  let top = anchorRect.top;
  if (top + previewHeight > viewportHeight - padding) {
    top = Math.max(padding, viewportHeight - previewHeight - padding);
  }
  if (top < padding) {
    top = padding;
  }

  return { left: Math.round(left), top: Math.round(top) };
};

/**
 * 치지직 API의 openDate 문자열("YYYY-MM-DD HH:mm:ss", KST/UTC+9)을 Date 객체로 파싱한다.
 */
export const parseChzzkOpenDate = (openDateStr?: string | null): Date | null => {
  if (!openDateStr) return null;
  const match = openDateStr.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!match) return null;
  const [, y, m, d, h, min, s] = match;
  const isoWithKst = `${y}-${m}-${d}T${h}:${min}:${s}+09:00`;
  const date = new Date(isoWithKst);
  return isNaN(date.getTime()) ? null : date;
};

/**
 * 방송 시작 시각으로부터 경과한 업타임을 "HH:mm:ss" 포맷으로 반환한다.
 */
export const formatUptime = (startDate: Date, now: number = Date.now()): string => {
  const diffSec = Math.max(0, Math.floor((now - startDate.getTime()) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
};

// 한 번의 live-detail 요청으로 HLS 주소 / 방송 제목 / 썸네일 / 시작시각 / 카테고리 / 성인방송 여부를 함께 가져온다.
export const getLiveDetail = async (channelId: string): Promise<LiveDetail> => {
  try {
    const res = await fetch(`https://api.chzzk.naver.com/service/v2/channels/${channelId}/live-detail`, {
      credentials: 'include',
    });
    if (!res.ok) return { hlsUrl: null, title: '', thumbnail: '', openDate: null, category: '', adult: false };

    const data = await res.json();
    const title: string = data?.content?.liveTitle ?? '';
    const openDate: string | null = data?.content?.openDate ?? null;
    const category: string = data?.content?.liveCategoryValue || data?.content?.liveCategory || '';
    const adult: boolean = Boolean(data?.content?.adult);

    // liveImageUrl 은 {type} 자리표시자를 해상도로 치환해야 한다.
    const liveImageUrl: string | undefined = data?.content?.liveImageUrl;
    const thumbnail = liveImageUrl ? liveImageUrl.replace('{type}', '480') : '';

    let hlsUrl: string | null = null;
    const playbackJson: string | undefined = data?.content?.livePlaybackJson;
    if (playbackJson) {
      const playback: ChzzkPlayback = JSON.parse(playbackJson);
      hlsUrl = pickBestHlsPath(playback?.media);
    }
    return { hlsUrl, title, thumbnail, openDate, category, adult };
  } catch {
    return { hlsUrl: null, title: '', thumbnail: '', openDate: null, category: '', adult: false };
  }
};

export const getHlsUrl = async (channelId: string): Promise<string | null> => {
  try {
    const res = await fetch(`https://api.chzzk.naver.com/service/v2/channels/${channelId}/live-detail`, {
      credentials: 'include',
    });
    if (!res.ok) return null;

    const data = await res.json();
    const playbackJson: string | undefined = data?.content?.livePlaybackJson;
    if (!playbackJson) return null;

    const playback: ChzzkPlayback = JSON.parse(playbackJson);
    return pickBestHlsPath(playback?.media);
  } catch {
    return null;
  }
};
