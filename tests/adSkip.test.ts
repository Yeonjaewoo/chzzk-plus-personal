import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addMainWorldAdSkipContentScript } from '../scripts/mainWorldContentScript';

const source = readFileSync(resolve(process.cwd(), 'public/ad-skip.js'), 'utf8');
const nativeJsonParse = JSON.parse;
const nativeGetComputedStyle = window.getComputedStyle.bind(window);
const nativeDefineProperty = Object.defineProperty;

/** jsdom 에는 fetch/Response/Headers 가 없으므로 테스트용 최소 구현을 쓴다. */
class TestHeaders {
  private map = new Map<string, string>();

  constructor(init?: Record<string, string>) {
    for (const [key, value] of Object.entries(init ?? {})) this.map.set(key.toLowerCase(), value);
  }

  set(key: string, value: string) {
    this.map.set(key.toLowerCase(), value);
  }

  get(key: string) {
    return this.map.get(key.toLowerCase()) ?? null;
  }

  has(key: string) {
    return this.map.has(key.toLowerCase());
  }

  delete(key: string) {
    this.map.delete(key.toLowerCase());
  }
}

class TestResponse {
  status: number;
  statusText: string;
  headers: TestHeaders;
  private body: string;

  constructor(body: string, init: { status?: number; statusText?: string; headers?: TestHeaders } = {}) {
    this.body = body;
    this.status = init.status ?? 200;
    this.statusText = init.statusText ?? '';
    this.headers = init.headers ?? new TestHeaders();
  }

  get ok() {
    return this.status >= 200 && this.status < 300;
  }

  clone() {
    return new TestResponse(this.body, { status: this.status, statusText: this.statusText, headers: this.headers });
  }

  async text() {
    return this.body;
  }

  async json() {
    return nativeJsonParse(this.body);
  }
}

const nativeTestResponseJson = TestResponse.prototype.json;

const jsonResponse = (value: unknown) =>
  new TestResponse(JSON.stringify(value), { headers: new TestHeaders({ 'content-type': 'application/json' }) });

type AdSkipApi = {
  setEnabled: (value: boolean) => void;
  isEnabled: () => boolean;
  setGridBypass: (value: boolean) => void;
  isGridBypassEnabled: () => boolean;
  hits: () => Array<{ label: string; url: string }>;
  rules: () => string[];
  stats: () => Record<string, number>;
};

const adSkip = () => (window as unknown as { __czpAdSkip: AdSkipApi }).__czpAdSkip;

