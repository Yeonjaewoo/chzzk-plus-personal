/**
 * 마우스 휠 음량 조절.
 *
 * 플레이어 영역 위에서 휠을 굴리면 방송 음량을 5%씩 올리고 내린다.
 * - delta 를 누적해 100px 당 5% 로 계산하므로 일반 휠(노치)과 트랙패드 모두 자연스럽게 동작한다.
 * - Ctrl/Meta/Alt/Shift+휠은 브라우저·페이지 기본 동작을 건드리지 않는다.
 * - 플레이어 컨테이너에만 non-passive 리스너를 붙여 문서 전체 스크롤 성능에 영향을 주지 않는다.
 * - 실제 <video>.volume 을 바꾸므로 치지직 자체 플레이어 볼륨 UI 도 함께 동기화된다.
 *
 * OSD 는 플레이어 컨테이너 안에 붙여 전체화면에서도 보이게 한다.
 */
import { PLAYER_LAYOUT_ID, VIDEO_LAYOUT_ID, WEBPLAYER_VIDEO } from '../constants/class';
import { WHEEL_VOLUME_ENABLE } from '../constants/storage';
import { isVideoPage } from '../utils/page';

export const WHEEL_VOLUME_OSD_ID = 'czp-wheel-volume-osd';
export const WHEEL_VOLUME_STEP = 0.05;
export const WHEEL_VOLUME_DELTA_PER_STEP = 100;
const OSD_HIDE_DELAY = 900;
const STYLE_ID = 'czp-wheel-volume-style';

const AD_VIDEO_CONTAINER = '[data-role="adVideoContainerEl"]';

let initialized = false;
let enabled = true;
let attachedContainer: HTMLElement | null = null;
let osdContainer: HTMLElement | null = null;
let osd: HTMLElement | null = null;
let osdLabel: HTMLElement | null = null;
let osdFill: HTMLElement | null = null;
let hideTimer: number | undefined;

// 하나의 휠 제스처 동안 쌓인 delta. 방향이 바뀌면 버린다.
let accumulated = 0;
let lastDirection = 0;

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

const getPlayerContainer = (): HTMLElement | null => {
  const selectors = isVideoPage()
    ? [`#${VIDEO_LAYOUT_ID}`, `#${PLAYER_LAYOUT_ID}`, '.pzp-pc']
    : [`#${PLAYER_LAYOUT_ID}`, `#${VIDEO_LAYOUT_ID}`, '.pzp-pc'];

  const containers = selectors
    .map(selector => document.querySelector<HTMLElement>(selector))
    .filter((container): container is HTMLElement => container !== null);

  // SPA 전환 직후 이전 페이지 플레이어가 잠시 남아 있을 수 있으므로 영상이 있는 쪽을 우선한다.
  return containers.find(container => container.querySelector('video')) ?? containers[0] ?? null;
};

const ensureStyle = (): void => {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
#${WHEEL_VOLUME_OSD_ID} {
  position: absolute;
  right: 16px;
  bottom: 72px;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 120px;
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.72);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  pointer-events: none;
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.12s ease, transform 0.12s ease;
}
#${WHEEL_VOLUME_OSD_ID}.is-visible {
  opacity: 1;
  transform: translateY(0);
}
#${WHEEL_VOLUME_OSD_ID} .czp-wheel-volume-label {
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
}
#${WHEEL_VOLUME_OSD_ID} .czp-wheel-volume-bar {
  position: relative;
  flex: 1 1 auto;
  height: 4px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.28);
  overflow: hidden;
}
#${WHEEL_VOLUME_OSD_ID} .czp-wheel-volume-fill {
  display: block;
  width: 0;
  height: 100%;
  border-radius: 2px;
  background: #00e5a0;
  transition: width 0.08s linear;
}`;
  (document.head || document.documentElement).appendChild(style);
};

const removeOsd = (): void => {
  if (hideTimer !== undefined) {
    window.clearTimeout(hideTimer);
    hideTimer = undefined;
  }

  osd?.remove();
  osd = null;
  osdLabel = null;
  osdFill = null;
  osdContainer = null;
};

const ensureOsd = (container: HTMLElement): void => {
  ensureStyle();

  if (osd && osdContainer === container && container.contains(osd)) return;

  removeOsd();

  const root = document.createElement('div');
  root.id = WHEEL_VOLUME_OSD_ID;
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');

  const label = document.createElement('span');
  label.className = 'czp-wheel-volume-label';

  const bar = document.createElement('span');
  bar.className = 'czp-wheel-volume-bar';

  const fill = document.createElement('span');
  fill.className = 'czp-wheel-volume-fill';
  bar.appendChild(fill);

  root.append(label, bar);
  container.appendChild(root);

  osd = root;
  osdLabel = label;
  osdFill = fill;
  osdContainer = container;
};

const showOsd = (container: HTMLElement, volume: number): void => {
  ensureOsd(container);
  if (!osd || !osdLabel || !osdFill) return;

  const percent = Math.round(volume * 100);
  osdLabel.textContent = percent === 0 ? '음소거' : `볼륨 ${percent}%`;
  osdFill.style.width = `${percent}%`;
  osd.classList.add('is-visible');

  if (hideTimer !== undefined) window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    hideTimer = undefined;
    osd?.classList.remove('is-visible');
  }, OSD_HIDE_DELAY);
};

/** 브라우저·OS 별 delta 단위를 픽셀 기준으로 맞춘다. */
const normalizeDelta = (event: WheelEvent): number => {
  if (event.deltaMode === 1) return event.deltaY * 16;
  if (event.deltaMode === 2) return event.deltaY * 100;
  return event.deltaY;
};

const handleWheel = (event: WheelEvent, container: HTMLElement): void => {
  if (!enabled) return;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;

  const delta = normalizeDelta(event);
  if (!delta) return;

  const video = findVolumeVideo(container);
  if (!video) return;

  // 플레이어 위 휠은 페이지 스크롤 대신 음량 조절로 쓴다.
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
  const current = video.muted ? 0 : video.volume;
  const next = Math.min(1, Math.max(0, Math.round((current - steps * WHEEL_VOLUME_STEP) * 100) / 100));

  video.volume = next;
  video.muted = next === 0;
  showOsd(container, next);
};

const wheelListener = (event: WheelEvent): void => {
  if (!attachedContainer) return;
  handleWheel(event, attachedContainer);
};

const detach = (): void => {
  attachedContainer?.removeEventListener('wheel', wheelListener);
  attachedContainer = null;
  accumulated = 0;
  lastDirection = 0;
  removeOsd();
};

/**
 * 설정 변경·SPA 이동·플레이어 재생성 시 호출한다.
 * 컨테이너가 그대로면 아무 것도 하지 않으므로 재조정 경로에서 매번 불러도 안전하다.
 */
export const refreshWheelVolume = (): void => {
  if (!enabled) {
    if (attachedContainer || osd) detach();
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
}

/** 테스트·정리용. 리스너와 OSD, 주입한 스타일을 모두 제거한다. */
export const resetWheelVolume = (): void => {
  detach();
  enabled = true;
  document.getElementById(STYLE_ID)?.remove();
};
