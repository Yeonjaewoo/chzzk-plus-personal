/**
 * 마우스 휠 음량 조절.
 *
 * 플레이어 왼쪽 아래 볼륨 컨트롤(버튼·슬라이더) 위에서 휠을 굴리면 방송 음량을 5%씩 올리고 내린다.
 * - 볼륨바 밖에서 굴린 휠은 페이지 스크롤 등 원래 동작을 유지한다.
 * - delta 를 누적해 100px 당 5% 로 계산하므로 일반 휠(노치)과 트랙패드 모두 자연스럽게 동작한다.
 * - Ctrl/Meta/Alt/Shift+휠은 브라우저·페이지 기본 동작을 건드리지 않는다.
 * - 플레이어 컨테이너에만 non-passive 리스너를 붙여 문서 전체 스크롤 성능에 영향을 주지 않는다.
 * - 실제 <video>.volume 을 바꾸므로 치지직 자체 플레이어 볼륨 UI 도 함께 동기화된다.
 *
 * 음량이 바뀌면 치지직 기본 버튼 툴팁과 같은 모양의 `45%` 툴팁을 볼륨 슬라이더 위에
 * 표시한다. 툴팁은 document.fullscreenElement(또는 body)에 fixed 로 붙여 전체화면에서도
 * 보이게 하고, 900ms 뒤 자동으로 사라진다.
 */
import { PLAYER_LAYOUT_ID, VIDEO_LAYOUT_ID, WEBPLAYER_VIDEO } from '../constants/class';
import { WHEEL_VOLUME_ENABLE } from '../constants/storage';
import { isVideoPage } from '../utils/page';

export const WHEEL_VOLUME_TOOLTIP_ID = 'czp-wheel-volume-tooltip';
export const WHEEL_VOLUME_STEP = 0.05;
export const WHEEL_VOLUME_DELTA_PER_STEP = 100;
const TOOLTIP_HIDE_DELAY = 900;
const TOOLTIP_HORIZONTAL_OFFSET = 40;
const TOOLTIP_FALLBACK_GAP = 12;
const TOOLTIP_VIEWPORT_PADDING = 4;
const STYLE_ID = 'czp-wheel-volume-tooltip-style';

const AD_VIDEO_CONTAINER = '[data-role="adVideoContainerEl"]';
const VOLUME_SLIDER_SELECTORS = [
  '.pzp-pc__volume-slider',
  '.pzp-pc-volume-slider',
  '[class*="pzp"][class*="volume-slider"]',
];
const VOLUME_BUTTON_SELECTORS = [
  '.pzp-pc__volume-button',
  '.pzp-pc-volume-button',
  '[class*="pzp"][class*="volume-button"]',
  '[class*="pzp"][class*="mute"]',
  'button[aria-label*="볼륨"]',
  'button[aria-label*="음량"]',
  'button[aria-label*="음소거"]',
  'button[aria-label*="소리"]',
  'button[aria-label*="mute" i]',
  'button[aria-label*="volume" i]',
];
const VOLUME_CONTROL_SELECTORS = [
  '.pzp-pc__volume-control',
  '.pzp-pc-volume-control',
  '[class*="pzp"][class*="volume-control"]',
];
const VOLUME_HOVER_SELECTOR = [
  ...VOLUME_CONTROL_SELECTORS,
  ...VOLUME_SLIDER_SELECTORS,
  ...VOLUME_BUTTON_SELECTORS,
  '[aria-label*="볼륨"]',
  '[aria-label*="음량"]',
  '[aria-label*="음소거"]',
  '[aria-label*="소리"]',
].join(',');
const NATIVE_TOOLTIP_STYLE_PROPS = [
  'font-family',
  'font-size',
  'font-weight',
  'line-height',
  'letter-spacing',
  'padding',
  'border-radius',
  'background-color',
  'color',
] as const;

type VolumeAnchor = {
  slider: HTMLElement | null;
  button: HTMLElement | null;
  control: HTMLElement | null;
};

let initialized = false;
let enabled = true;
let attachedContainer: HTMLElement | null = null;
let tooltip: HTMLElement | null = null;
let tooltipHideTimer: number | undefined;

// 하나의 휠 제스처 동안 쌓인 delta. 방향이 바뀌면 버린다.
let accumulated = 0;
let lastDirection = 0;

