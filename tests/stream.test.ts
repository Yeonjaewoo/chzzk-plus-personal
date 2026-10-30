import { describe, expect, it, vi } from 'vitest';
import { formatUptime, getHlsUrl, getLiveDetail, parseChzzkOpenDate } from '../src/utils/stream';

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
});
