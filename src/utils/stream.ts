interface ChzzkMedia {
  mediaId: string;
  protocol: string;
  path: string;
  p2pPath?: string;
  latency?: string;
}

interface ChzzkPlayback {
  media: ChzzkMedia[];
}

export const TRUSTED_CDN_SUFFIXES = ['pstatic.net', 'navercdn.com', 'naver.net'] as const;

/**
 * `.m3u8` URL 에 붙은 max-bitrate 쿼리 파라미터를 제거한다.
 */
export const stripMaxBitrateParam = (rawUrl: string): string => {
  if (!rawUrl) return rawUrl;
  try {
    const url = new URL(rawUrl);
    if (!/\.m3u8$/i.test(url.pathname)) return rawUrl;
    const keys = [...new Set([...url.searchParams.keys()].filter(k => k.toLowerCase() === 'max-bitrate'))];
    if (keys.length === 0) return rawUrl;
    for (const key of keys) url.searchParams.delete(key);
    return url.href;
  } catch {
    return rawUrl;
  }
};

/**
 * p2pPath 내부의 URL-safe base64 `cdn_url` 을 디코딩하고 신뢰 가능한 네이버 CDN HTTPS URL 인지 검증한다.
 */
export const directUrlFromP2pPath = (p2pPath?: string | null): string | null => {
  if (typeof p2pPath !== 'string' || !p2pPath) return null;
  try {
    const encoded = new URL(p2pPath, 'https://chzzk.naver.com/').searchParams.get('cdn_url');
    if (!encoded) return null;

    const base64 = encoded
      .replace(/ /g, '+')
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(encoded.length / 4) * 4, '=');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const decoded = new TextDecoder().decode(bytes);

    const url = new URL(decoded);
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
    const trusted = TRUSTED_CDN_SUFFIXES.some(suffix => hostname === suffix || hostname.endsWith(`.${suffix}`));
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !trusted) {
      return null;
    }
    return stripMaxBitrateParam(url.href);
  } catch {
    return null;
  }
};

/**
 * 재생 정보에서 저지연(LL-HLS)을 우선 선택하고, gridBypass 활성 시 p2pPath 직결 CDN 주소를 반환한다.
 */
export const pickBestHlsPath = (mediaList?: ChzzkMedia[], options?: { gridBypass?: boolean }): string | null => {
  if (!mediaList || mediaList.length === 0) return null;
  const hlsMedia = mediaList.filter(m => m.protocol === 'HLS');
  const lowLatency = hlsMedia.find(m => m.mediaId === 'LLHLS' || m.latency === 'lowLatency');
  const selected = lowLatency ?? hlsMedia[0];
  if (!selected) return null;

  if (options?.gridBypass !== false && selected.p2pPath) {
    const direct = directUrlFromP2pPath(selected.p2pPath);
    if (direct) return direct;
  }

  return selected.path ? stripMaxBitrateParam(selected.path) : null;
};

export interface LiveDetail {
  hlsUrl: string | null;
  title: string;
  thumbnail: string;
  openDate: string | null;
  category: string;
  adult: boolean;
  channelName?: string;
  status?: string;
}

