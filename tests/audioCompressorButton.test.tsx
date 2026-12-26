import { act } from 'react-dom/test-utils';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AudioCompressorButton from '../src/components/button/AudioCompressorButton/AudioCompressorButton';
import { resetAudioCompressorState } from '../src/utils/audioCompressor';
import { AUDIO_COMPRESSOR_AUTO } from '../src/constants/storage';

type StorageListener = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => void;

interface MockNode {
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

interface MockAudioContextInstance {
  state: AudioContextState;
  currentTime: number;
  destination: object;
  source: MockNode;
  comp: MockNode;
  gain: MockNode;
  createMediaElementSource: ReturnType<typeof vi.fn>;
  createDynamicsCompressor: ReturnType<typeof vi.fn>;
  createGain: ReturnType<typeof vi.fn>;
  resume: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;
let store: Map<string, unknown>;
let listeners: Set<StorageListener>;
let contexts: MockAudioContextInstance[];
let nextContextState: AudioContextState;

const addVideo = (): HTMLVideoElement => {
  const video = document.createElement('video');
  video.className = 'webplayer-internal-video';
  document.body.append(video);
  return video;
};

const renderButton = async () => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<AudioCompressorButton />);
  });
};

const unmountButton = async () => {
  if (!root) return;
  await act(async () => {
    root!.unmount();
  });
  root = null;
  host?.remove();
  host = null;
};

const getButton = (): HTMLButtonElement | null => document.querySelector<HTMLButtonElement>('button[aria-label="오디오 압축"]');

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  store = new Map();
  listeners = new Set();
  contexts = [];
  nextContextState = 'running';

  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get(keys: string[], callback: (items: Record<string, unknown>) => void) {
          const result: Record<string, unknown> = {};
          for (const key of keys) {
            if (store.has(key)) result[key] = store.get(key);
          }
          callback(result);
        },
      },
      onChanged: {
        addListener(listener: StorageListener) {
          listeners.add(listener);
        },
        removeListener(listener: StorageListener) {
          listeners.delete(listener);
        },
      },
    },
  });

  class MockAudioContext {
    state: AudioContextState = nextContextState;
    currentTime = 0;
    destination = {};
    source: MockNode = { connect: vi.fn(), disconnect: vi.fn() };
    comp = {
      connect: vi.fn(),
      disconnect: vi.fn(),
      threshold: { setValueAtTime: vi.fn() },
      knee: { setValueAtTime: vi.fn() },
      ratio: { setValueAtTime: vi.fn() },
      attack: { setValueAtTime: vi.fn() },
      release: { setValueAtTime: vi.fn() },
    };
    gain = {
      connect: vi.fn(),
      disconnect: vi.fn(),
      gain: { setValueAtTime: vi.fn() },
    };
    createMediaElementSource = vi.fn(() => this.source);
    createDynamicsCompressor = vi.fn(() => this.comp);
    createGain = vi.fn(() => this.gain);
    resume = vi.fn(() => Promise.resolve());
    close = vi.fn(() => {
      this.state = 'closed';
      return Promise.resolve();
    });

    constructor() {
      contexts.push(this);
    }
  }

  vi.stubGlobal('AudioContext', MockAudioContext);
});

afterEach(async () => {
  await unmountButton();
  resetAudioCompressorState();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AudioCompressorButton', () => {
  it('항상 활성화가 켜진 상태로 방송 이동(<video> 교체) 시 새 비디오에 압축 그래프를 즉시 다시 연결한다', async () => {
    store.set(AUDIO_COMPRESSOR_AUTO, true);

    const videoA = addVideo();
    await renderButton();
    expect(contexts).toHaveLength(1);
    expect(contexts[0].createMediaElementSource).toHaveBeenCalledWith(videoA);
    expect(contexts[0].source.connect).toHaveBeenLastCalledWith(contexts[0].comp);
    expect(getButton()?.getAttribute('data-active')).toBe('true');

    // 방송 이동 시뮬레이션: 언마운트 후 기존 videoA 제거, 새 videoB 생성
    await unmountButton();
    videoA.remove();
    const videoB = addVideo();

    await renderButton();
    expect(contexts).toHaveLength(2);
    expect(contexts[0].close).toHaveBeenCalledTimes(1);
    expect(contexts[1].createMediaElementSource).toHaveBeenCalledWith(videoB);
    expect(contexts[1].source.connect).toHaveBeenLastCalledWith(contexts[1].comp);
    expect(getButton()?.getAttribute('data-active')).toBe('true');
  });

  it('항상 활성화가 꺼져 있고 <video>가 교체된 경우 버튼 불만 잘못 켜져 있지 않도록 끈다', async () => {
    store.set(AUDIO_COMPRESSOR_AUTO, false);

    const videoA = addVideo();
    await renderButton();
    await act(async () => {
      getButton()?.click();
    });
    expect(getButton()?.getAttribute('data-active')).toBe('true');

    await unmountButton();
    videoA.remove();
    addVideo();

    await renderButton();
    expect(getButton()?.getAttribute('data-active')).toBe('false');
  });

  it('마운트 유지 중 <video>가 교체되어 play 이벤트가 오면 새 비디오에 자동 재연결한다', async () => {
    store.set(AUDIO_COMPRESSOR_AUTO, true);

    const videoA = addVideo();
    await renderButton();
    expect(contexts).toHaveLength(1);

    videoA.remove();
    const videoB = addVideo();
    await act(async () => {
      videoB.dispatchEvent(new Event('play'));
    });

    expect(contexts).toHaveLength(2);
    expect(contexts[1].createMediaElementSource).toHaveBeenCalledWith(videoB);
    expect(getButton()?.getAttribute('data-active')).toBe('true');
  });

  it('항상 활성화 상태여도 사용자가 수동으로 끄면 같은 비디오 play 이벤트로 다시 켜지 않는다', async () => {
    store.set(AUDIO_COMPRESSOR_AUTO, true);

    const video = addVideo();
    await renderButton();
    expect(getButton()?.getAttribute('data-active')).toBe('true');

    await act(async () => {
      getButton()?.click();
    });
    expect(getButton()?.getAttribute('data-active')).toBe('false');

    await act(async () => {
      video.dispatchEvent(new Event('play'));
    });
    expect(getButton()?.getAttribute('data-active')).toBe('false');
  });

  it('AudioContext가 suspended 상태로 생성되면 첫 사용자 제스처(capture)에서 resume을 호출한다', async () => {
    store.set(AUDIO_COMPRESSOR_AUTO, true);
    nextContextState = 'suspended';

    addVideo();
    await renderButton();
    expect(contexts).toHaveLength(1);

    // 첫 자동 활성화 호출 이후의 제스처 resume 호출만 검증한다.
    contexts[0].resume.mockClear();

    await act(async () => {
      window.dispatchEvent(new Event('pointerdown'));
    });
    expect(contexts[0].resume).toHaveBeenCalledTimes(1);
  });
});
