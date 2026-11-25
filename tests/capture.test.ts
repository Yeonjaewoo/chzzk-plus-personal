import { afterEach, describe, expect, it } from 'vitest';
import { CAPTURE_MODE_DEFAULT, normalizeCaptureMode } from '../src/constants/storage';
import { extensionForMime, fileTimestamp, findMainVideo, pickRecorderMime } from '../src/utils/capture';

const makeVideo = (width: number, height: number, className?: string): HTMLVideoElement => {
  const video = document.createElement('video');
  if (className) video.className = className;
  Object.defineProperty(video, 'videoWidth', { configurable: true, value: width });
  Object.defineProperty(video, 'videoHeight', { configurable: true, value: height });
  document.body.appendChild(video);
  return video;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('녹화 파일 도우미', () => {
  it('파일명 타임스탬프를 YYYYMMDD_HHmmss 로 만든다', () => {
    expect(fileTimestamp(new Date(2026, 9, 26, 7, 8, 9))).toBe('20261026_070809');
    expect(fileTimestamp(new Date(2026, 0, 2, 23, 59, 59))).toBe('20260102_235959');
  });

  it('MIME 에 맞는 확장자를 고른다', () => {
    expect(extensionForMime('video/webm;codecs=vp9,opus')).toBe('webm');
    expect(extensionForMime('video/mp4;codecs=avc1')).toBe('mp4');
    expect(extensionForMime('')).toBe('webm');
  });

  it('브라우저가 지원하는 첫 번째 녹화 MIME 을 고른다', () => {
    expect(pickRecorderMime(() => true)).toBe('video/webm;codecs=vp9,opus');
    expect(pickRecorderMime(mime => mime === 'video/webm')).toBe('video/webm');
    expect(pickRecorderMime(() => false)).toBe('');
  });
});

describe('캡처 대상 선택', () => {
  it('가장 큰(실제 재생 중인) 영상을 고른다', () => {
    makeVideo(320, 180);
    const main = makeVideo(1920, 1080, 'webplayer-internal-video');
    makeVideo(640, 360);

    expect(findMainVideo()).toBe(main);
  });

  it('재생 중인 영상이 없으면 플레이어 영상으로 폴백한다', () => {
    makeVideo(0, 0);
    const fallback = makeVideo(0, 0, 'webplayer-internal-video');

    expect(findMainVideo()).toBe(fallback);
  });

  it('멀티뷰 서브 영상(data-czp-mv-video)이 더 큰 해상도여도 메인 플레이어 영상을 우선 선택한다', () => {
    const subVideo = makeVideo(1920, 1080);
    subVideo.dataset.czpMvVideo = 'true';
    const main = makeVideo(1280, 720, 'webplayer-internal-video');

    expect(findMainVideo()).toBe(main);
  });
});

describe('스크린샷 저장 방식', () => {
  it('알려진 값만 허용하고 나머지는 기본값으로 되돌린다', () => {
    expect(normalizeCaptureMode('file')).toBe('file');
    expect(normalizeCaptureMode('clipboard')).toBe('clipboard');
    expect(normalizeCaptureMode('both')).toBe('both');
    expect(normalizeCaptureMode('unknown')).toBe(CAPTURE_MODE_DEFAULT);
    expect(normalizeCaptureMode(undefined)).toBe(CAPTURE_MODE_DEFAULT);
  });
});