export interface LiveSearchChannel {
  channelId: string;
  channelName: string;
  channelImageUrl: string;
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
export const getLiveDetail = async (channelId: string, options?: { gridBypass?: boolean }): Promise<LiveDetail> => {
  try {
    const res = await fetch(`https://api.chzzk.naver.com/service/v2/channels/${channelId}/live-detail`, {
      credentials: 'include',
    });
    if (!res.ok) {
      return {
        hlsUrl: null,
        title: '',
        thumbnail: '',
        openDate: null,
        category: '',
        adult: false,
        channelName: '',
        status: '',
      };
    }

    const data = await res.json();
    const content = data?.content;
    const title: string = content?.liveTitle ?? '';
    const openDate: string | null = content?.openDate ?? null;
    const category: string = content?.liveCategoryValue || content?.liveCategory || '';
    const adult: boolean = Boolean(content?.adult);
    const channelName: string = content?.channel?.channelName ?? '';
    const status: string = content?.status ?? '';

    // liveImageUrl 은 {type} 자리표시자를 해상도로 치환해야 한다.
    const liveImageUrl: string | undefined = content?.liveImageUrl;
    const thumbnail = liveImageUrl ? liveImageUrl.replace('{type}', '480') : '';

    let hlsUrl: string | null = null;
    const playbackJson: string | undefined = content?.livePlaybackJson;
    if (playbackJson) {
      const playback: ChzzkPlayback = JSON.parse(playbackJson);
      hlsUrl = pickBestHlsPath(playback?.media, options);
    }
    return { hlsUrl, title, thumbnail, openDate, category, adult, channelName, status };
  } catch {
    return {
      hlsUrl: null,
      title: '',
      thumbnail: '',
      openDate: null,
      category: '',
      adult: false,
      channelName: '',
      status: '',
    };
  }
};

export const getHlsUrl = async (channelId: string, options?: { gridBypass?: boolean }): Promise<string | null> => {
  try {
    const res = await fetch(`https://api.chzzk.naver.com/service/v2/channels/${channelId}/live-detail`, {
      credentials: 'include',
    });
    if (!res.ok) return null;

    const data = await res.json();
    const playbackJson: string | undefined = data?.content?.livePlaybackJson;
    if (!playbackJson) return null;

    const playback: ChzzkPlayback = JSON.parse(playbackJson);
    return pickBestHlsPath(playback?.media, options);
  } catch {
    return null;
  }
};

/**
 * 방송 중인 채널을 키워드로 검색한다. (완전 일치 이름 우선, 최대 8개)
 */
export const searchLiveChannels = async (keyword: string): Promise<LiveSearchChannel[]> => {
  const query = keyword.trim();
  if (!query) return [];

  try {
    const res = await fetch(
      `https://api.chzzk.naver.com/service/v1/search/channels?size=20&keyword=${encodeURIComponent(query)}`,
      { credentials: 'include' },
    );
    if (!res.ok) return [];

    const data = await res.json();
    const rows: unknown[] = Array.isArray(data?.content?.data) ? data.content.data : [];
    const lowerQuery = query.toLowerCase();

    const channels = rows
      .map(row => (row as { channel?: Record<string, unknown> })?.channel)
      .filter((ch): ch is Record<string, unknown> => Boolean(ch && ch.openLive === true && typeof ch.channelId === 'string'))
      .map(ch => ({
        channelId: ch.channelId as string,
        channelName: typeof ch.channelName === 'string' ? ch.channelName : '',
        channelImageUrl: typeof ch.channelImageUrl === 'string' ? ch.channelImageUrl : '',
      }));

    channels.sort((a, b) => {
      const aExact = a.channelName.toLowerCase() === lowerQuery ? 1 : 0;
      const bExact = b.channelName.toLowerCase() === lowerQuery ? 1 : 0;
      return bExact - aExact;
    });

    return channels.slice(0, 8);
  } catch {
    return [];
  }
};

type FollowingApiRecord = {
  channelId?: unknown;
  channelName?: unknown;
  channelImageUrl?: unknown;
  openLive?: unknown;
  channel?: { channelId?: unknown; channelName?: unknown; channelImageUrl?: unknown };
  streamer?: { channelId?: unknown; channelName?: unknown; channelImageUrl?: unknown; openLive?: unknown };
  liveInfo?: { status?: unknown };
  live?: { status?: unknown };
};

/**
 * 로그인된 사용자의 팔로잉 생방송 목록 전체를 API 로 조회한다. (파티/더보기 접힘 방송 포함)
 * API 조회에 실패하면 null 을 반환해 호출 측이 사이드바 DOM 폴백을 유지할 수 있게 한다.
 */
export const fetchFollowingLiveChannels = async (): Promise<LiveSearchChannel[] | null> => {
  try {
    const res = await fetch('https://api.chzzk.naver.com/service/v1/channels/followings/live', {
      credentials: 'include',
    });
    if (!res.ok) return null;

    const data = await res.json();
    const list: unknown = data?.content?.followingList;
    if (!Array.isArray(list)) return null;

    const seen = new Set<string>();
    const results: LiveSearchChannel[] = [];

    for (const raw of list) {
      const item = raw as FollowingApiRecord | null;
      if (!item) continue;

      const status = item.liveInfo?.status ?? item.live?.status;
      if (item.streamer?.openLive === false || item.openLive === false || status === 'CLOSE' || status === 'CLOSED') {
        continue;
      }

      const streamer = item.channel ?? item.streamer ?? item;
      const rawId = item.channelId ?? streamer.channelId;
      const channelId = typeof rawId === 'string' ? rawId.trim().toLowerCase() : '';
      if (!channelId || seen.has(channelId)) continue;

      const rawName = streamer.channelName ?? item.channelName;
      const channelName = typeof rawName === 'string' ? rawName.trim() : '';
      if (!channelName) continue;

      const rawImage = streamer.channelImageUrl ?? item.channelImageUrl;
      const channelImageUrl = typeof rawImage === 'string' ? rawImage.trim() : '';

      seen.add(channelId);
      results.push({ channelId, channelName, channelImageUrl });
    }

    return results;
  } catch {
    return null;
  }
};
