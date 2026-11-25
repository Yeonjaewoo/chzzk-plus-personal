import { describe, expect, it, vi } from 'vitest';
import {
  calculatePreviewPosition,
  directUrlFromP2pPath,
  fetchFollowingLiveChannels,
  formatUptime,
  getHlsUrl,
  getLiveDetail,
  parseChzzkOpenDate,
} from '../src/utils/stream';

describe('stream utils (uptime and date parsing)', () => {
  it('치지직 openDate("YYYY-MM-DD HH:mm:ss")를 KST 기준 Date로 정확히 파싱한다', () => {
    const date = parseChzzkOpenDate('2026-10-31 04:51:28');
    expect(date).not.toBeNull();
    // 2026-10-31 04:51:28 KST (UTC+9) -> UTC는 2026-10-30 19:51:28Z
    expect(date!.toISOString()).toBe('2026-10-30T19:51:28.000Z');
  });

  it('잘못된 날짜 형식이거나 null/빈 문자열인 경우 null을 반환한다', () => {
    expect(parseChzzkOpenDate(null)).toBeNull();
    expect(parseChzzkOpenDate(undefined)).toBeNull();
    expect(parseChzzkOpenDate('')).toBeNull();
    expect(parseChzzkOpenDate('invalid-date')).toBeNull();
  });

  it('1시간 미만의 업타임을 HH:mm:ss(00:mm:ss)로 포맷한다', () => {
    const startDate = new Date('2026-10-31T04:00:00+09:00');
    const now = new Date('2026-10-31T04:25:30+09:00').getTime(); // 25분 30초 경과
    expect(formatUptime(startDate, now)).toBe('00:25:30');
  });

  it('1시간 이상의 업타임을 HH:mm:ss로 포맷한다', () => {
    const startDate = new Date('2026-10-31T01:00:00+09:00');
    const now = new Date('2026-10-31T04:15:08+09:00').getTime(); // 3시간 15분 8초 경과
    expect(formatUptime(startDate, now)).toBe('03:15:08');
  });

  it('10시간 이상의 긴 업타임도 올바르게 계산한다', () => {
    const startDate = new Date('2026-10-30T10:00:00+09:00');
    const now = new Date('2026-10-31T02:05:00+09:00').getTime(); // 16시간 5분 경과
    expect(formatUptime(startDate, now)).toBe('16:05:00');
  });

  it('일반 HLS와 저지연 LLHLS가 모두 있는 경우 LLHLS 스트림을 최우선으로 선택한다', async () => {
    const mockDetail = {
      content: {
        liveTitle: '테스트 방송',
        liveImageUrl: 'https://example.com/thumb_{type}.jpg',
        openDate: '2026-10-31 06:00:00',
        livePlaybackJson: JSON.stringify({
          media: [
            { mediaId: 'HLS', protocol: 'HLS', path: 'https://cdn.example.com/normal.m3u8' },
            {
              mediaId: 'LLHLS',
              protocol: 'HLS',
              latency: 'lowLatency',
              path: 'https://cdn.example.com/low-latency.m3u8',
            },
          ],
        }),
      },
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockDetail,
    } as unknown as Response);

    const detail = await getLiveDetail('test-channel');
    expect(detail.hlsUrl).toBe('https://cdn.example.com/low-latency.m3u8');
    fetchMock.mockRestore();
  });

  it('LLHLS가 없는 경우 일반 HLS로 안전하게 폴백한다', async () => {
    const mockDetail = {
      content: {
        livePlaybackJson: JSON.stringify({
          media: [{ mediaId: 'HLS', protocol: 'HLS', path: 'https://cdn.example.com/normal-fallback.m3u8' }],
        }),
      },
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockDetail,
    } as unknown as Response);

    const hlsUrl = await getHlsUrl('test-channel');
    expect(hlsUrl).toBe('https://cdn.example.com/normal-fallback.m3u8');
    fetchMock.mockRestore();
  });

  it('live-detail 요청 시 credentials: include를 전달하고 category 및 adult 속성을 파싱한다', async () => {
    const mockDetail = {
      content: {
        liveTitle: '19금 방송 테스트',
        liveImageUrl: 'https://example.com/thumb_{type}.jpg',
        openDate: '2026-10-31 06:00:00',
        liveCategoryValue: '리그 오브 레전드',
        adult: true,
        livePlaybackJson: JSON.stringify({
          media: [{ mediaId: 'HLS', protocol: 'HLS', path: 'https://cdn.example.com/adult.m3u8' }],
        }),
      },
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockDetail,
    } as unknown as Response);

    const detail = await getLiveDetail('adult-channel');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.chzzk.naver.com/service/v2/channels/adult-channel/live-detail',
      { credentials: 'include' }
    );
    expect(detail.category).toBe('리그 오브 레전드');
    expect(detail.adult).toBe(true);
    expect(detail.hlsUrl).toBe('https://cdn.example.com/adult.m3u8');
    fetchMock.mockRestore();
  });

  it('liveCategoryValue가 없는 경우 liveCategory 속성으로 안전하게 폴백한다', async () => {
    const mockDetail = {
      content: {
        liveCategory: 'talk',
      },
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockDetail,
    } as unknown as Response);

    const detail = await getLiveDetail('talk-channel');
    expect(detail.category).toBe('talk');
    expect(detail.adult).toBe(false);
    fetchMock.mockRestore();
  });
});

