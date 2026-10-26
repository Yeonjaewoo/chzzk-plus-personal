import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const source = readFileSync(resolve(process.cwd(), 'public/ad-skip.js'), 'utf8');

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

  async json() {
    return JSON.parse(this.body);
  }
}

const jsonResponse = (value: unknown) =>
  new TestResponse(JSON.stringify(value), { headers: new TestHeaders({ 'content-type': 'application/json' }) });

type AdSkipApi = {
  setEnabled: (value: boolean) => void;
  isEnabled: () => boolean;
  hits: () => Array<{ label: string; url: string }>;
  rules: () => string[];
};

const adSkip = () => (window as unknown as { __czpAdSkip: AdSkipApi }).__czpAdSkip;

/** 각 테스트마다 새 fetch 목 위에 훅을 다시 설치한다. */
function install(fetchMock: ReturnType<typeof vi.fn>) {
  const w = window as unknown as Record<string, unknown>;
  delete w.__czpAdSkipInstalled;
  delete w.__czpAdSkip;
  w.fetch = fetchMock;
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

  it('live-detail 응답에 skipPreRollAd/dab 를 주입한다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ content: { skipPreRollAd: false, dab: true, title: '테스트' } }));

    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/live-detail?channelId=abc');
    const body = await (response as unknown as TestResponse).json();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(body.content).toEqual({ skipPreRollAd: true, dab: false, title: '테스트' });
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
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('설정을 끄면 원본 요청을 그대로 통과시킨다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ content: { skipPreRollAd: false, dab: true } }));
    adSkip().setEnabled(false);

    const response = await window.fetch('https://api.chzzk.naver.com/service/v1/live-detail');
    const body = await (response as unknown as TestResponse).json();

    expect(adSkip().isEnabled()).toBe(false);
    expect(body.content).toEqual({ skipPreRollAd: false, dab: true });
  });

  it('postMessage 로 설정을 바꿀 수 있다', async () => {
    window.postMessage({ source: 'czp-ad-skip', enabled: false }, '*');
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(adSkip().isEnabled()).toBe(false);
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

  it('규칙 목록은 7개다', () => {
    expect(adSkip().rules()).toHaveLength(7);
  });

  it('진단 덤프에 플랫폼·규칙·재생 응답이 포함된다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ content: { skipPreRollAd: false, dab: true } }));
    await window.fetch('https://api.chzzk.naver.com/service/v1/live-detail?channelId=abc');

    const diagnose = (window as unknown as { __czpDiagnose: () => string }).__czpDiagnose;
    const data = JSON.parse(diagnose());

    expect(typeof data.platform).toBe('string');
    expect(data.adSkip.rules).toHaveLength(7);
    expect(data.captured).toHaveLength(1);
    expect(data.captured[0].url).toContain('live-detail');
  });
});
