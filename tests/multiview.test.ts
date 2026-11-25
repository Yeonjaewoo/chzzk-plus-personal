import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MULTIVIEW_GRID_SIZE_DEFAULT,
  MULTIVIEW_SUB_QUALITY_DEFAULT,
  normalizeMultiviewGridSize,
  normalizeMultiviewSubQuality,
} from '../src/constants/storage';
import { computeMultiviewSlots, pickSubHlsLevel, readSidebarLiveChannels } from '../src/utils/multiviewLayout';

const hlsInstances: Array<{
  loadSource: ReturnType<typeof vi.fn>;
  attachMedia: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
  nextLevel: number;
  levels: Array<{ height: number }>;
}> = [];

vi.mock('hls.js', () => {
  class MockHls {
    static isSupported = () => true;
    static Events = { MANIFEST_PARSED: 'hlsManifestParsed' };
    levels = [{ height: 360 }, { height: 480 }, { height: 720 }, { height: 1080 }];
    nextLevel = -1;
    private handlers = new Map<string, () => void>();
    loadSource = vi.fn();
    attachMedia = vi.fn();
    destroy = vi.fn();
    on = vi.fn((event: string, cb: () => void) => {
      this.handlers.set(event, cb);
    });

    constructor() {
      hlsInstances.push(this);
    }

    triggerParsed() {
      this.handlers.get('hlsManifestParsed')?.();
    }
  }
  return { default: MockHls };
});

import {
  __getMultiviewStateForTest,
  __resetMultiviewForTest,
  addSubChannel,
  enterMultiview,
  exitMultiview,
  mountMultiviewToggleButton,
  MULTIVIEW_TOGGLE_BTN_ID,
  reconcileMultiview,
} from '../src/feature/multiview';

const CHANNEL_MAIN = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const CHANNEL_SUB1 = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const CHANNEL_SUB2 = 'cccccccccccccccccccccccccccccccc';

const setupLiveDom = (channelId: string) => {
  window.history.replaceState(null, '', `/live/${channelId}`);
  document.body.innerHTML = `
    <div id="layout-body">
      <main>
        <div id="mv-host-wrap">
          <div id="mv-main-wrap">
            <div id="mv-inner">
              <div id="live_player_layout">
                <video class="webplayer-internal-video"></video>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  `;
};

const mockLiveDetailFetch = () => {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
    const url = String(input);
    const idMatch = url.match(/channels\/([0-9a-f]{32})\/live-detail/i);
    const id = idMatch ? idMatch[1] : 'unknown';
    return {
      ok: true,
      json: async () => ({
        content: {
          status: 'OPEN',
          liveTitle: `방송 ${id.slice(0, 4)}`,
          channel: { channelName: `스트리머_${id.slice(0, 4)}` },
          livePlaybackJson: JSON.stringify({
            media: [
              {
                mediaId: 'LLHLS',
                protocol: 'HLS',
                latency: 'lowLatency',
                path: `https://livecloud.pstatic.net/${id}.m3u8`,
              },
            ],
          }),
        },
      }),
    } as unknown as Response;
  });
};

