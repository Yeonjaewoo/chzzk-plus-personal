import { WEBPLAYER_VIDEO } from '../constants/class';

const RANKING_SELECTOR = '[class*="_ranking_"], [class*="ranking"]';
const POWER_TEXT_RE = /(통나무|파워|power|log)/i;
const CLAIM_TEXT_RE = /(받기|수령|claim|receive)/i;

/** 통나무(파워) 수령 버튼인지 판별한다. 랭킹/접기 버튼은 제외한다. */
export const isPowerClaimButton = (button: HTMLButtonElement): boolean => {
  if (button.disabled) return false;

  const className = typeof button.className === 'string' ? button.className : '';
  if (button.closest(RANKING_SELECTOR) || /ranking/i.test(className)) return false;
  if (button.hasAttribute('aria-expanded')) return false;

  // 치지직이 버튼 클래스를 바꿔도 잡히도록 클래스/문구를 함께 본다.
  if (className.includes('power_button')) return true;

  const text = `${button.textContent ?? ''} ${button.getAttribute('aria-label') ?? ''}`.replace(/\s+/g, ' ').trim();

  return POWER_TEXT_RE.test(text) && CLAIM_TEXT_RE.test(text);
};

export const findPowerClaimButton = (root: ParentNode): HTMLButtonElement | null => {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(isPowerClaimButton) ?? null;
};

/** 메인 플레이어 video. 사이드바 프리뷰 영상이 먼저 잡히지 않게 한다. */
export const findMainPlaybackVideo = (): HTMLVideoElement | null => {
  return document.querySelector<HTMLVideoElement>(WEBPLAYER_VIDEO) ?? document.querySelector<HTMLVideoElement>('video');
};

type PlaybackState = Pick<HTMLVideoElement, 'paused' | 'ended' | 'readyState'>;

/** 실제로 재생 중인 영상에만 통나무를 수집한다. (일시정지/종료/로딩 중 제외) */
export const isPowerPlaybackActive = (video: PlaybackState | null): boolean => {
  return Boolean(video && !video.paused && !video.ended && video.readyState >= 2);
};
