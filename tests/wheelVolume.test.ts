import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  WHEEL_VOLUME_DELTA_PER_STEP,
  WHEEL_VOLUME_STEP,
  WHEEL_VOLUME_TOOLTIP_ID,
  refreshWheelVolume,
  resetWheelVolume,
  setWheelVolumeEnabled,
} from '../src/feature/wheelVolume';

type Player = {
  container: HTMLElement;
  video: HTMLVideoElement;
  button: HTMLElement | null;
  slider: HTMLElement | null;
  nativeTooltip: HTMLElement | null;
  volumeBar: HTMLElement;
};

const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  }) as DOMRect;

const setupPlayer = (options: { id?: string; volume?: number; muted?: boolean; controls?: boolean } = {}): Player => {
  const id = options.id ?? 'live_player_layout';
  const controls = options.controls ?? true;
  document.body.innerHTML = `
    <div id="${id}">
      <div class="pzp-pc">
        <video class="webplayer-internal-video"></video>
        ${
          controls
            ? `<div class="pzp-pc__volume-control">
                <button class="pzp-pc__volume-button">
                  <span class="pzp-button__tooltip" style="position: relative; top: -52px; font-family: -apple-system, 'Malgun Gothic', Arial, sans-serif; font-size: 13px; font-weight: 400; line-height: normal; letter-spacing: normal; padding: 6px 12px; border-radius: 14px; background-color: rgba(0, 0, 0, 0.6); color: rgb(255, 255, 255);">음소거 해제 (m)</span>
                </button>
                <div class="pzp-pc__volume-slider" role="slider"></div>
              </div>`
            : ''
        }
      </div>
    </div>`;

  const container = document.getElementById(id);
  if (!container) throw new Error('player container not found');
  const video = container.querySelector('video');
  if (!video) throw new Error('video not found');

  const button = container.querySelector<HTMLElement>('.pzp-pc__volume-button');
  const slider = container.querySelector<HTMLElement>('.pzp-pc__volume-slider');
  const nativeTooltip = container.querySelector<HTMLElement>('.pzp-button__tooltip');
  const control = container.querySelector<HTMLElement>('.pzp-pc__volume-control');
  const volumeBar = slider ?? control ?? button ?? container;

  if (button) button.getBoundingClientRect = () => rect(142, 306, 36, 36);
  if (slider) slider.getBoundingClientRect = () => rect(184, 319, 100, 10);
  if (nativeTooltip) nativeTooltip.getBoundingClientRect = () => rect(106, 254, 108, 29);
  if (control) control.getBoundingClientRect = () => rect(142, 306, 142, 36);

  video.volume = options.volume ?? 0.5;
  video.muted = options.muted ?? false;
  refreshWheelVolume();

  return { container, video, button, slider, nativeTooltip, volumeBar };
};

const wheel = (target: EventTarget, deltaY: number, init: WheelEventInit = {}): WheelEvent => {
  const event = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};

const tooltip = (): HTMLElement | null => document.getElementById(WHEEL_VOLUME_TOOLTIP_ID);

const originalFullscreenDescriptor = Object.getOwnPropertyDescriptor(document, 'fullscreenElement');

const setFullscreenElement = (element: Element | null): void => {
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    get: () => element,
  });
};

beforeEach(() => {
  resetWheelVolume();
});

afterEach(() => {
  resetWheelVolume();
  document.body.replaceChildren();
  if (originalFullscreenDescriptor) {
    Object.defineProperty(document, 'fullscreenElement', originalFullscreenDescriptor);
  } else {
    delete (document as Document & { fullscreenElement?: Element | null }).fullscreenElement;
  }
  vi.useRealTimers();
});

