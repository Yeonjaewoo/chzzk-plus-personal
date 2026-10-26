import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  WHEEL_VOLUME_DELTA_PER_STEP,
  WHEEL_VOLUME_OSD_ID,
  WHEEL_VOLUME_STEP,
  refreshWheelVolume,
  resetWheelVolume,
  setWheelVolumeEnabled,
} from '../src/feature/wheelVolume';

type Player = { container: HTMLElement; video: HTMLVideoElement };

const setupPlayer = (options: { id?: string; volume?: number; muted?: boolean } = {}): Player => {
  const id = options.id ?? 'live_player_layout';
  document.body.innerHTML = `
    <div id="${id}">
      <div class="pzp-pc">
        <video class="webplayer-internal-video"></video>
      </div>
    </div>`;

  const container = document.getElementById(id);
  if (!container) throw new Error('player container not found');
  const video = container.querySelector('video');
  if (!video) throw new Error('video not found');

  video.volume = options.volume ?? 0.5;
  video.muted = options.muted ?? false;
  refreshWheelVolume();

  return { container, video };
};

const wheel = (target: EventTarget, deltaY: number, init: WheelEventInit = {}): WheelEvent => {
  const event = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};

const osd = () => document.getElementById(WHEEL_VOLUME_OSD_ID);

beforeEach(() => {
  resetWheelVolume();
});

afterEach(() => {
  resetWheelVolume();
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('마우스 휠 음량 조절', () => {
  it('휠 한 칸당 5%씩 내린다', () => {
    const { container, video } = setupPlayer({ volume: 0.5 });

    wheel(container, WHEEL_VOLUME_DELTA_PER_STEP);

    expect(video.volume).toBeCloseTo(0.5 - WHEEL_VOLUME_STEP, 5);
    expect(osd()?.classList.contains('is-visible')).toBe(true);
    expect(osd()?.textContent).toContain('45%');
  });

  it('휠을 위로 굴리면 올리고 100%에서 멈춘다', () => {
    const { container, video } = setupPlayer({ volume: 0.98 });

    wheel(container, -WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBe(1);

    wheel(container, -WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBe(1);
    expect(osd()?.textContent).toContain('100%');
  });

  it('트랙패드처럼 작은 delta 도 누적해서 한 스텝으로 만든다', () => {
    const { container, video } = setupPlayer({ volume: 0.5 });
    const small = WHEEL_VOLUME_DELTA_PER_STEP / 5;

    for (let i = 0; i < 4; i++) wheel(container, small);
    expect(video.volume).toBeCloseTo(0.5, 5);

    wheel(container, small);
    expect(video.volume).toBeCloseTo(0.45, 5);
  });

  it('방향이 바뀌면 쌓아둔 delta 를 버린다', () => {
    const { container, video } = setupPlayer({ volume: 0.5 });

    wheel(container, 80);
    wheel(container, -20);
    expect(video.volume).toBeCloseTo(0.5, 5);

    wheel(container, -80);
    expect(video.volume).toBeCloseTo(0.55, 5);
  });

  it('0% 가 되면 음소거하고, 올리면 음소거를 해제한다', () => {
    const { container, video } = setupPlayer({ volume: 0.03 });

    wheel(container, WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBe(0);
    expect(video.muted).toBe(true);
    expect(osd()?.textContent).toContain('음소거');

    wheel(container, -WHEEL_VOLUME_DELTA_PER_STEP);
    expect(video.volume).toBeCloseTo(WHEEL_VOLUME_STEP, 5);
    expect(video.muted).toBe(false);
  });

  it('Ctrl/Meta/Alt/Shift+휠은 기본 동작을 건드리지 않는다', () => {
    const { container, video } = setupPlayer({ volume: 0.5 });

    const events = [
      wheel(container, 100, { ctrlKey: true }),
      wheel(container, 100, { metaKey: true }),
      wheel(container, 100, { altKey: true }),
      wheel(container, 100, { shiftKey: true }),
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

  it('광고 영상 대신 메인 영상의 음량을 바꾼다', () => {
    document.body.innerHTML = `
      <div id="live_player_layout">
        <div class="pzp-pc">
          <div data-role="adVideoContainerEl"><video data-role="videoEl"></video></div>
          <video class="webplayer-internal-video"></video>
        </div>
      </div>`;

    const container = document.getElementById('live_player_layout')!;
    const adVideo = container.querySelector<HTMLVideoElement>('[data-role="adVideoContainerEl"] video')!;
    const mainVideo = container.querySelector<HTMLVideoElement>('.webplayer-internal-video')!;
    adVideo.volume = 0.9;
    mainVideo.volume = 0.4;
    refreshWheelVolume();

    wheel(container, 100);

    expect(mainVideo.volume).toBeCloseTo(0.35, 5);
    expect(adVideo.volume).toBeCloseTo(0.9, 5);
  });

  it('영상이 없으면 휠 기본 동작을 막지 않는다', () => {
    document.body.innerHTML = `<div id="live_player_layout"><div class="pzp-pc"></div></div>`;
    const container = document.getElementById('live_player_layout')!;
    refreshWheelVolume();

    const event = wheel(container, 100);

    expect(event.defaultPrevented).toBe(false);
  });

  it('OSD 는 잠시 뒤 자동으로 사라진다', () => {
    vi.useFakeTimers();
    const { container } = setupPlayer({ volume: 0.5 });

    wheel(container, 100);
    expect(osd()?.classList.contains('is-visible')).toBe(true);

    vi.advanceTimersByTime(500);
    expect(osd()?.classList.contains('is-visible')).toBe(true);

    vi.advanceTimersByTime(500);
    expect(osd()?.classList.contains('is-visible')).toBe(false);
  });

  it('설정을 끄면 휠을 무시하고, 다시 켜면 동작한다', () => {
    const { container, video } = setupPlayer({ volume: 0.5 });

    setWheelVolumeEnabled(false);
    const event = wheel(container, 100);
    expect(event.defaultPrevented).toBe(false);
    expect(video.volume).toBeCloseTo(0.5, 5);

    setWheelVolumeEnabled(true);
    wheel(container, 100);
    expect(video.volume).toBeCloseTo(0.45, 5);
  });

  it('VOD 플레이어(#player_layout)에도 붙는다', () => {
    const { container, video } = setupPlayer({ id: 'player_layout', volume: 0.5 });

    wheel(container, -100);

    expect(video.volume).toBeCloseTo(0.55, 5);
  });

  it('플레이어 컨테이너가 교체되면 새 컨테이너에 다시 붙인다', () => {
    const first = setupPlayer({ volume: 0.5 });
    wheel(first.container, 100);
    expect(first.video.volume).toBeCloseTo(0.45, 5);

    first.container.remove();
    const second = setupPlayer({ volume: 0.5 });

    wheel(second.container, -100);
    expect(second.video.volume).toBeCloseTo(0.55, 5);
  });
});