describe('multiview pure layout and helpers', () => {
  it('격자 크기(2/3/4)에 따른 서브 슬롯 개수와 L자 좌표를 정확히 계산한다', () => {
    const s2 = computeMultiviewSlots(2);
    expect(s2).toHaveLength(3);
    expect(s2[0]).toMatchObject({ col: 1, row: 0, leftPct: 50, topPct: 0, sizePct: 50, isBottomRow: false });
    expect(s2[1]).toMatchObject({ col: 0, row: 1, leftPct: 0, topPct: 50, sizePct: 50, isBottomRow: true });
    expect(s2[2]).toMatchObject({ col: 1, row: 1, leftPct: 50, topPct: 50, sizePct: 50, isBottomRow: true });

    expect(computeMultiviewSlots(3)).toHaveLength(5);
    expect(computeMultiviewSlots(4)).toHaveLength(7);
  });

  it('서브 화면 화질 모드에 따라 적절한 HLS 레벨을 선택한다', () => {
    const levels = [{ height: 360 }, { height: 480 }, { height: 720 }, { height: 1080 }];
    expect(pickSubHlsLevel(levels, 'auto', 300)).toBe(0);
    expect(pickSubHlsLevel(levels, 'auto', 450)).toBe(1);
    expect(pickSubHlsLevel(levels, 'auto', 900)).toBe(1); // auto 는 최대 480p 캡
    expect(pickSubHlsLevel(levels, '720', 300)).toBe(2);
    expect(pickSubHlsLevel(levels, '1080', 300)).toBe(3);
    expect(pickSubHlsLevel([], 'auto', 300)).toBe(-1);
  });

  it('스토리지 설정 정규화 함수가 잘못된 값을 기본값으로 복원한다', () => {
    expect(normalizeMultiviewGridSize('3')).toBe(3);
    expect(normalizeMultiviewGridSize(4)).toBe(4);
    expect(normalizeMultiviewGridSize('99')).toBe(MULTIVIEW_GRID_SIZE_DEFAULT);
    expect(normalizeMultiviewSubQuality('720')).toBe('720');
    expect(normalizeMultiviewSubQuality('invalid')).toBe(MULTIVIEW_SUB_QUALITY_DEFAULT);
  });

  it('팔로잉 nav 의 생방송 채널만 추출하며 LIVE 배지 대신 실제 스트리머 이름을 읽어온다', () => {
    const id1 = '11111111111111111111111111111111';
    const id2 = '22222222222222222222222222222222';
    const idOffline = '33333333333333333333333333333333';
    const idPartner = '44444444444444444444444444444444';

    document.body.innerHTML = `
      <aside id="sidebar">
        <nav aria-label="팔로우">
          <h2>팔로잉</h2>
          <ul>
            <li>
              <a href="/live/${id1}">
                <div class="navigator_profile_1"><img src="https://img.example.com/1.png" /><span>LIVE</span></div>
                <div class="navigator_name_1"><span class="navigator_text_1">스트리머A</span></div>
              </a>
            </li>
            <li>
              <a href="/live/${id2}">
                <div class="navigator_profile_1"><img src="https://img.example.com/2.png" /><span>LIVE</span></div>
                <div class="navigator_name_1"><span class="navigator_text_1">스트리머B</span></div>
              </a>
            </li>
            <li>
              <a href="/channel/${idOffline}">
                <div class="navigator_name_1"><span class="navigator_text_1">오프라인C</span></div>
              </a>
            </li>
            <li>
              <a href="/live/${idPartner}">
                <div class="navigator_profile_1"><span class="party_badge">파티</span></div>
                <div class="navigator_name_1"><span class="navigator_text_1">파티스트리머</span></div>
              </a>
            </li>
          </ul>
        </nav>
        <nav aria-label="파트너 스트리머">
          <ul>
            <li>
              <a href="/live/55555555555555555555555555555555">
                <div class="navigator_profile_1"><img src="https://img.example.com/p.png" /><span>LIVE</span></div>
                <div class="navigator_name_1"><span class="navigator_text_1">파트너D</span></div>
              </a>
            </li>
          </ul>
        </nav>
      </aside>
    `;

    const list = readSidebarLiveChannels(new Set([id1]));
    expect(list).toEqual([
      { channelId: id2, channelName: '스트리머B', channelImageUrl: 'https://img.example.com/2.png' },
      { channelId: idPartner, channelName: '파티스트리머', channelImageUrl: '' },
    ]);
    document.body.innerHTML = '';
  });
});

