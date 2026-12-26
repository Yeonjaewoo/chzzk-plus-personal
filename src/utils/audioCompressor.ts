import { WEBPLAYER_VIDEO } from '../constants/class';
import { AUDIO_PARAM_DEFAULTS, AUDIO_PARAM_KEYS, COMP_ATTACK, COMP_KNEE, COMP_RATIO, COMP_RELEASE, COMP_THRESHOLD, AUDIO_GAIN } from '../constants/storage';

// 오디오 그래프는 모듈 레벨로 유지한다.
// - 버튼이 같은 <video>에서 remount 되어도 상태를 잃지 않는다.
// - 하나의 <video> 엘리먼트에는 createMediaElementSource 를 한 번만 호출할 수 있으므로,
//   동일 video 면 그래프를 재사용하고 새 video 면 이전 컨텍스트를 정리한 뒤 새로 만든다.
let audioCtx: AudioContext | null = null;
let sourceNode: MediaElementAudioSourceNode | null = null;
let compNode: DynamicsCompressorNode | null = null;
let gainNode: GainNode | null = null;
let graphVideo: HTMLVideoElement | null = null;
let active = false;
let manuallyDisabledVideo: HTMLVideoElement | null = null;
let gestureCleanup: (() => void) | null = null;

type StorageRes = { [key: string]: number | undefined };

const param = (res: StorageRes, key: string): number =>
  typeof res[key] === 'number' ? (res[key] as number) : AUDIO_PARAM_DEFAULTS[key];

export const getCurrentPlayerVideo = (): HTMLVideoElement | null =>
  document.querySelector<HTMLVideoElement>(WEBPLAYER_VIDEO);

export const getCompressorGraphVideo = (): HTMLVideoElement | null => graphVideo;

export const getCompressorAudioContext = (): AudioContext | null => audioCtx;

export const isAudioCompressorActiveForCurrentVideo = (): boolean => {
  const video = getCurrentPlayerVideo();
  return Boolean(active && audioCtx && graphVideo && video && graphVideo === video);
};

export const isManuallyDisabledForVideo = (video: HTMLVideoElement | null): boolean =>
  Boolean(video && manuallyDisabledVideo === video);

export const setManuallyDisabledVideo = (video: HTMLVideoElement | null): void => {
  manuallyDisabledVideo = video;
};

export const clearGestureResume = (): void => {
  gestureCleanup?.();
  gestureCleanup = null;
};

export const bindGestureResume = (ctx: AudioContext): void => {
  if (ctx.state !== 'suspended') {
    clearGestureResume();
    return;
  }

  clearGestureResume();
  const resume = () => {
    if (audioCtx !== ctx || ctx.state === 'closed') {
      clearGestureResume();
      return;
    }
    void ctx.resume?.()?.catch?.(() => undefined);
    clearGestureResume();
  };

  window.addEventListener('pointerdown', resume, { capture: true, once: true });
  window.addEventListener('keydown', resume, { capture: true, once: true });
  gestureCleanup = () => {
    window.removeEventListener('pointerdown', resume, true);
    window.removeEventListener('keydown', resume, true);
  };
};

const disconnectGraphNodes = (): void => {
  try {
    sourceNode?.disconnect();
  } catch {
    /* noop */
  }
  try {
    compNode?.disconnect();
  } catch {
    /* noop */
  }
  try {
    gainNode?.disconnect();
  } catch {
    /* noop */
  }
};

export const applyAudioCompressorParams = (): void => {
  const ctx = audioCtx;
  if (!ctx || ctx.state === 'closed') return;
  chrome.storage.local.get(AUDIO_PARAM_KEYS, (res: StorageRes) => {
    if (ctx !== audioCtx || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    if (compNode) {
      compNode.threshold.setValueAtTime(param(res, COMP_THRESHOLD), now);
      compNode.knee.setValueAtTime(param(res, COMP_KNEE), now);
      compNode.ratio.setValueAtTime(param(res, COMP_RATIO), now);
      compNode.attack.setValueAtTime(param(res, COMP_ATTACK), now);
      compNode.release.setValueAtTime(param(res, COMP_RELEASE), now);
    }
    if (gainNode) gainNode.gain.setValueAtTime(param(res, AUDIO_GAIN), now);
  });
};

const ensureGraph = (video: HTMLVideoElement): boolean => {
  if (audioCtx && audioCtx.state !== 'closed' && graphVideo === video) return true;

  // video 가 바뀌었거나 이전 컨텍스트가 닫혔으면 정리 후 새로 구성
  if (audioCtx) {
    clearGestureResume();
    try {
      void audioCtx.close?.();
    } catch {
      /* noop */
    }
    audioCtx = sourceNode = compNode = gainNode = null;
    graphVideo = null;
    active = false;
  }

  try {
    audioCtx = new AudioContext();
    sourceNode = audioCtx.createMediaElementSource(video);
    compNode = audioCtx.createDynamicsCompressor();
    gainNode = audioCtx.createGain();
    sourceNode.connect(audioCtx.destination);
    graphVideo = video;
    applyAudioCompressorParams();
    return true;
  } catch {
    audioCtx = sourceNode = compNode = gainNode = null;
    graphVideo = null;
    active = false;
    return false;
  }
};

export const setAudioCompressorActive = (next: boolean): boolean => {
  const video = getCurrentPlayerVideo();
  if (!video) return false;
  if (!ensureGraph(video)) return false;

  const ctx = audioCtx!;
  void ctx.resume?.()?.catch?.(() => undefined);

  if (next) {
    if (!active) {
      // source → compressor → gain → destination
      disconnectGraphNodes();
      sourceNode!.connect(compNode!);
      compNode!.connect(gainNode!);
      gainNode!.connect(ctx.destination);
      active = true;
    }
    applyAudioCompressorParams();
    bindGestureResume(ctx);
  } else {
    clearGestureResume();
    if (active) {
      // 원래 경로로 복귀: source → destination
      disconnectGraphNodes();
      sourceNode!.connect(ctx.destination);
      active = false;
    }
  }

  return isAudioCompressorActiveForCurrentVideo();
};

export const resetAudioCompressorState = (): void => {
  clearGestureResume();
  if (audioCtx) {
    try {
      void audioCtx.close?.();
    } catch {
      /* noop */
    }
  }
  audioCtx = sourceNode = compNode = gainNode = null;
  graphVideo = null;
  manuallyDisabledVideo = null;
  active = false;
};