type VolumeScaleState = {
  scale: number;
  lastSelfRaw: number;
  lastSeenUi: number;
  lastSrc: string;
};

// PZP 음량 노멀라이제이션(_solLoudness)이 적용된 클립/VOD 는 UI 100% 시 실제 video.volume 이
// 0.65 등으로 낮춰져 있으므로, 슬라이더 UI 비율과 실제 video.volume 의 비율을 추적해 맞춘다.
let volumeScaleStates = new WeakMap<HTMLVideoElement, VolumeScaleState>();

const MIN_VOLUME_SCALE = 0.05;
const MAX_VOLUME_SCALE = 4;

const resetAccumulation = (): void => {
  accumulated = 0;
  lastDirection = 0;
};

const isAdVideo = (video: HTMLVideoElement): boolean => Boolean(video.closest(AD_VIDEO_CONTAINER));

/**
 * 음량을 바꿀 메인 영상을 고른다.
 * 광고 영상은 해상도가 더 큰 경우가 있어 `.webplayer-internal-video` 를 우선하고,
 * 광고 컨테이너 안의 영상은 후보에서 제외한다.
 */
const findVolumeVideo = (container: HTMLElement): HTMLVideoElement | null => {
  const videos = Array.from(container.querySelectorAll<HTMLVideoElement>('video')).filter(video => !isAdVideo(video));
  if (videos.length === 0) return null;

  const main = videos.find(video => video.matches(WEBPLAYER_VIDEO));
  if (main) return main;

  return (
    videos
      .filter(video => video.videoWidth > 0 && video.videoHeight > 0)
      .sort((a, b) => b.videoWidth * b.videoHeight - a.videoWidth * a.videoHeight)[0] ??
    videos[0] ??
    null
  );
};

const findFallbackPlayerContainer = (): HTMLElement | null => {
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video')).filter(video => !isAdVideo(video));
  const targetVideo = videos.find(video => video.matches(WEBPLAYER_VIDEO)) ?? videos[0];
  if (!targetVideo) return null;

  let cur: HTMLElement | null = targetVideo.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    if (cur.querySelector(VOLUME_HOVER_SELECTOR)) return cur;
    cur = cur.parentElement;
  }
  return document.body;
};

const getPlayerContainer = (): HTMLElement | null => {
  const selectors = isVideoPage()
    ? [`#${VIDEO_LAYOUT_ID}`, `#${PLAYER_LAYOUT_ID}`, '.pzp-pc', '.pzp']
    : [`#${PLAYER_LAYOUT_ID}`, `#${VIDEO_LAYOUT_ID}`, '.pzp-pc', '.pzp'];

  const containers = selectors
    .map(selector => document.querySelector<HTMLElement>(selector))
    .filter((container): container is HTMLElement => container !== null);

  // SPA 전환 직후 이전 페이지 플레이어가 잠시 남아 있을 수 있으므로 영상이 있는 쪽을 우선한다.
  return containers.find(container => container.querySelector('video')) ?? containers[0] ?? findFallbackPlayerContainer();
};

const firstMatch = (container: HTMLElement, selectors: string[]): HTMLElement | null => {
  for (const selector of selectors) {
    const element = container.querySelector<HTMLElement>(selector);
    if (element) return element;
  }
  return null;
};

const findVolumeAnchor = (container: HTMLElement): VolumeAnchor => {
  return {
    slider: firstMatch(container, VOLUME_SLIDER_SELECTORS),
    button: firstMatch(container, VOLUME_BUTTON_SELECTORS),
    control: firstMatch(container, VOLUME_CONTROL_SELECTORS),
  };
};

const clampScale = (value: number): number => Math.max(MIN_VOLUME_SCALE, Math.min(MAX_VOLUME_SCALE, value));

/**
 * PZP 볼륨 슬라이더 DOM 에서 현재 UI 음량 비율(0~1)을 읽는다.
 * 음소거 상태이거나 UI 비율 속성이 없으면 null 을 반환한다.
 */