describe('multiview DOM lifecycle and double-click main swap', () => {
  beforeEach(() => {
    hlsInstances.length = 0;
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
    HTMLMediaElement.prototype.pause = vi.fn();
    setupLiveDom(CHANNEL_MAIN);
    __resetMultiviewForTest();
  });

  afterEach(() => {
    __resetMultiviewForTest();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('멀티뷰 진입 시 host/main 속성, 빈 슬롯(1+3), 툴바가 생성되고 종료 시 깔끔히 정리된다', () => {
    expect(enterMultiview()).toBe(true);
    expect(document.documentElement.classList.contains('czp-mv')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--czp-mv-n')).toBe('2');
    expect(document.getElementById('mv-host-wrap')?.dataset.czpMvHost).toBe('true');
    expect(document.getElementById('mv-main-wrap')?.dataset.czpMvMain).toBe('true');
    expect(document.querySelectorAll('.czp-mv-empty')).toHaveLength(3);
    expect(document.querySelector('.czp-mv-toolbar')).not.toBeNull();

    exitMultiview();
    expect(document.documentElement.classList.contains('czp-mv')).toBe(false);
    expect(document.getElementById('mv-host-wrap')?.dataset.czpMvHost).toBeUndefined();
    expect(document.querySelectorAll('.czp-mv-empty')).toHaveLength(0);
    expect(document.querySelector('.czp-mv-toolbar')).toBeNull();
  });

  it('서브 채널을 추가하고 중복 또는 현재 메인 채널 추가를 무시한다', async () => {
    const fetchMock = mockLiveDetailFetch();

    expect(await addSubChannel(CHANNEL_MAIN)).toBe(false);
    expect(await addSubChannel(CHANNEL_SUB1)).toBe(true);
    expect(await addSubChannel(CHANNEL_SUB1)).toBe(false);
    expect(await addSubChannel(CHANNEL_SUB2)).toBe(true);

    const state = __getMultiviewStateForTest();
    expect(state.subCount).toBe(2);
    expect(document.querySelectorAll('.czp-mv-cell')).toHaveLength(2);
    expect(hlsInstances).toHaveLength(2);
    expect(hlsInstances[0].loadSource).toHaveBeenCalledWith(`https://livecloud.pstatic.net/${CHANNEL_SUB1}.m3u8`);

    fetchMock.mockRestore();
  });

  it('서브 셀 단일 클릭은 전환하지 않고, 더블클릭 시 메인 자리와 맞교환 + pushState/popstate 로 전환한다', async () => {
    const fetchMock = mockLiveDetailFetch();
    await addSubChannel(CHANNEL_SUB1);

    const cell = document.querySelector<HTMLElement>('.czp-mv-cell')!;
    const pushSpy = vi.spyOn(window.history, 'pushState');
    const popSpy = vi.fn();
    window.addEventListener('popstate', popSpy);

    // 단일 클릭은 무시
    cell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(pushSpy).not.toHaveBeenCalled();

    // 컨트롤 버튼 위 더블클릭도 무시
    const muteBtn = cell.querySelector<HTMLButtonElement>('.czp-mv-mute')!;
    muteBtn.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(pushSpy).not.toHaveBeenCalled();

    // 서브 셀 본체 더블클릭 → SPA 전환 트리거
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
      cb(0);
      return 1;
    });

    cell.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(pushSpy).toHaveBeenCalledWith(null, '', `/live/${CHANNEL_SUB1}`);
    expect(popSpy).toHaveBeenCalledTimes(1);

    // 메인 비디오 loadstart 발생 시 서브 슬롯 0에 기존 메인 채널이 들어온다
    const mainVideo = document.querySelector<HTMLVideoElement>('.webplayer-internal-video')!;
    mainVideo.dispatchEvent(new Event('loadstart', { bubbles: true }));

    // 비동기 getLiveDetail 완료 대기
    await vi.waitFor(() => {
      const state = __getMultiviewStateForTest();
      expect(state.mainChannelId).toBe(CHANNEL_SUB1);
      expect(state.subChannels).toEqual([{ pos: 0, id: CHANNEL_MAIN }]);
    });

    window.removeEventListener('popstate', popSpy);
    fetchMock.mockRestore();
  });

  it('Escape 키 또는 마지막 서브 셀 닫기 시 모든 HLS 인스턴스를 destroy 하고 종료한다', async () => {
    const fetchMock = mockLiveDetailFetch();
    await addSubChannel(CHANNEL_SUB1);
    expect(hlsInstances).toHaveLength(1);

    const closeBtn = document.querySelector<HTMLButtonElement>('.czp-mv-x')!;
    closeBtn.click();

    expect(hlsInstances[0].destroy).toHaveBeenCalledTimes(1);
    expect(__getMultiviewStateForTest().active).toBe(false);

    await addSubChannel(CHANNEL_SUB2);
    expect(__getMultiviewStateForTest().active).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(__getMultiviewStateForTest().active).toBe(false);
    expect(hlsInstances[1].destroy).toHaveBeenCalledTimes(1);

    fetchMock.mockRestore();
  });

  it('멀티뷰 버튼이 네이티브 PZP 툴팁·숨김 클래스 규격을 따르고 상태에 따라 툴팁이 갱신된다', () => {
    const toolbar = document.createElement('div');
    toolbar.className = 'pzp-pc__bottom-buttons-right';
    document.body.appendChild(toolbar);

    mountMultiviewToggleButton(toolbar, true);

    const wrap = document.getElementById(MULTIVIEW_TOGGLE_BTN_ID)!;
    const btn = wrap.querySelector('button')!;
    const tooltip = btn.querySelector('.pzp-button__tooltip.pzp-button__tooltip--top')!;

    expect(btn.hasAttribute('title')).toBe(false);
    expect(btn.className).toBe('pzp-button pzp-setting-button pzp-pc-setting-button pzp-pc__setting-button');
    expect(btn.dataset.active).toBe('false');
    expect(tooltip.textContent).toBe('멀티뷰');

    btn.click();
    expect(btn.dataset.active).toBe('true');
    expect(tooltip.textContent).toBe('멀티뷰 종료');
    expect(btn.querySelector('.czp-mv-toggle-button')?.classList.contains('czp-mv-toggle-button--active')).toBe(true);

    btn.click();
    expect(btn.dataset.active).toBe('false');
    expect(tooltip.textContent).toBe('멀티뷰');
  });

  it('1+3에서 1+5로 배치 변경 시 새 빈 슬롯이 기존 서브 영상을 가리지 않고 DOM 앞에 배치된다', async () => {
    const fetchMock = mockLiveDetailFetch();
    await addSubChannel(CHANNEL_SUB1);
    await addSubChannel(CHANNEL_SUB2);

    const subCells = Array.from(document.querySelectorAll<HTMLElement>('.czp-mv-cell'));
    expect(subCells).toHaveLength(2);
    const originalVideo0 = subCells[0].querySelector('video');

    const gridBtn15 = document.querySelector<HTMLButtonElement>('.czp-mv-toolbar button[data-grid="3"]')!;
    gridBtn15.click();

    expect(document.documentElement.style.getPropertyValue('--czp-mv-n')).toBe('3');
    const empties = Array.from(document.querySelectorAll<HTMLElement>('.czp-mv-empty'));
    const cellsAfter = Array.from(document.querySelectorAll<HTMLElement>('.czp-mv-cell'));
    expect(empties).toHaveLength(5);
    expect(cellsAfter).toHaveLength(2);
    expect(cellsAfter[0].querySelector('video')).toBe(originalVideo0);
    expect(cellsAfter[0].style.left).toBe(`${(100 * 2) / 3}%`);
    expect(cellsAfter[0].style.top).toBe('0%');
    expect(cellsAfter[1].style.left).toBe(`${(100 * 2) / 3}%`);
    expect(cellsAfter[1].style.top).toBe(`${100 / 3}%`);

    for (const emptyEl of empties) {
      for (const cellEl of cellsAfter) {
        expect(emptyEl.compareDocumentPosition(cellEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      }
    }

    fetchMock.mockRestore();
  });

  it('멀티뷰 시청 중 다른 방송으로 수동 이동하거나 호스트가 DOM에서 분리되면 멀티뷰를 자동 종료한다', async () => {
    const fetchMock = mockLiveDetailFetch();
    await addSubChannel(CHANNEL_SUB1);
    expect(__getMultiviewStateForTest().active).toBe(true);
    expect(document.documentElement.classList.contains('czp-mv')).toBe(true);

    // 1) 사이드바 클릭 등으로 URL 이 다른 방송으로 바뀐 경우
    window.history.replaceState(null, '', `/live/${CHANNEL_SUB2}`);
    reconcileMultiview();
    expect(__getMultiviewStateForTest().active).toBe(false);
    expect(document.documentElement.classList.contains('czp-mv')).toBe(false);
    expect(hlsInstances[0].destroy).toHaveBeenCalledTimes(1);

    // 2) URL 은 같더라도 React 리렌더로 기존 호스트가 DOM 에서 떨어져 나간 경우
    setupLiveDom(CHANNEL_MAIN);
    await addSubChannel(CHANNEL_SUB1);
    expect(__getMultiviewStateForTest().active).toBe(true);
    document.getElementById('mv-host-wrap')?.remove();
    reconcileMultiview();
    expect(__getMultiviewStateForTest().active).toBe(false);
    expect(document.documentElement.classList.contains('czp-mv')).toBe(false);

    fetchMock.mockRestore();
  });

  it('더블클릭 전환 중 canvas 스냅샷 커버·사전 조회·moveBefore 재부착이 동작하고 loadeddata 이후 페이드아웃된다', async () => {
    const fetchMock = mockLiveDetailFetch();
    await addSubChannel(CHANNEL_SUB1);
    await addSubChannel(CHANNEL_SUB2);

    const cells = document.querySelectorAll<HTMLElement>('.czp-mv-cell');
    const cell = cells[0];
    const otherCell = cells[1];
    const subVideo = cell.querySelector<HTMLVideoElement>('video')!;
    const mainVideo = document.querySelector<HTMLVideoElement>('.webplayer-internal-video')!;
    Object.defineProperty(subVideo, 'videoWidth', { configurable: true, value: 640 });
    Object.defineProperty(subVideo, 'videoHeight', { configurable: true, value: 360 });
    Object.defineProperty(mainVideo, 'videoWidth', { configurable: true, value: 1280 });
    Object.defineProperty(mainVideo, 'videoHeight', { configurable: true, value: 720 });

    // 나머지 서브 셀의 기존 음량·음소거 상태는 전환 후에도 그대로 유지되어야 한다.
    const otherVideo = otherCell.querySelector<HTMLVideoElement>('video')!;
    otherVideo.volume = 0.4;
    otherVideo.muted = false;

    const drawImageSpy = vi.fn();
    const toDataUrlSpy = vi.fn(() => 'data:image/jpeg;base64,MOCK');
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName.toLowerCase() === 'canvas') {
        (el as HTMLCanvasElement).getContext = vi.fn(() => ({ drawImage: drawImageSpy })) as unknown as HTMLCanvasElement['getContext'];
        (el as HTMLCanvasElement).toDataURL = toDataUrlSpy;
      }
      return el;
    });

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
      cb(0);
      return 1;
    });

    const fetchCountBeforeSwap = fetchMock.mock.calls.length;
    cell.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));

    // 1) 동기 JPEG 인코딩(toDataURL) 없이 canvas 커버가 생성되고, 이전 메인 live-detail 은 즉시 사전 조회된다.
    expect(document.documentElement.classList.contains('czp-mv-swapping')).toBe(true);
    const cover = document.querySelector<HTMLCanvasElement>('.czp-mv-swap-cover');
    expect(cover).toBeInstanceOf(HTMLCanvasElement);
    expect(drawImageSpy).toHaveBeenCalledTimes(2);
    expect(toDataUrlSpy).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.length).toBe(fetchCountBeforeSwap + 1);
    expect(String(fetchMock.mock.calls[fetchCountBeforeSwap][0])).toContain(CHANNEL_MAIN);

    // 2) main 교체 시 host 의 moveBefore 가 지원되면 appendChild 대신 moveBefore 로 서브 셀을 유지 이동한다.
    const hostWrap = document.getElementById('mv-host-wrap')!;
    const prevMainWrap = document.getElementById('mv-main-wrap')!;
    const nextMainWrap = origCreateElement('div');
    nextMainWrap.id = 'mv-main-wrap-next';
    const nextLayout = origCreateElement('div');
    nextLayout.id = 'live_player_layout';
    const nextMainVideo = origCreateElement('video');
    nextMainVideo.className = 'webplayer-internal-video';
    nextLayout.appendChild(nextMainVideo);
    nextMainWrap.appendChild(origCreateElement('div')).appendChild(nextLayout);
    const moveBeforeSpy = vi.fn((node: Node, child: Node | null) => {
      hostWrap.insertBefore(node, child);
    });
    (hostWrap as unknown as { moveBefore: typeof moveBeforeSpy }).moveBefore = moveBeforeSpy;

    prevMainWrap.replaceWith(nextMainWrap);

    await vi.waitFor(() => {
      expect(moveBeforeSpy).toHaveBeenCalled();
    });

    // loadstart 후 loadeddata 발생 → 메인 커버 페이드아웃 시작 및 강등 서브 셀 sub-cover 확인
    nextMainVideo.dispatchEvent(new Event('loadstart', { bubbles: true }));
    expect(document.documentElement.classList.contains('czp-mv-swapping')).toBe(false);

    nextMainVideo.dispatchEvent(new Event('loadeddata', { bubbles: true }));
    expect(document.querySelector('.czp-mv-swap-cover')?.classList.contains('is-fading')).toBe(true);

    await vi.waitFor(() => {
      expect(__getMultiviewStateForTest().mainChannelId).toBe(CHANNEL_SUB1);
    });
    // 사전 조회된 Promise 재사용으로 중복 live-detail 호출이 없어야 한다.
    expect(fetchMock.mock.calls.length).toBe(fetchCountBeforeSwap + 1);

    const demotedCell = document.querySelector<HTMLElement>(`.czp-mv-cell[data-czp-mv-channel="${CHANNEL_MAIN}"]`)!;
    expect(demotedCell.querySelector<HTMLVideoElement>('video')?.muted).toBe(true);
    expect(demotedCell.querySelector('.czp-mv-sub-cover')).toBeInstanceOf(HTMLCanvasElement);
    expect(otherVideo.muted).toBe(false);
    expect(otherVideo.volume).toBe(0.4);

    demotedCell.querySelector<HTMLVideoElement>('video')!.dispatchEvent(new Event('loadeddata'));
    expect(demotedCell.querySelector('.czp-mv-sub-cover')?.classList.contains('is-fading')).toBe(true);

    fetchMock.mockRestore();
  });
});