describe('calculatePreviewPosition (올인원 뷰포트 짤림 방지 위치 보정)', () => {
  it('뷰포트 하단을 벗어날 경우 하단 여백(12px)을 남기고 위로 끌어올린다', () => {
    // 뷰포트 높이 800, 프리뷰 높이 340, 앵커 상단 650 (미보정 시 650 + 340 = 990으로 하단 190px 잘림)
    const anchorRect = { top: 650, bottom: 690, left: 0, right: 200 };
    const pos = calculatePreviewPosition(anchorRect, 440, 340, 1920, 800, 12);

    expect(pos.left).toBe(208); // 200 + 8
    // top + 340 = 800 - 12 = 788 -> top = 448
    expect(pos.top).toBe(448);
    expect(pos.top + 340).toBe(788);
  });

  it('앵커가 상단 경계보다 위에 있거나 여백 미만일 경우 최소 패딩(12px)으로 클램핑한다', () => {
    const anchorRect = { top: -20, bottom: 20, left: 0, right: 200 };
    const pos = calculatePreviewPosition(anchorRect, 440, 340, 1920, 800, 12);
    expect(pos.top).toBe(12);
  });

  it('오른쪽 화면 밖으로 넘칠 경우 앵커 좌측으로 반전 배치한다', () => {
    // 뷰포트 너비 1000, 앵커 right 800 (800 + 8 + 440 = 1248 > 1000)
    const anchorRect = { top: 100, bottom: 140, left: 600, right: 800 };
    const pos = calculatePreviewPosition(anchorRect, 440, 340, 1000, 800, 12);

    // 앵커 좌측 배치: 600 - 440 - 8 = 152
    expect(pos.left).toBe(152);
    expect(pos.top).toBe(100);
  });
});

describe('GRID(P2P) p2pPath 직결 CDN 복호화 및 우회', () => {
  const toUrlSafeBase64 = (raw: string): string =>
    Buffer.from(raw, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  it('p2pPath 의 cdn_url 을 디코딩하고 max-bitrate 파라미터를 제거한다', () => {
    const directUrl = 'https://livecloud.pstatic.net/stream/playlist.m3u8?hd=1&max-bitrate=4000&token=abc';
    const p2pPath = `p2p://grid?cdn_url=${toUrlSafeBase64(directUrl)}`;

    expect(directUrlFromP2pPath(p2pPath)).toBe('https://livecloud.pstatic.net/stream/playlist.m3u8?hd=1&token=abc');
  });

  it('신뢰되지 않은 호스트나 비-HTTPS URL 은 거부한다', () => {
    const evilUrl = 'https://evil.example.com/stream/playlist.m3u8';
    const httpUrl = 'http://livecloud.pstatic.net/stream/playlist.m3u8';
    expect(directUrlFromP2pPath(`p2p://grid?cdn_url=${toUrlSafeBase64(evilUrl)}`)).toBeNull();
    expect(directUrlFromP2pPath(`p2p://grid?cdn_url=${toUrlSafeBase64(httpUrl)}`)).toBeNull();
  });

  it('getLiveDetail 이 gridBypass 활성 시 p2pPath 직결 주소를 우선 사용한다', async () => {
    const directUrl = 'https://livecloud.pstatic.net/direct/1080p.m3u8?max-bitrate=2000';
    const p2pPath = `p2p://grid?cdn_url=${toUrlSafeBase64(directUrl)}`;
    const mockDetail = {
      content: {
        status: 'OPEN',
        channel: { channelName: '테스트채널' },
        livePlaybackJson: JSON.stringify({
          media: [
            {
              mediaId: 'LLHLS',
              protocol: 'HLS',
              latency: 'lowLatency',
              path: 'https://low.pstatic.net/480p.m3u8',
              p2pPath,
            },
          ],
        }),
      },
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockDetail,
    } as unknown as Response);

    const detail = await getLiveDetail('grid-channel', { gridBypass: true });
    expect(detail.hlsUrl).toBe('https://livecloud.pstatic.net/direct/1080p.m3u8');
    expect(detail.channelName).toBe('테스트채널');
    expect(detail.status).toBe('OPEN');
    fetchMock.mockRestore();
  });

  it('fetchFollowingLiveChannels 가 파티 방송을 포함한 팔로잉 생방송 목록을 반환하고 종료된 방송은 제외한다', async () => {
    const mockRes = {
      content: {
        followingList: [
          {
            channelId: 'AAAA1111AAAA1111AAAA1111AAAA1111',
            channel: { channelName: '파티방송', channelImageUrl: 'https://img.example.com/p.png' },
            liveInfo: { status: 'OPEN', watchParty: { partyId: 'wp-1' } },
          },
          {
            channelId: 'bbbb2222bbbb2222bbbb2222bbbb2222',
            streamer: { channelName: '종료방송', openLive: false },
            liveInfo: { status: 'CLOSE' },
          },
        ],
      },
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockRes,
    } as unknown as Response);

    const list = await fetchFollowingLiveChannels();
    expect(fetchMock).toHaveBeenCalledWith('https://api.chzzk.naver.com/service/v1/channels/followings/live', {
      credentials: 'include',
    });
    expect(list).toEqual([
      {
        channelId: 'aaaa1111aaaa1111aaaa1111aaaa1111',
        channelName: '파티방송',
        channelImageUrl: 'https://img.example.com/p.png',
      },
    ]);
    fetchMock.mockRestore();
  });

  it('fetchFollowingLiveChannels 실패 시 null 을 반환한다', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
    } as unknown as Response);

    expect(await fetchFollowingLiveChannels()).toBeNull();
    fetchMock.mockRestore();
  });
});