const toBase64Url = (text: string) =>
  Buffer.from(text, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const p2pPathFor = (directUrl: string) => `/p2p/play?cdn_url=${encodeURIComponent(toBase64Url(directUrl))}`;

/** 각 테스트마다 새 fetch 목 위에 훅을 다시 설치한다. */
function install(fetchMock: ReturnType<typeof vi.fn>) {
  const w = window as unknown as Record<string, unknown>;
  delete w.__czpAdSkipInstalled;
  delete w.__czpAdSkip;
  if (typeof w.__czpKeyboardHandler === 'function') {
    window.removeEventListener('keydown', w.__czpKeyboardHandler as EventListener, true);
    delete w.__czpKeyboardHandler;
  }
  w.fetch = fetchMock;

  // 이전 테스트에서 설치한 훅을 원래 함수로 되돌린 뒤 새로 설치한다.
  JSON.parse = nativeJsonParse;
  Object.defineProperty = nativeDefineProperty;
  delete (Object.prototype as unknown as Record<string, unknown>).POLICY_LIVE_EDGE_THRESHOLD_S;
  Object.defineProperty(TestResponse.prototype, 'json', {
    configurable: true,
    writable: true,
    value: nativeTestResponseJson,
  });
  Object.defineProperty(window, 'getComputedStyle', {
    configurable: true,
    writable: true,
    value: nativeGetComputedStyle,
  });

  (globalThis as unknown as Record<string, unknown>).Headers = TestHeaders;
  (globalThis as unknown as Record<string, unknown>).Response = TestResponse;
  new Function(source).call(window);
}

describe('광고 차단 스크립트', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    install(fetchMock);
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('live-detail 응답에 skipPreRollAd/dab 를 주입한다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ content: { skipPreRollAd: false, dab: true, title: '테스트' } }));

    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/live-detail?channelId=abc');
    const body = await (response as unknown as TestResponse).json();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(body.content).toEqual({ skipPreRollAd: true, dab: false, title: '테스트' });
  });

  it('live-detail 의 중첩 재생 정보에서 P2P/화질 제한/광고 플래그를 제거한다', async () => {
    const directUrl = 'https://nvelop-livecloud.pstatic.net/live/1080p.m3u8?max-bitrate=6000000&token=abc';
    const playback = {
      meta: { p2p: true },
      media: [
        {
          path: 'https://nvelop-livecloud.pstatic.net/media/720p.m3u8?max-bitrate=3000000',
          encodingTrack: [
            {
              path: 'https://nvelop-livecloud.pstatic.net/track/1080p.m3u8?max-bitrate=6000000',
              p2pPath: p2pPathFor(directUrl),
              p2pPathUrlEncoding: 'base64',
            },
            { p2pPath: '/p2p/broken?cdn_url=not-a-url' },
          ],
        },
      ],
      live: { path: 'https://nvelop-livecloud.pstatic.net/live/1080p.m3u8?max-bitrate=6000000' },
      api: [
        { name: 'p2p-api', path: '/p2p/api' },
        { name: 'ok', path: '/ok' },
      ],
      livePollingStatusJson: JSON.stringify({ status: 'PLAYABLE_LOW_RESOLUTION', trafficThrottling: 123 }),
    };
    fetchMock.mockResolvedValue(
      jsonResponse({
        content: {
          dab: true,
          p2pQuality: ['1080p'],
          livePlaybackJson: JSON.stringify(playback),
        },
      }),
    );

    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/live-detail?channelId=abc');
    const body = await (response as unknown as TestResponse).json();
    const content = body.content;
    const next = JSON.parse(content.livePlaybackJson);

    expect(content.dab).toBe(false);
    expect(content.p2pQuality).toEqual([]);
    expect(next.meta).toEqual({ p2p: false });
    expect(next.media[0].path).toBe('https://nvelop-livecloud.pstatic.net/media/720p.m3u8');
    expect(next.media[0].encodingTrack).toHaveLength(1);
    expect(next.media[0].encodingTrack[0].path).toBe('https://nvelop-livecloud.pstatic.net/live/1080p.m3u8?token=abc');
    expect(next.media[0].encodingTrack[0].p2pPath).toBeUndefined();
    expect(next.media[0].encodingTrack[0].p2pPathUrlEncoding).toBeUndefined();
    expect(next.live.path).toBe('https://nvelop-livecloud.pstatic.net/live/1080p.m3u8');
    expect(next.api).toEqual([{ name: 'ok', path: '/ok' }]);
    expect(next.livePollingStatusJson).toBe(JSON.stringify({ status: 'PLAYABLE', trafficThrottling: -1 }));
    expect(adSkip().stats().directTracks).toBeGreaterThan(0);
    expect(adSkip().stats().droppedTracks).toBe(1);
  });

  it('JSON.parse 로 들어온 livePlaybackJson 도 재작성한다', () => {
    const raw = JSON.stringify({
      content: {
        livePlaybackJson: JSON.stringify({
          media: [
            {
              encodingTrack: [
                {
                  p2pPath: p2pPathFor('https://nvelop-livecloud.pstatic.net/live/1080p.m3u8?max-bitrate=6000000'),
                },
              ],
            },
          ],
        }),
      },
    });

    const parsed = JSON.parse(raw);
    const playback = JSON.parse(parsed.content.livePlaybackJson);
    expect(parsed.content.livePlaybackJson).not.toContain('p2pPath');
    expect(playback.media[0].encodingTrack[0].path).toBe('https://nvelop-livecloud.pstatic.net/live/1080p.m3u8');
  });

  it('광고 차단과 GRID 우회를 모두 끄면 JSON.parse 재작성도 멈춘다', () => {
    adSkip().setEnabled(false);
    adSkip().setGridBypass(false);
    const raw = JSON.stringify({
      content: {
        livePlaybackJson: JSON.stringify({ media: [{ encodingTrack: [{ p2pPath: '/p2p/x' }] }] }),
      },
    });

    const parsed = JSON.parse(raw);
    expect(parsed.content.livePlaybackJson).toContain('p2pPath');
  });

  it('GRID 우회만 끄면 JSON.parse 의 P2P 재작성을 멈춘다', () => {
    adSkip().setGridBypass(false);
    const raw = JSON.stringify({
      content: {
        livePlaybackJson: JSON.stringify({ media: [{ encodingTrack: [{ p2pPath: '/p2p/x' }] }] }),
      },
    });

    const parsed = JSON.parse(raw);
    expect(parsed.content.livePlaybackJson).toContain('p2pPath');
  });

  it('GRID 우회를 끄면 광고 재작성은 유지하고 P2P 정보는 보존한다', async () => {
    const directUrl = 'https://nvelop-livecloud.pstatic.net/live/1080p.m3u8?max-bitrate=6000000';
    const p2pPath = p2pPathFor(directUrl);
    adSkip().setGridBypass(false);
    fetchMock.mockResolvedValue(
      jsonResponse({
        content: {
          videoAdScheduleId: 'ad-1',
          adBreaks: [{ id: 1 }],
          livePlaybackJson: JSON.stringify({
            media: [
              {
                encodingTrack: [
                  {
                    path: 'https://nvelop-livecloud.pstatic.net/track/1080p.m3u8?max-bitrate=6000000',
                    p2pPath,
                    p2pPathUrlEncoding: 'base64',
                  },
                ],
              },
            ],
          }),
        },
      }),
    );

    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/chzzk/t/abc');
    const body = await (response as unknown as TestResponse).json();
    const playback = JSON.parse(body.content.livePlaybackJson);

    expect(body.content.videoAdScheduleId).toBeUndefined();
    expect(body.content.adBreaks).toEqual([]);
    expect(playback.media[0].encodingTrack[0].path).toContain('max-bitrate=6000000');
    expect(playback.media[0].encodingTrack[0].p2pPath).toBe(p2pPath);
    expect(playback.media[0].encodingTrack[0].p2pPathUrlEncoding).toBe('base64');
  });

  it('광고 차단을 끄고 GRID 우회를 켜면 P2P 재작성은 유지한다', async () => {
    const directUrl = 'https://nvelop-livecloud.pstatic.net/live/1080p.m3u8?max-bitrate=6000000';
    const p2pPath = p2pPathFor(directUrl);
    adSkip().setEnabled(false);
    adSkip().setGridBypass(true);
    fetchMock.mockResolvedValue(
      jsonResponse({
        content: {
          videoAdScheduleId: 'ad-1',
          adBreaks: [{ id: 1 }],
          livePlaybackJson: JSON.stringify({
            media: [
              {
                encodingTrack: [
                  {
                    path: 'https://nvelop-livecloud.pstatic.net/track/1080p.m3u8?max-bitrate=6000000',
                    p2pPath,
                  },
                ],
              },
            ],
          }),
        },
      }),
    );

    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/chzzk/t/abc');
    const body = await (response as unknown as TestResponse).json();
    const playback = JSON.parse(body.content.livePlaybackJson);

    expect(body.content.videoAdScheduleId).toBe('ad-1');
    expect(body.content.adBreaks).toEqual([{ id: 1 }]);
    expect(playback.media[0].encodingTrack[0].path).toBe('https://nvelop-livecloud.pstatic.net/live/1080p.m3u8');
    expect(playback.media[0].encodingTrack[0].p2pPath).toBeUndefined();
  });

  it('service/t 복호화 평문의 광고 스케줄과 P2P 정보를 재작성한다', async () => {
    const payload = {
      content: {
        videoAdScheduleId: 'ad-1',
        adBreaks: [{ id: 1 }],
        ads: [{ id: 2 }],
        livePlaybackJson: JSON.stringify({
          media: [
            {
              encodingTrack: [
                {
                  p2pPath: p2pPathFor('https://nvelop-livecloud.pstatic.net/live/1080p.m3u8?max-bitrate=6000000'),
                },
              ],
            },
          ],
        }),
      },
    };
    const plaintext = new TextEncoder().encode(JSON.stringify(payload)).buffer;
    const decrypt = vi.fn(async () => plaintext);
    const originalCrypto = Object.getOwnPropertyDescriptor(window, 'crypto');
    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: { subtle: { decrypt } },
    });

    try {
      install(fetchMock);
      const label = new TextEncoder().encode('gfp-tunnel-response-v1');
      const aad = new Uint8Array(40);
      aad[1] = label.length;
      aad.set(label, 2);

      const result = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(12), additionalData: aad, tagLength: 128 },
        {},
        new Uint8Array([1, 2, 3]),
      );
      const body = JSON.parse(new TextDecoder().decode(result));
      const playback = JSON.parse(body.content.livePlaybackJson);

      expect(body.content.videoAdScheduleId).toBeUndefined();
      expect(body.content.adBreaks).toEqual([]);
      expect(body.content.ads).toEqual([]);
      expect(playback.media[0].encodingTrack[0].path).toBe('https://nvelop-livecloud.pstatic.net/live/1080p.m3u8');
      expect(adSkip().stats().tunnelDecrypts).toBe(1);
      expect(adSkip().stats().tunnelRewrites).toBe(1);
    } finally {
      if (originalCrypto) Object.defineProperty(window, 'crypto', originalCrypto);
      else delete (window as unknown as Record<string, unknown>).crypto;
    }
  });

  it('ad-polling 은 네트워크 호출 없이 스텁 응답을 준다', async () => {
    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/ad-polling');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(await (response as unknown as TestResponse).json()).toEqual({ code: 200, message: null, content: null });
  });

  it('display-status 는 광고 표시를 꺼진 상태로 스텁한다', async () => {
    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/display-status');
    const body = await (response as unknown as TestResponse).json();

    expect(body.content.playerAdDisplayResponse).toEqual({ preRoll: false, midRoll: false });
  });

  it('service/t 응답에서 광고 스케줄을 제거한다', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ content: { videoAdScheduleId: 'ad-1', adBreaks: [{ id: 1 }], ads: [{ id: 2 }], foo: 'keep' } }),
    );

    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/chzzk/t/abc');
    const body = await (response as unknown as TestResponse).json();

    expect(body.content).toEqual({ foo: 'keep', adBreaks: [], ads: [] });
  });

  it('my-info 의 playerAdFlag 롤 플래그를 제거한다', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ content: { playerAdFlag: { preRoll: true, midRoll: true, postRoll: true, keep: 1 } } }),
    );

    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/my-info');
    const body = await (response as unknown as TestResponse).json();

    expect(body.content.playerAdFlag).toEqual({ keep: 1 });
  });

  it('배너 이미지 요청은 차단한다', async () => {
    await expect(window.fetch('https://nng-phinf.pstatic.net/MjAyNTAx/MDAxMjM/Banner_test.png')).rejects.toBeInstanceOf(
      TypeError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Veta 광고 요청은 메서드와 무관하게 차단한다', async () => {
    await expect(window.fetch('https://nam.veta.naver.com/gfp/v1?u=p_chzzk_live')).rejects.toBeInstanceOf(TypeError);
    await expect(window.fetch('https://nam.veta.naver.com/v1/unknown-ad-path')).rejects.toBeInstanceOf(TypeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('광고 차단과 GRID 우회를 모두 끄면 원본 요청을 그대로 통과시킨다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ content: { skipPreRollAd: false, dab: true } }));
    adSkip().setEnabled(false);
    adSkip().setGridBypass(false);

    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/live-detail');
    const body = await (response as unknown as TestResponse).json();

    expect(adSkip().isEnabled()).toBe(false);
    expect(adSkip().isGridBypassEnabled()).toBe(false);
    expect(body.content).toEqual({ skipPreRollAd: false, dab: true });
  });

  it('postMessage 로 광고 차단과 GRID 우회를 각각 바꿀 수 있다', async () => {
    window.postMessage({ source: 'czp-ad-skip', enabled: false, gridBypass: false }, '*');
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(adSkip().isEnabled()).toBe(false);
    expect(adSkip().isGridBypassEnabled()).toBe(false);
    expect(document.documentElement.getAttribute('data-czp-ad-skip')).toBe('off');
  });

  it('배너 XHR 은 네트워크로 나가지 않고 error 이벤트를 발생시킨다', async () => {
    const xhr = new XMLHttpRequest();
    const onError = vi.fn();
    xhr.addEventListener('error', onError);
    xhr.open('GET', 'https://nng-phinf.pstatic.net/MjAyNTAx/MDAxMjM/Banner_test.png');
    xhr.send();

    await new Promise(resolve => setTimeout(resolve, 0));
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('ad-polling XHR 은 스텁 본문을 돌려준다', () => {
    class FakeXhr extends EventTarget {
      readyState = 0;
      responseType = '';
      open() {
        this.readyState = 1;
      }
      send() {
        this.readyState = 4;
        this.dispatchEvent(new Event('readystatechange'));
      }
      getResponseHeader() {
        return 'application/json';
      }
    }
    Object.defineProperty(FakeXhr.prototype, 'responseText', { configurable: true, get: () => '' });
    Object.defineProperty(FakeXhr.prototype, 'response', { configurable: true, get: () => null });

    const w = window as unknown as Record<string, unknown>;
    const originalXhr = w.XMLHttpRequest;
    w.XMLHttpRequest = FakeXhr;
    try {
      install(fetchMock);
      const xhr = new XMLHttpRequest();
      xhr.open('GET', '/service/v1/ad-polling');
      xhr.send();

      expect(JSON.parse(xhr.responseText)).toEqual({ code: 200, message: null, content: null });
    } finally {
      w.XMLHttpRequest = originalXhr;
    }
  });

  it('BOM 이 붙은 JSON 응답도 재작성한다', async () => {
    fetchMock.mockResolvedValue(
      new TestResponse('\uFEFF' + JSON.stringify({ content: { skipPreRollAd: false, dab: true } }), {
        headers: new TestHeaders({ 'content-type': 'application/json' }),
      }),
    );

    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/live-detail');
    const body = await (response as unknown as TestResponse).json();

    expect(body.content).toEqual({ skipPreRollAd: true, dab: false });
  });

  it('광고 차단 감지용 클래스는 보이는 것처럼 응답한다', () => {
    const element = document.createElement('div');
    element.className = 'banner_ad_wrapper';
    element.style.display = 'none';
    document.body.appendChild(element);

    const style = window.getComputedStyle(element);
    expect(style.display).toBe('block');
    expect(style.getPropertyValue('display')).toBe('block');
  });

  it('광고 보조 영상을 음소거하고 끝으로 이동시킨다', async () => {
    const container = document.createElement('div');
    container.setAttribute('data-role', 'imaAdContainerEl');
    const video = document.createElement('video');
    let currentTime = 0;
    Object.defineProperty(video, 'currentTime', {
      configurable: true,
      get: () => currentTime,
      set: value => {
        currentTime = value;
      },
    });
    Object.defineProperty(video, 'duration', { configurable: true, value: 12 });
    Object.defineProperty(video, 'paused', { configurable: true, value: true });
    Object.defineProperty(video, 'readyState', { configurable: true, value: 4 });
    const play = vi.fn(() => Promise.resolve());
    Object.defineProperty(video, 'play', { configurable: true, value: play });

    container.appendChild(video);
    document.body.appendChild(container);
    video.dispatchEvent(new Event('play'));
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(video.muted).toBe(true);
    expect(video.volume).toBe(0);
    expect(video.playbackRate).toBe(16);
    expect(currentTime).toBeCloseTo(11.95);
    expect(play).toHaveBeenCalled();
  });

  it('live-playback-json-meta 응답에 tmp: true 와 timeMachine: true 를 주입한다', async () => {
    const playback = {
      meta: { p2p: false },
      live: { protocol: 'live:', timeMachine: false, path: 'https://nvelop-livecloud.pstatic.net/live/1080p.m3u8' },
    };
    fetchMock.mockResolvedValue(
      jsonResponse({
        code: 200,
        content: {
          tmp: false,
          playbackJson: JSON.stringify(playback),
        },
      }),
    );

    const response = await window.fetch(
      'https://api.chzzk.naver.com/service/v1.1/channels/abc/live-playback-json-meta?tm=true',
    );
    const body = await (response as unknown as TestResponse).json();
    expect(body.content.tmp).toBe(true);
    const rewrittenPb = JSON.parse(body.content.playbackJson);
    expect(rewrittenPb.live.timeMachine).toBe(true);
  });

  it('HLS chunklist 응답을 가로채 과거 청크들을 누적하여 m3u8 을 확장한다', async () => {
    const chunklistUrl =
      'https://nvelop-livecloud.pstatic.net/live/hdntl=xxx/1080p/abc_hls_chunklist.m3u8?token=123';
    const cl1 = [
      '#EXTM3U',
      '#EXT-X-VERSION:7',
      '#EXT-X-TARGETDURATION:10',
      '#EXT-X-MEDIA-SEQUENCE:7600',
      '#EXT-X-MAP:URI="init.m4s"',
      '#EXT-X-PROGRAM-DATE-TIME:2026-11-03T00:00:00.000Z',
      '#EXTINF:2.000,',
      'seg_7600.m4v',
      '#EXT-X-PROGRAM-DATE-TIME:2026-11-03T00:00:02.000Z',
      '#EXTINF:2.000,',
      'seg_7601.m4v',
    ].join('\n');

    const cl2 = [
      '#EXTM3U',
      '#EXT-X-VERSION:7',
      '#EXT-X-TARGETDURATION:10',
      '#EXT-X-MEDIA-SEQUENCE:7601',
      '#EXT-X-MAP:URI="init.m4s"',
      '#EXT-X-PROGRAM-DATE-TIME:2026-11-03T00:00:02.000Z',
      '#EXTINF:2.000,',
      'seg_7601.m4v',
      '#EXT-X-PROGRAM-DATE-TIME:2026-11-03T00:00:04.000Z',
      '#EXTINF:2.000,',
      'seg_7602.m4v',
      '#EXT-X-RENDITION-REPORT:URI="../720p/chunklist.m3u8",LAST-MSN=7602,LAST-PART=1',
    ].join('\n');

    fetchMock.mockResolvedValueOnce(
      new TestResponse(cl1, { headers: new TestHeaders({ 'content-type': 'application/x-mpegURL' }) }),
    );
    const resp1 = await window.fetch(chunklistUrl);
    const text1 = await (resp1 as unknown as TestResponse).text();
    expect(text1).toContain('#EXT-X-MEDIA-SEQUENCE:7600');
    expect(text1).toContain('seg_7600.m4v');

    fetchMock.mockResolvedValueOnce(
      new TestResponse(cl2, { headers: new TestHeaders({ 'content-type': 'application/x-mpegURL' }) }),
    );
    const resp2 = await window.fetch(chunklistUrl);
    const text2 = await (resp2 as unknown as TestResponse).text();

    expect(text2).toContain('#EXT-X-MEDIA-SEQUENCE:7600');
    expect(text2).toContain('seg_7600.m4v');
    expect(text2).toContain('seg_7601.m4v');
    expect(text2).toContain('seg_7602.m4v');
    expect(text2).toContain('LAST-MSN=7602');
  });

  it('LL-HLS chunklist 에서 EXT-X-PART 및 PRELOAD-HINT 를 보존하며 누적한다', async () => {
    const chunklistUrl =
      'https://ex-nlive-streaming.navercdn.com/chzzk/lip2_kr/1080p/live_chunklist.m3u8';
    const cl1 = [
      '#EXTM3U',
      '#EXT-X-VERSION:10',
      '#EXT-X-TARGETDURATION:10',
      '#EXT-X-SERVER-CONTROL:CAN-BLOCK-RELOAD=YES,PART-HOLD-BACK=3.051000',
      '#EXT-X-PART-INF:PART-TARGET=1.017000',
      '#EXT-X-MEDIA-SEQUENCE:100',
      '#EXT-X-MAP:URI="1080p_init.m4s"',
      '#EXT-X-PROGRAM-DATE-TIME:2026-11-03T00:00:00.000Z',
      '#EXT-X-PART:DURATION=1.000,URI="part_100_0.m4v"',
      '#EXTINF:2.000,',
      'seg_100.m4v',
      '#EXT-X-PRELOAD-HINT:TYPE=PART,URI="part_101_0.m4v"',
      '#EXT-X-RENDITION-REPORT:URI="../720p/chunklist.m3u8",LAST-MSN=101,LAST-PART=0',
    ].join('\n');

    const cl2 = [
      '#EXTM3U',
      '#EXT-X-VERSION:10',
      '#EXT-X-TARGETDURATION:10',
      '#EXT-X-SERVER-CONTROL:CAN-BLOCK-RELOAD=YES,PART-HOLD-BACK=3.051000',
      '#EXT-X-PART-INF:PART-TARGET=1.017000',
      '#EXT-X-MEDIA-SEQUENCE:101',
      '#EXT-X-MAP:URI="1080p_init.m4s"',
      '#EXT-X-PROGRAM-DATE-TIME:2026-11-03T00:00:02.000Z',
      '#EXT-X-PART:DURATION=1.000,URI="part_101_0.m4v"',
      '#EXTINF:2.000,',
      'seg_101.m4v',
      '#EXT-X-PRELOAD-HINT:TYPE=PART,URI="part_102_0.m4v"',
      '#EXT-X-RENDITION-REPORT:URI="../720p/chunklist.m3u8",LAST-MSN=102,LAST-PART=0',
    ].join('\n');

    fetchMock.mockResolvedValueOnce(
      new TestResponse(cl1, { headers: new TestHeaders({ 'content-type': 'application/x-mpegURL' }) }),
    );
    const resp1 = await window.fetch(chunklistUrl);
    const text1 = await (resp1 as unknown as TestResponse).text();
    expect(text1).toContain('#EXT-X-PRELOAD-HINT:TYPE=PART,URI="part_101_0.m4v"');

    fetchMock.mockResolvedValueOnce(
      new TestResponse(cl2, { headers: new TestHeaders({ 'content-type': 'application/x-mpegURL' }) }),
    );
    const resp2 = await window.fetch(chunklistUrl);
    const text2 = await (resp2 as unknown as TestResponse).text();

    expect(text2).toContain('#EXT-X-MEDIA-SEQUENCE:100');
    expect(text2).toContain('seg_100.m4v');
    expect(text2).toContain('seg_101.m4v');
    expect(text2).toContain('#EXT-X-PRELOAD-HINT:TYPE=PART,URI="part_102_0.m4v"');
    expect(text2).toContain('LAST-MSN=102');
  });

  it('HLS.js 가 XMLHttpRequest onreadystatechange 로 chunklist 를 읽을 때 동기적으로 누적된 응답을 반환한다', () => {
    class FakeXhr extends EventTarget {
      readyState = 0;
      responseType = 'text';
      private _responseText = '';
      onreadystatechange: (() => void) | null = null;
      open() {
        this.readyState = 1;
      }
      send() {
        this.readyState = 4;
        if (this.onreadystatechange) this.onreadystatechange();
        this.dispatchEvent(new Event('readystatechange'));
      }
      getResponseHeader() {
        return 'application/x-mpegURL';
      }
      get responseText() {
        return this._responseText;
      }
      setResponseText(val: string) {
        this._responseText = val;
      }
    }
    Object.defineProperty(FakeXhr.prototype, 'response', {
      configurable: true,
      get(this: FakeXhr) {
        return this.responseText;
      },
    });

    const w = window as unknown as Record<string, unknown>;
    const originalXhr = w.XMLHttpRequest;
    w.XMLHttpRequest = FakeXhr;

    try {
      install(fetchMock);
      const chunklistUrl =
        'https://ex-nlive-streaming.navercdn.com/chzzk/lip2_kr/1080p/xhr_chunklist.m3u8';
      const cl1 = [
        '#EXTM3U',
        '#EXT-X-VERSION:7',
        '#EXT-X-MEDIA-SEQUENCE:500',
        '#EXTINF:2.000,',
        'xhr_500.m4v',
      ].join('\n');
      const cl2 = [
        '#EXTM3U',
        '#EXT-X-VERSION:7',
        '#EXT-X-MEDIA-SEQUENCE:501',
        '#EXTINF:2.000,',
        'xhr_501.m4v',
      ].join('\n');

      let receivedText1 = '';
      const xhr1 = new (w.XMLHttpRequest as typeof FakeXhr)();
      xhr1.setResponseText(cl1);
      xhr1.onreadystatechange = () => {
        if (xhr1.readyState === 4) receivedText1 = xhr1.responseText;
      };
      xhr1.open('GET', chunklistUrl);
      xhr1.send();
      expect(receivedText1).toContain('xhr_500.m4v');

      let receivedText2 = '';
      const xhr2 = new (w.XMLHttpRequest as typeof FakeXhr)();
      xhr2.setResponseText(cl2);
      xhr2.onreadystatechange = () => {
        if (xhr2.readyState === 4) receivedText2 = xhr2.responseText;
      };
      xhr2.open('GET', chunklistUrl);
      xhr2.send();

      expect(receivedText2).toContain('#EXT-X-MEDIA-SEQUENCE:500');
      expect(receivedText2).toContain('xhr_500.m4v');
      expect(receivedText2).toContain('xhr_501.m4v');
    } finally {
      w.XMLHttpRequest = originalXhr;
    }
  });

  it('ArrowLeft / ArrowRight 키 입력 시 비디오를 5초 전후로 되감기/빨리감기하고 시크바 UI만 동기화하며 볼륨바는 건드리지 않는다', () => {
    const layout = document.createElement('pzp-pc-layout');
    document.body.appendChild(layout);

    const video = document.createElement('video');
    layout.appendChild(video);

    // 1. 프로그레스 슬라이더 컨테이너 및 엘리먼트
    const progressContainer = document.createElement('div');
    progressContainer.className = 'pzp-pc__progress-slider';
    layout.appendChild(progressContainer);

    const progressSlider = document.createElement('div');
    progressSlider.className = 'pzp-ui-slider';
    progressContainer.appendChild(progressSlider);

    const progressThumb = document.createElement('div');
    progressThumb.className = 'pzp-ui-slider__handler-wrap';
    progressSlider.appendChild(progressThumb);

    const progressPlayed = document.createElement('div');
    progressPlayed.className = 'pzp-ui-progress__played';
    const progressDiv = document.createElement('div');
    progressDiv.className = 'pzp-ui-progress__div';
    progressPlayed.appendChild(progressDiv);
    progressSlider.appendChild(progressPlayed);

    const progressRangeInput = document.createElement('input');
    progressRangeInput.className = 'pzp-ui-slider__aria-range';
    progressSlider.appendChild(progressRangeInput);

    // 2. 볼륨 조절바 슬라이더 컨테이너 및 엘리먼트 (동일한 pzp-ui-slider 클래스 구조)
    const volumeControl = document.createElement('div');
    volumeControl.className = 'pzp-pc__volume-control';
    layout.appendChild(volumeControl);

    const volumeSliderContainer = document.createElement('div');
    volumeSliderContainer.className = 'pzp-pc__volume-slider';
    volumeControl.appendChild(volumeSliderContainer);

    const volumeSlider = document.createElement('div');
    volumeSlider.className = 'pzp-ui-slider pzp-ui-slider--volume';
    volumeSlider.style.setProperty('--pzp-ui-slider__handle-p', '0.7500');
    volumeSliderContainer.appendChild(volumeSlider);

    const volumeThumb = document.createElement('div');
    volumeThumb.className = 'pzp-ui-slider__handler-wrap';
    volumeThumb.style.left = '75.00%';
    volumeSlider.appendChild(volumeThumb);

    const volumeRangeInput = document.createElement('input');
    volumeRangeInput.className = 'pzp-ui-slider__aria-range';
    volumeRangeInput.value = '75';
    volumeSlider.appendChild(volumeRangeInput);

    let currentTime = 50;
    Object.defineProperty(video, 'currentTime', {
      configurable: true,
      get: () => currentTime,
      set: (val: number) => {
        currentTime = val;
      },
    });
    Object.defineProperty(video, 'duration', { configurable: true, value: 100 });
    Object.defineProperty(video, 'seekable', {
      configurable: true,
      value: {
        length: 1,
        start: () => 0,
        end: () => 100,
      },
    });

    let timeupdateFired = false;
    let seekingFired = false;
    video.addEventListener('timeupdate', () => {
      timeupdateFired = true;
    });
    video.addEventListener('seeking', () => {
      seekingFired = true;
    });

    // 치지직 자체 플레이어의 중복 리스너 모의 (이벤트 전파 차단 시 호출되지 않아야 함)
    let downstreamListenerCalled = false;
    layout.addEventListener('keydown', () => {
      downstreamListenerCalled = true;
      currentTime -= 5; // 중복 호출 시 -10초 결함 유발
    });

    // 왼쪽 방향키: 정확히 5초 뒤로 이동 + 프로그레스 슬라이더만 동기화 + 볼륨바 보존 + 전파 차단
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(currentTime).toBe(45);
    expect(downstreamListenerCalled).toBe(false);
    expect(timeupdateFired).toBe(true);
    expect(seekingFired).toBe(true);

    // 프로그레스바 동기화 확인
    expect(progressSlider.style.getPropertyValue('--pzp-ui-slider__handle-p')).toBe('0.4500');
    expect(progressThumb.style.left).toBe('45.00%');
    expect(progressDiv.style.getPropertyValue('--pzp-ui-progress__scale')).toBe('0.4500');
    expect(progressRangeInput.value).toBe('45');

    // 볼륨 조절바는 전혀 영향받지 않고 기존 75% 유지 확인
    expect(volumeThumb.style.left).toBe('75.00%');
    expect(volumeSlider.style.getPropertyValue('--pzp-ui-slider__handle-p')).toBe('0.7500');
    expect(volumeRangeInput.value).toBe('75');

    // 오른쪽 방향키: 정확히 5초 앞으로 이동 + 볼륨바 보존
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(currentTime).toBe(50);
    expect(downstreamListenerCalled).toBe(false);
    expect(progressSlider.style.getPropertyValue('--pzp-ui-slider__handle-p')).toBe('0.5000');
    expect(progressThumb.style.left).toBe('50.00%');
    expect(volumeThumb.style.left).toBe('75.00%');
    expect(volumeSlider.style.getPropertyValue('--pzp-ui-slider__handle-p')).toBe('0.7500');

    // 입력 폼에 포커스된 경우 동작하지 않음
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(currentTime).toBe(50);
  });

  it('라이브 타임머신 onLive 및 refinedCurrentTime 게터를 되감기 상태(5초 초과)와 동기화한다', () => {
    class MockProgressSlider {
      currentTime = 98.0;
      duration = 100;
      seekable = [0, 100];
      $store = {
        state: { currentTime: 98.0, duration: 100, seekable: [0, 100] },
        getters: { onLive: true },
      };
      _dragging = false;
      sliderThumbPosition = 0;
    }

    Object.defineProperty(MockProgressSlider.prototype, 'onLive', {
      configurable: true,
      get(this: MockProgressSlider) {
        return this.$store.getters.onLive;
      },
    });

    Object.defineProperty(MockProgressSlider.prototype, 'refinedCurrentTime', {
      configurable: true,
      get(this: MockProgressSlider) {
        return this._dragging ? this.sliderThumbPosition : this.onLive ? this.duration : this.currentTime;
      },
    });

    const instance = new MockProgressSlider();

    // 일반 라이브 재생 중(지연 시간 2초 <= 5초): onLive 유지 및 duration 반환
    expect(instance.onLive).toBe(true);
    expect(instance.refinedCurrentTime).toBe(100);

    // 방향키 등으로 되감긴 상태(diff 6.5s > 5초): onLive = false 및 되감긴 위치 반환
    instance.currentTime = 93.5;
    instance.$store.state.currentTime = 93.5;
    expect(instance.onLive).toBe(false);
    expect(instance.refinedCurrentTime).toBe(93.5);

    // 드래그 중: 드래그 임시 위치 보존
    instance._dragging = true;
    instance.sliderThumbPosition = 30;
    expect(instance.refinedCurrentTime).toBe(30);
  });

  it('청크 시퀀스 누락(gap) 발생 시 M3U8 누적 버퍼를 재설정하여 지연시간 왜곡 및 재생 중단을 방지한다', async () => {
    const chunklistUrl =
      'https://ex-nlive-streaming.navercdn.com/chzzk/lip2_kr/1080p/gap_test_chunklist.m3u8';
    const cl1 = [
      '#EXTM3U',
      '#EXT-X-VERSION:7',
      '#EXT-X-MEDIA-SEQUENCE:500',
      '#EXTINF:2.000,',
      'xhr_500.m4v',
    ].join('\n');
    const cl2 = [
      '#EXTM3U',
      '#EXT-X-VERSION:7',
      '#EXT-X-MEDIA-SEQUENCE:501',
      '#EXTINF:2.000,',
      'xhr_501.m4v',
    ].join('\n');
    // 페이지 이동이나 네트워크 지연으로 시퀀스 502~509가 누락되고 510이 도착한 경우
    const cl3 = [
      '#EXTM3U',
      '#EXT-X-VERSION:7',
      '#EXT-X-MEDIA-SEQUENCE:510',
      '#EXTINF:2.000,',
      'xhr_510.m4v',
    ].join('\n');

    fetchMock.mockResolvedValueOnce(new Response(cl1, { status: 200 }));
    const resp1 = await window.fetch(chunklistUrl);
    const text1 = await resp1.text();
    expect(text1).toContain('xhr_500.m4v');

    fetchMock.mockResolvedValueOnce(new Response(cl2, { status: 200 }));
    const resp2 = await window.fetch(chunklistUrl);
    const text2 = await resp2.text();
    expect(text2).toContain('xhr_500.m4v');
    expect(text2).toContain('xhr_501.m4v');

    // 갭 발생 시 이전 조각들과 억지로 이어붙이지 않고 새 시퀀스(510)로 클린 리셋
    fetchMock.mockResolvedValueOnce(new Response(cl3, { status: 200 }));
    const resp3 = await window.fetch(chunklistUrl);
    const text3 = await resp3.text();
    expect(text3).toContain('#EXT-X-MEDIA-SEQUENCE:510');
    expect(text3).toContain('xhr_510.m4v');
    expect(text3).not.toContain('xhr_500.m4v');
  });

  it('페이지 탐색(popstate, pushState) 시 이전 채널의 청크리스트 캐시를 완전히 초기화한다', async () => {
    const chunklistUrl =
      'https://ex-nlive-streaming.navercdn.com/chzzk/lip2_kr/1080p/nav_test_chunklist.m3u8';
    const cl = [
      '#EXTM3U',
      '#EXT-X-VERSION:7',
      '#EXT-X-MEDIA-SEQUENCE:100',
      '#EXTINF:2.000,',
      'seg_100.m4v',
    ].join('\n');

    fetchMock.mockResolvedValueOnce(new Response(cl, { status: 200 }));
    await window.fetch(chunklistUrl);

    expect(adSkip().getAccumulatedChunkCount()).toBeGreaterThan(0);

    // 뒤로가기/앞으로가기 네비게이션 시 캐시가 즉시 비워짐
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(adSkip().getAccumulatedChunkCount()).toBe(0);

    // 다시 청크 적재 후 pushState 로 페이지 전환 시 캐시가 즉시 비워짐
    fetchMock.mockResolvedValueOnce(new Response(cl, { status: 200 }));
    await window.fetch(chunklistUrl);
    expect(adSkip().getAccumulatedChunkCount()).toBeGreaterThan(0);

    history.pushState({}, '', '/live/another_channel');
    expect(adSkip().getAccumulatedChunkCount()).toBe(0);
  });

  it('live-detail 및 status API 페이로드에 timeMachineActive = true를 자동 주입한다', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        content: {
          liveTitle: '테스트 방송',
          status: 'OPEN',
          timeMachineActive: false,
        },
      }),
    );

    const response = await window.fetch('https://api.chzzk.naver.com/service/v2/channels/abc/live-detail');
    const body = await (response as unknown as TestResponse).json();

    expect(body.content.timeMachineActive).toBe(true);
  });

  it('규칙 목록은 7개다', () => {
    expect(adSkip().rules()).toHaveLength(7);
  });

  it('빌드 manifest 에 MAIN world ad-skip 정적 항목을 추가한다', () => {
    const directory = mkdtempSync(join(tmpdir(), 'czp-manifest-'));
    const manifestPath = join(directory, 'manifest.json');
    writeFileSync(manifestPath, JSON.stringify({ content_scripts: [{ js: ['assets/adSkipLoader.ts-loader.js'] }] }));

    try {
      addMainWorldAdSkipContentScript(manifestPath);
      addMainWorldAdSkipContentScript(manifestPath);

      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      const entries = manifest.content_scripts.filter(
        (script: { js?: string[] }) => Array.isArray(script.js) && script.js.includes('ad-skip.js'),
      );

      expect(entries).toHaveLength(1);
      expect(entries[0].run_at).toBe('document_start');
      expect(entries[0].world).toBe('MAIN');
      expect(entries[0].all_frames).toBe(true);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('진단 덤프에 플랫폼·규칙·재생 응답이 포함된다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ content: { skipPreRollAd: false, dab: true } }));
    await window.fetch('https://api.chzzk.naver.com/service/v1/live-detail?channelId=abc');

    const diagnose = (window as unknown as { __czpDiagnose: () => string }).__czpDiagnose;
    const data = JSON.parse(diagnose());

    expect(typeof data.platform).toBe('string');
    expect(data.adSkip.enabled).toBe(true);
    expect(data.adSkip.gridBypass).toBe(true);
    expect(data.adSkip.rules).toHaveLength(7);
    expect(data.adSkip.stats.networkRewrites).toBeGreaterThan(0);
    expect(data.captured).toHaveLength(1);
    expect(data.captured[0].url).toContain('live-detail');
  });
});