describe('마우스 휠 음량 조절', () => {
  it('휠 한 칸당 5%씩 내리고 퍼센트 툴팁을 표시한다', () => {
    const { volumeBar, video } = setupPlayer({ volume: 0.5 });

    wheel(volumeBar, WHEEL_VOLUME_DELTA_PER_STEP);

    expect(video.volume).toBeCloseTo(0.5 - WHEEL_VOLUME_STEP, 5);
    expect(tooltip()?.classList.contains('is-visible')).toBe(true);
    expect(tooltip()?.textContent).toBe('45%');
  });

  it('휠을 위로 굴리면 올리고 100%에서 멈춘다', () => {
    const { volumeBar, video } = setupPlayer({ volume: 0.98 });

    wheel(volumeBar, -WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBe(1);

    wheel(volumeBar, -WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBe(1);
    expect(tooltip()?.textContent).toBe('100%');
  });

  it('트랙패드처럼 작은 delta 도 누적해서 한 스텝으로 만든다', () => {
    const { volumeBar, video } = setupPlayer({ volume: 0.5 });
    const small = WHEEL_VOLUME_DELTA_PER_STEP / 5;

    for (let i = 0; i < 4; i++) wheel(volumeBar, small);
    expect(video.volume).toBeCloseTo(0.5, 5);

    wheel(volumeBar, small);
    expect(video.volume).toBeCloseTo(0.45, 5);
  });

  it('방향이 바뀌면 쌓아둔 delta 를 버린다', () => {
    const { volumeBar, video } = setupPlayer({ volume: 0.5 });

    wheel(volumeBar, 80);
    wheel(volumeBar, -20);
    expect(video.volume).toBeCloseTo(0.5, 5);

    wheel(volumeBar, -80);
    expect(video.volume).toBeCloseTo(0.55, 5);
  });

  it('0% 가 되면 음소거하고, 올리면 음소거를 해제한다', () => {
    const { volumeBar, video } = setupPlayer({ volume: 0.03 });

    wheel(volumeBar, WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBe(0);
    expect(video.muted).toBe(true);
    expect(tooltip()?.textContent).toBe('0%');

    wheel(volumeBar, -WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBeCloseTo(WHEEL_VOLUME_STEP, 5);
    expect(video.muted).toBe(false);
    expect(tooltip()?.textContent).toBe('5%');
  });

  it('Ctrl/Meta/Alt/Shift+휠은 기본 동작을 건드리지 않는다', () => {
    const { volumeBar, video } = setupPlayer({ volume: 0.5 });

    const events = [
      wheel(volumeBar, 100, { ctrlKey: true }),
      wheel(volumeBar, 100, { metaKey: true }),
      wheel(volumeBar, 100, { altKey: true }),
      wheel(volumeBar, 100, { shiftKey: true }),
    ];

    for (const event of events) expect(event.defaultPrevented).toBe(false);
    expect(video.volume).toBeCloseTo(0.5, 5);
  });

  it('플레이어 밖에서 굴린 휠은 무시한다', () => {
    const { video } = setupPlayer({ volume: 0.5 });
    const outside = document.createElement('div');
    document.body.appendChild(outside);

    const event = wheel(outside, 100);

    expect(event.defaultPrevented).toBe(false);
    expect(video.volume).toBeCloseTo(0.5, 5);
  });

  it('플레이어 안이어도 볼륨바 밖에서 굴린 휠은 무시한다', () => {
    const { container, video } = setupPlayer({ volume: 0.5 });

    const event = wheel(video, 100);

    expect(container.contains(video)).toBe(true);
    expect(event.defaultPrevented).toBe(false);
    expect(video.volume).toBeCloseTo(0.5, 5);
  });

  it('볼륨 피드백 배지처럼 이름에 volume 이 들어간 다른 요소는 무시한다', () => {
    const { container, video } = setupPlayer({ volume: 0.5 });
    const feedback = document.createElement('div');
    feedback.className = 'pzp-pc__volume-feedback';
    container.querySelector('.pzp-pc')?.appendChild(feedback);

    const event = wheel(feedback, 100);

    expect(event.defaultPrevented).toBe(false);
    expect(video.volume).toBeCloseTo(0.5, 5);
  });

  it('볼륨 버튼 위에서 굴린 휠도 음량을 조절한다', () => {
    const { button, video } = setupPlayer({ volume: 0.5 });
    if (!button) throw new Error('volume button not found');

    wheel(button, 100);

    expect(video.volume).toBeCloseTo(0.45, 5);
  });

  it('광고 영상 대신 메인 영상의 음량을 바꾼다', () => {
    document.body.innerHTML = `
      <div id="live_player_layout">
        <div class="pzp-pc">
          <div data-role="adVideoContainerEl"><video data-role="videoEl"></video></div>
          <video class="webplayer-internal-video"></video>
          <div class="pzp-pc__volume-control">
            <div class="pzp-pc__volume-slider" role="slider"></div>
          </div>
        </div>
      </div>`;

    const container = document.getElementById('live_player_layout')!;
    const adVideo = container.querySelector<HTMLVideoElement>('[data-role="adVideoContainerEl"] video')!;
    const mainVideo = container.querySelector<HTMLVideoElement>('.webplayer-internal-video')!;
    const volumeBar = container.querySelector<HTMLElement>('.pzp-pc__volume-slider')!;
    adVideo.volume = 0.9;
    mainVideo.volume = 0.4;
    refreshWheelVolume();

    wheel(volumeBar, 100);

    expect(mainVideo.volume).toBeCloseTo(0.35, 5);
    expect(adVideo.volume).toBeCloseTo(0.9, 5);
  });

  it('영상이 없으면 휠 기본 동작을 막지 않는다', () => {
    document.body.innerHTML = `
      <div id="live_player_layout">
        <div class="pzp-pc">
          <div class="pzp-pc__volume-control">
            <div class="pzp-pc__volume-slider" role="slider"></div>
          </div>
        </div>
      </div>`;
    const container = document.getElementById('live_player_layout')!;
    const volumeBar = container.querySelector<HTMLElement>('.pzp-pc__volume-slider')!;
    refreshWheelVolume();

    const event = wheel(volumeBar, 100);

    expect(event.defaultPrevented).toBe(false);
  });

  it('툴팁은 잠시 뒤 자동으로 사라진다', () => {
    vi.useFakeTimers();
    const { volumeBar } = setupPlayer({ volume: 0.5 });

    wheel(volumeBar, 100);
    expect(tooltip()?.classList.contains('is-visible')).toBe(true);

    vi.advanceTimersByTime(500);
    expect(tooltip()?.classList.contains('is-visible')).toBe(true);

    vi.advanceTimersByTime(400);
    expect(tooltip()?.classList.contains('is-visible')).toBe(false);
  });

  it('설정을 끄면 휠을 무시하고 툴팁도 제거한다', () => {
    const { volumeBar, video } = setupPlayer({ volume: 0.5 });

    wheel(volumeBar, 100);
    expect(tooltip()).not.toBeNull();

    setWheelVolumeEnabled(false);
    expect(tooltip()).toBeNull();

    const event = wheel(volumeBar, 100);
    expect(event.defaultPrevented).toBe(false);
    expect(video.volume).toBeCloseTo(0.45, 5);

    setWheelVolumeEnabled(true);
    wheel(volumeBar, 100);
    expect(video.volume).toBeCloseTo(0.4, 5);
    expect(tooltip()?.classList.contains('is-visible')).toBe(true);
  });

  it('VOD 플레이어(#player_layout)에도 붙는다', () => {
    const { volumeBar, video } = setupPlayer({ id: 'player_layout', volume: 0.5 });

    wheel(volumeBar, -100);

    expect(video.volume).toBeCloseTo(0.55, 5);
  });

  it('플레이어 컨테이너가 교체되면 새 컨테이너에 다시 붙인다', () => {
    const first = setupPlayer({ volume: 0.5 });
    wheel(first.volumeBar, 100);
    expect(first.video.volume).toBeCloseTo(0.45, 5);

    first.container.remove();
    const second = setupPlayer({ volume: 0.5 });

    wheel(second.volumeBar, -100);
    expect(second.video.volume).toBeCloseTo(0.55, 5);
  });
});

describe('볼륨 퍼센트 툴팁', () => {
  it('치지직 기본 툴팁 스타일을 복사한다', () => {
    const { volumeBar } = setupPlayer({ volume: 0.5 });

    wheel(volumeBar, 100);

    const element = tooltip();
    expect(element?.style.fontSize).toBe('13px');
    expect(element?.style.fontWeight).toBe('400');
    expect(element?.style.padding).toBe('6px 12px');
    expect(element?.style.borderRadius).toBe('14px');
    expect(element?.style.backgroundColor).toBe('rgba(0, 0, 0, 0.6)');
    expect(element?.style.color).toBe('rgb(255, 255, 255)');
  });

  it('볼륨 슬라이더 시작점에서 40px 떨어진 위에 고정한다', () => {
    const { volumeBar } = setupPlayer({ volume: 0.5 });

    wheel(volumeBar, 100);

    // 슬라이더 left 184 + 40 = 224, 버튼 top 306 - (네이티브 top -52 - 높이 29) = 283
    expect(tooltip()?.style.left).toBe('224px');
    expect(tooltip()?.style.top).toBe('283px');
  });

  it('툴팁을 화면(body)에 fixed 로 붙인다', () => {
    const { volumeBar } = setupPlayer({ volume: 0.5 });

    wheel(volumeBar, 100);

    expect(tooltip()?.parentElement).toBe(document.body);
  });

  it('전체화면에서는 전체화면 요소 안에 붙인다', () => {
    const { container, volumeBar } = setupPlayer({ volume: 0.5 });
    setFullscreenElement(container);

    wheel(volumeBar, 100);

    expect(tooltip()?.parentElement).toBe(container);
  });

  it('볼륨 컨트롤이 없으면 휠 음량 조절을 하지 않는다', () => {
    const { container, video } = setupPlayer({ volume: 0.5, controls: false });

    const event = wheel(container, 100);

    expect(event.defaultPrevented).toBe(false);
    expect(video.volume).toBeCloseTo(0.5, 5);
    expect(tooltip()).toBeNull();
  });

  it('음량 노멀라이제이션(65% 상한)이 걸린 클립에서도 100% UI 비율을 유지해 슬라이더가 넘치지 않는다', () => {
    const GAIN = 0.65;
    document.body.innerHTML = `
      <div class="pzp-pc">
        <video></video>
        <div class="pzp-pc__volume-control">
          <button class="pzp-pc__volume-button" aria-label="음소거"></button>
          <div class="pzp-pc__volume-slider" role="slider" aria-valuenow="100" aria-valuemax="100">
            <input class="pzp-ui-slider__aria-range" type="range" max="1" value="1" />
            <div class="pzp-ui-slider__handler-wrap" style="left: 100%"></div>
          </div>
        </div>
      </div>`;

    const video = document.querySelector('video')!;
    const button = document.querySelector<HTMLElement>('.pzp-pc__volume-button')!;
    const slider = document.querySelector<HTMLElement>('.pzp-pc__volume-slider')!;
    const rangeInput = slider.querySelector<HTMLInputElement>('.pzp-ui-slider__aria-range')!;
    const handlerWrap = slider.querySelector<HTMLElement>('.pzp-ui-slider__handler-wrap')!;

    // PZP 마우스 드래그 최대 상태(UI 100%, 실제 video.volume = 0.65) 및 volumechange 시 PZP 동기화 모사
    video.volume = GAIN;
    video.addEventListener('volumechange', () => {
      const ui = video.muted ? 0 : video.volume / GAIN;
      rangeInput.value = String(ui);
      slider.setAttribute('aria-valuenow', String(Math.round(ui * 100)));
      handlerWrap.style.left = `${ui * 100}%`;
    });

    refreshWheelVolume();

    // 100% 상태에서 위로 굴려도 실제 video.volume 이 0.65 를 넘지 않아 슬라이더가 100% 바깥으로 튀지 않아야 한다.
    wheel(button, -WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBeCloseTo(0.65, 4);
    expect(Number(rangeInput.value)).toBeLessThanOrEqual(1);
    expect(handlerWrap.style.left).toBe('100%');
    expect(tooltip()?.textContent).toBe('100%');

    // 아래로 두 번(95% → 90%) 굴릴 때 노멀라이즈 비율이 유지되어야 한다.
    wheel(button, WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBeCloseTo(0.95 * GAIN, 4);
    expect(tooltip()?.textContent).toBe('95%');

    wheel(button, WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBeCloseTo(0.9 * GAIN, 4);
    expect(tooltip()?.textContent).toBe('90%');

    // 0% 로 음소거했다가 다시 올려도 5% * 0.65 로 복귀한다.
    for (let i = 0; i < 18; i++) wheel(button, WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.muted).toBe(true);
    expect(tooltip()?.textContent).toBe('0%');

    wheel(button, -WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.muted).toBe(false);
    expect(video.volume).toBeCloseTo(0.05 * GAIN, 4);
    expect(tooltip()?.textContent).toBe('5%');
  });

  it('step 없는 aria-range(max=1)가 50%에서 1을 반환해도 핸들 위치·aria-valuenow 기준으로 55%→100%까지 정상 조절된다', () => {
    document.body.innerHTML = `
      <div id="live_player_layout">
        <div class="pzp-pc">
          <video class="webplayer-internal-video"></video>
          <div class="pzp-pc__volume-control">
            <button class="pzp-pc__volume-button" aria-label="음소거"></button>
            <div class="pzp-pc__volume-slider" role="slider" aria-valuenow="50" aria-valuemax="100">
              <input class="pzp-ui-slider__aria-range" type="range" max="1" value="0.5" />
              <div class="pzp-ui-slider__handler-wrap" style="left: 50%"></div>
            </div>
          </div>
        </div>
      </div>`;

    const video = document.querySelector('video')!;
    const button = document.querySelector<HTMLElement>('.pzp-pc__volume-button')!;
    const slider = document.querySelector<HTMLElement>('.pzp-pc__volume-slider')!;
    const rangeInput = slider.querySelector<HTMLInputElement>('.pzp-ui-slider__aria-range')!;
    const handlerWrap = slider.querySelector<HTMLElement>('.pzp-ui-slider__handler-wrap')!;

    // 실제 Chrome HTML5 <input type="range" max="1"> 은 기본 step=1 이라 0.5 가 "1" 로 양자화된다. (jsdom 은 미적용이므로 직접 재현)
    rangeInput.value = '1';

    video.volume = 0.5;
    video.addEventListener('volumechange', () => {
      rangeInput.value = video.volume >= 0.5 ? '1' : '0';
      slider.setAttribute('aria-valuenow', String(Math.round(video.volume * 100)));
      handlerWrap.style.left = `${Math.round(video.volume * 10000) / 100}%`;
    });

    refreshWheelVolume();

    wheel(button, -WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBeCloseTo(0.55, 5);
    expect(tooltip()?.textContent).toBe('55%');
    expect(handlerWrap.style.left).toBe('55%');

    for (let i = 0; i < 9; i++) wheel(button, -WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBeCloseTo(1, 5);
    expect(tooltip()?.textContent).toBe('100%');
    expect(handlerWrap.style.left).toBe('100%');
  });
});
