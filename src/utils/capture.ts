/**
 * 녹화·스크린샷 공용 도우미.
 *
 * - 메인 플레이어의 <video> 를 고른다. (사이드바 프리뷰 영상에 캡처가 걸리지 않도록)
 * - 파일명·확장자를 MIME 에 맞춘다. (WebM 을 .mp4 로 저장하던 기존 버그 방지)
 */
import { WEBPLAYER_VIDEO } from '../constants/class';

export type CapturableVideo = HTMLVideoElement & { captureStream?: () => MediaStream };

/**
 * 화면에서 가장 큰(실제 재생 중인) 메인 video 를 고른다.
 * 프리뷰/광고/멀티뷰 서브 영상에 캡처가 걸리는 것을 막기 위함이다.
 */
export const findMainVideo = (): CapturableVideo | null => {
  const candidates = Array.from(document.querySelectorAll<CapturableVideo>(`${WEBPLAYER_VIDEO}, video`)).filter(
    video => video.dataset.czpMvVideo !== 'true' && !video.closest('.czp-mv-cell'),
  );
  const playing = candidates.filter(video => video.videoWidth > 0 && video.videoHeight > 0);
  const playingMain = playing.find(video => video.matches(WEBPLAYER_VIDEO));
  if (playingMain) return playingMain;

  playing.sort((a, b) => b.videoWidth * b.videoHeight - a.videoWidth * a.videoHeight);
  if (playing.length > 0) return playing[0];
  return (
    candidates.find(video => video.matches(WEBPLAYER_VIDEO)) ??
    document.querySelector<CapturableVideo>(WEBPLAYER_VIDEO)
  );
};

/** 2026-10-26 17:30:05 → 20261026_173005 */
export const fileTimestamp = (date: Date = new Date()): string => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return [
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`,
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`,
  ].join('_');
};

/** 실제 컨테이너에 맞는 확장자. MediaRecorder 는 사실상 WebM 만 지원한다. */
export const extensionForMime = (mime: string): 'mp4' | 'webm' => (mime.includes('mp4') ? 'mp4' : 'webm');

const MIME_CANDIDATES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

/** 브라우저가 지원하는 첫 번째 녹화 MIME. 지원하는 게 없으면 빈 문자열(브라우저 기본값). */
export const pickRecorderMime = (isSupported?: (mime: string) => boolean): string => {
  const supports =
    isSupported ?? ((mime: string) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime));
  return MIME_CANDIDATES.find(mime => supports(mime)) ?? '';
};

export const downloadBlob = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const canvasToPngBlob = (canvas: HTMLCanvasElement): Promise<Blob | null> =>
  new Promise(resolve => canvas.toBlob(resolve, 'image/png'));

/** PNG 를 클립보드에 복사한다. 미지원 환경이면 false. */
export const copyImageToClipboard = async (blob: Blob): Promise<boolean> => {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
  await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
  return true;
};
