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
}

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

// 한 번의 live-detail 요청으로 HLS 주소 / 방송 제목 / 썸네일 / 시작시각을 함께 가져온다.
export const getLiveDetail = async (channelId: string): Promise<LiveDetail> => {
  try {
    const res = await fetch(`https://api.chzzk.naver.com/service/v2/channels/${channelId}/live-detail`);
    if (!res.ok) return { hlsUrl: null, title: '', thumbnail: '', openDate: null };

    const data = await res.json();
    const title: string = data?.content?.liveTitle ?? '';
    const openDate: string | null = data?.content?.openDate ?? null;

    // liveImageUrl 은 {type} 자리표시자를 해상도로 치환해야 한다.
    const liveImageUrl: string | undefined = data?.content?.liveImageUrl;
    const thumbnail = liveImageUrl ? liveImageUrl.replace('{type}', '480') : '';

    let hlsUrl: string | null = null;
    const playbackJson: string | undefined = data?.content?.livePlaybackJson;
    if (playbackJson) {
      const playback: ChzzkPlayback = JSON.parse(playbackJson);
      hlsUrl = pickBestHlsPath(playback?.media);
    }
    return { hlsUrl, title, thumbnail, openDate };
  } catch {
    return { hlsUrl: null, title: '', thumbnail: '', openDate: null };
  }
};

export const getHlsUrl = async (channelId: string): Promise<string | null> => {
  try {
    const res = await fetch(`https://api.chzzk.naver.com/service/v2/channels/${channelId}/live-detail`);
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