const readSliderUiFraction = (slider: HTMLElement | null): number | null => {
  if (!slider) return null;

  const rangeInput = slider.querySelector<HTMLInputElement>('input.pzp-ui-slider__aria-range');
  if (rangeInput && rangeInput.value !== '') {
    const val = Number(rangeInput.value);
    const max = Number(rangeInput.getAttribute('max')) || 1;
    if (Number.isFinite(val) && max > 0) {
      const ratio = val / max;
      if (ratio >= 0 && ratio <= 1) return ratio;
    }
  }

  const ariaTarget = slider.hasAttribute('aria-valuenow') ? slider : slider.querySelector<HTMLElement>('[aria-valuenow]');
  if (ariaTarget) {
    const now = Number(ariaTarget.getAttribute('aria-valuenow'));
    const max = Number(ariaTarget.getAttribute('aria-valuemax')) || 100;
    if (Number.isFinite(now) && max > 0) {
      const ratio = now / max;
      if (ratio >= 0 && ratio <= 1) return ratio;
    }
  }

  const handler = slider.querySelector<HTMLElement>('.pzp-ui-slider__handler-wrap');
  const left = handler?.style.left;
  if (left && left.endsWith('%')) {
    const pct = Number.parseFloat(left);
    if (Number.isFinite(pct) && pct >= 0 && pct <= 100) return pct / 100;
  }

  return null;
};

const getTooltipMount = (): HTMLElement => {
  const fullscreen = document.fullscreenElement;
  return fullscreen instanceof HTMLElement ? fullscreen : document.body;
};

const ensureStyle = (): void => {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
#${WHEEL_VOLUME_TOOLTIP_ID} {
  position: fixed;
  z-index: 2147483647;
  pointer-events: none;
  white-space: nowrap;
  transform: translate(-50%, -100%);
  transform-origin: 50% 100%;
  padding: 6px 12px;
  border-radius: 14px;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Segoe UI", "Malgun Gothic",
    "맑은 고딕", helvetica, Roboto, Arial, sans-serif;
  font-size: 13px;
  font-weight: 400;
  line-height: normal;
  letter-spacing: normal;
  opacity: 0;
  visibility: hidden;
}
#${WHEEL_VOLUME_TOOLTIP_ID}.is-visible {
  opacity: 1;
  visibility: visible;
}`;
  (document.head || document.documentElement).appendChild(style);
};

const ensureTooltip = (): HTMLElement => {
  ensureStyle();

  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.id = WHEEL_VOLUME_TOOLTIP_ID;
    tooltip.setAttribute('aria-hidden', 'true');
  }

  const mount = getTooltipMount();
  if (tooltip.parentElement !== mount) mount.appendChild(tooltip);
  return tooltip;
};

const copyNativeTooltipStyle = (tooltipEl: HTMLElement, anchor: VolumeAnchor): void => {
  const native = anchor.button?.querySelector<HTMLElement>('.pzp-button__tooltip');
  if (!native) return;

  const nativeStyle = getComputedStyle(native);
  for (const property of NATIVE_TOOLTIP_STYLE_PROPS) {
    const value = nativeStyle.getPropertyValue(property);
    if (value) tooltipEl.style.setProperty(property, value);
  }
};

const getVisibleRect = (element: HTMLElement | null): DOMRect | null => {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  return rect.width > 0 || rect.height > 0 ? rect : null;
};

const getNativeTooltipGap = (anchor: VolumeAnchor): number => {
  const native = anchor.button?.querySelector<HTMLElement>('.pzp-button__tooltip');
  if (!native) return TOOLTIP_FALLBACK_GAP;

  const nativeStyle = getComputedStyle(native);
  const top = Number.parseFloat(nativeStyle.top);
  const height = native.getBoundingClientRect().height;
  if (!Number.isFinite(top) || height <= 0) return TOOLTIP_FALLBACK_GAP;

  const gap = -top - height;
  return gap > 0 ? gap : TOOLTIP_FALLBACK_GAP;
};

/**
 * 치지직 기본 툴팁과 같은 위치(볼륨 슬라이더 위)에 퍼센트를 표시한다.
 * 슬라이더가 접혀 있으면 왼쪽 + 40px 을 기준으로 잡아, 펼쳐졌을 때와 비슷한 위치를 유지한다.
 */
const positionTooltip = (tooltipEl: HTMLElement, container: HTMLElement, anchor: VolumeAnchor): void => {
  const buttonRect = getVisibleRect(anchor.button);
  const sliderRect = getVisibleRect(anchor.slider);
  const controlRect = getVisibleRect(anchor.control);
  const containerRect = container.getBoundingClientRect();

  let centerX: number;
  if (sliderRect) centerX = sliderRect.left + TOOLTIP_HORIZONTAL_OFFSET;
  else if (buttonRect) centerX = buttonRect.left + buttonRect.width / 2;
  else if (controlRect) centerX = controlRect.left + controlRect.width / 2;
  else centerX = containerRect.right - 48;

  const verticalRect = buttonRect ?? sliderRect ?? controlRect;
  const top = verticalRect ? verticalRect.top - getNativeTooltipGap(anchor) : containerRect.bottom - 16;

  // 툴팁 크기를 먼저 잰 뒤 화면 밖으로 나가지 않게 보정한다.
  tooltipEl.style.left = '0px';
  tooltipEl.style.top = '0px';
  const tooltipRect = tooltipEl.getBoundingClientRect();
  const halfWidth = tooltipRect.width / 2;
  const minX = halfWidth + TOOLTIP_VIEWPORT_PADDING;
  const maxX = Math.max(minX, window.innerWidth - halfWidth - TOOLTIP_VIEWPORT_PADDING);
  const left = Math.max(minX, Math.min(centerX, maxX));

  const minY = tooltipRect.height + TOOLTIP_VIEWPORT_PADDING;
  const maxY = Math.max(minY, window.innerHeight - TOOLTIP_VIEWPORT_PADDING);
  const clampedTop = Math.max(minY, Math.min(top, maxY));

  tooltipEl.style.left = `${left}px`;
  tooltipEl.style.top = `${clampedTop}px`;
};

const hideTooltip = (): void => {
  if (tooltipHideTimer !== undefined) {
    window.clearTimeout(tooltipHideTimer);
    tooltipHideTimer = undefined;
  }
  tooltip?.classList.remove('is-visible');
};

const removeTooltip = (): void => {
  hideTooltip();
  tooltip?.remove();
  tooltip = null;
};

const showTooltip = (container: HTMLElement, volume: number): void => {
  const tooltipEl = ensureTooltip();
  const anchor = findVolumeAnchor(container);

  tooltipEl.textContent = `${Math.round(volume * 100)}%`;
  copyNativeTooltipStyle(tooltipEl, anchor);
  tooltipEl.classList.remove('is-visible');
  positionTooltip(tooltipEl, container, anchor);
  tooltipEl.classList.add('is-visible');

  if (tooltipHideTimer !== undefined) window.clearTimeout(tooltipHideTimer);
  tooltipHideTimer = window.setTimeout(() => {
    tooltipHideTimer = undefined;
    tooltip?.classList.remove('is-visible');
  }, TOOLTIP_HIDE_DELAY);
};

/** 브라우저·OS 별 delta 단위를 픽셀 기준으로 맞춘다. */
const normalizeDelta = (event: WheelEvent): number => {
  if (event.deltaMode === 1) return event.deltaY * 16;
  if (event.deltaMode === 2) return event.deltaY * 100;
  return event.deltaY;
};

/**
 * 휠 이벤트가 플레이어의 볼륨 컨트롤 안에서 발생했는지 확인한다.
 * composedPath 를 사용해 슬라이더 thumb/svg 아이콘 같은 자식 요소와
 * shadow DOM 내부에서 발생한 이벤트도 같은 볼륨 영역으로 인식한다.
 */
const isVolumeControlEvent = (event: WheelEvent, container: HTMLElement): boolean => {
  for (const target of event.composedPath()) {
    if (target === container) return false;
    if (!(target instanceof Element)) continue;
    if (target.matches(VOLUME_HOVER_SELECTOR)) return true;
  }
  return false;
};

const handleWheel = (event: WheelEvent, container: HTMLElement): void => {
  if (!enabled) return;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
    resetAccumulation();
    return;
  }
  if (!isVolumeControlEvent(event, container)) {
    resetAccumulation();
    return;
  }

  const delta = normalizeDelta(event);
  if (!delta) return;

  const video = findVolumeVideo(container);
  if (!video) return;

  // 볼륨바 위 휠은 페이지 스크롤 대신 음량 조절로 쓴다.
  event.preventDefault();

  const direction = Math.sign(delta);
  if (direction !== lastDirection) {
    accumulated = 0;
    lastDirection = direction;
  }
  accumulated += delta;

  const steps = Math.trunc(accumulated / WHEEL_VOLUME_DELTA_PER_STEP);
  if (steps === 0) return;
  accumulated -= steps * WHEEL_VOLUME_DELTA_PER_STEP;

  // 음소거 상태에서 위로 굴리면 바로 해제하고 5%부터 올린다.
  // deltaY 는 아래로 굴릴 때 양수이므로 부호를 뒤집어 음량에 더한다.
  const src = video.currentSrc || video.src;
  let state = volumeScaleStates.get(video);
  if (!state || state.lastSrc !== src) {
    state = { scale: 1, lastSelfRaw: -1, lastSeenUi: -1, lastSrc: src };
    volumeScaleStates.set(video, state);
  }

  const anchor = findVolumeAnchor(container);
  const uiFraction = readSliderUiFraction(anchor.slider);
  const externallyChanged = state.lastSelfRaw < 0 || Math.abs(video.volume - state.lastSelfRaw) > 0.001;
  const uiFlushed = uiFraction !== null && Math.abs(uiFraction - state.lastSeenUi) > 0.001;

  let currentUi: number;
  if (video.muted || video.volume === 0) {
    currentUi = 0;
  } else if (uiFraction !== null && uiFraction > 0.01 && (externallyChanged || uiFlushed)) {
    state.scale = clampScale(video.volume / uiFraction);
    currentUi = uiFraction;
  } else {
    currentUi = Math.min(1, video.volume / state.scale);
  }

  const nextUi = Math.min(1, Math.max(0, Math.round((currentUi - steps * WHEEL_VOLUME_STEP) * 100) / 100));
  const nextRaw = Math.min(1, Math.max(0, Math.round(nextUi * state.scale * 10000) / 10000));

  video.volume = nextRaw;
  video.muted = nextUi === 0;
  state.lastSelfRaw = video.volume;
  state.lastSeenUi = uiFraction ?? -1;
  showTooltip(container, nextUi);
};

const wheelListener = (event: WheelEvent): void => {
  if (!attachedContainer) return;
  handleWheel(event, attachedContainer);
};

const detach = (): void => {
  attachedContainer?.removeEventListener('wheel', wheelListener);
  attachedContainer = null;
  resetAccumulation();
  removeTooltip();
};

/**
 * 설정 변경·SPA 이동·플레이어 재생성 시 호출한다.
 * 컨테이너가 그대로면 아무 것도 하지 않으므로 재조정 경로에서 매번 불러도 안전하다.
 */
export const refreshWheelVolume = (): void => {
  if (!enabled) {
    if (attachedContainer || tooltip) detach();
    return;
  }

  const container = getPlayerContainer();
  if (!container) return;
  if (container === attachedContainer) return;

  detach();
  attachedContainer = container;
  container.addEventListener('wheel', wheelListener, { passive: false });
  ensureStyle();
};

export const setWheelVolumeEnabled = (next: boolean): void => {
  enabled = next;
  refreshWheelVolume();
};

export async function initWheelVolume(): Promise<void> {
  if (initialized) return;
  initialized = true;

  chrome.storage.local.get([WHEEL_VOLUME_ENABLE], result => {
    setWheelVolumeEnabled(result[WHEEL_VOLUME_ENABLE] !== false);
  });

  chrome.storage.onChanged.addListener(changes => {
    if (!(WHEEL_VOLUME_ENABLE in changes)) return;
    setWheelVolumeEnabled(changes[WHEEL_VOLUME_ENABLE].newValue !== false);
  });

  // 전체화면 진입/해제 시 body 에 붙어 있던 툴팁이 가려질 수 있다. 다음 휠에 다시 붙인다.
  document.addEventListener('fullscreenchange', hideTooltip);
}

/** 테스트·정리용. 리스너와 툴팁, 주입한 스타일을 모두 제거한다. */
export const resetWheelVolume = (): void => {
  detach();
  enabled = true;
  volumeScaleStates = new WeakMap<HTMLVideoElement, VolumeScaleState>();
  document.getElementById(STYLE_ID)?.remove();
};
