import { useCallback, useEffect, useRef, useState } from 'react';
import './CaptureButton.css';
import { CAPTURE_MODE, CAPTURE_MODE_DEFAULT, CaptureMode, normalizeCaptureMode } from '../../../constants/storage';
import {
  canvasToPngBlob,
  copyImageToClipboard,
  downloadBlob,
  fileTimestamp,
  findMainVideo,
} from '../../../utils/capture';
import { isTypingTarget } from '../../../utils/dom';
import { logWarning } from '../../../utils/log';

type CaptureStatus = 'idle' | 'saved' | 'copied' | 'failed';

const TOOLTIP: Record<CaptureStatus, string> = {
  idle: '스크린샷 (Ctrl+Shift+S)',
  saved: '저장 완료',
  copied: '클립보드에 복사됨',
  failed: '캡처 실패',
};

const STATUS_RESET_MS = 1500;

export default function CaptureButton() {
  const [status, setStatus] = useState<CaptureStatus>('idle');
  const [mode, setMode] = useState<CaptureMode>(CAPTURE_MODE_DEFAULT);

  const resetTimerRef = useRef<number | null>(null);
  const capturingRef = useRef(false);

  const showStatus = useCallback((next: CaptureStatus) => {
    setStatus(next);
    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      setStatus('idle');
    }, STATUS_RESET_MS);
  }, []);

  useEffect(() => {
    chrome.storage.local.get([CAPTURE_MODE], res => {
      setMode(normalizeCaptureMode(res[CAPTURE_MODE]));
    });

    const listener = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (changes[CAPTURE_MODE]) setMode(normalizeCaptureMode(changes[CAPTURE_MODE].newValue));
    };
    chrome.storage.onChanged.addListener(listener);

    return () => {
      chrome.storage.onChanged.removeListener(listener);
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  const captureVideo = useCallback(async () => {
    if (capturingRef.current) return;
    capturingRef.current = true;

    try {
      const video = findMainVideo();
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
        logWarning('캡처할 영상이 없습니다.');
        showStatus('failed');
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) {
        logWarning('캔버스 컨텍스트를 만들 수 없습니다.');
        showStatus('failed');
        return;
      }

      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await canvasToPngBlob(canvas);
      if (!blob) {
        logWarning('이미지 변환에 실패했습니다.');
        showStatus('failed');
        return;
      }

      const filename = `chzzk_${fileTimestamp()}.png`;
      let saved = false;

      if (mode === 'file' || mode === 'both') {
        downloadBlob(blob, filename);
        saved = true;
      }

      if (mode === 'clipboard' || mode === 'both') {
        try {
          const copied = await copyImageToClipboard(blob);
          if (copied) {
            showStatus('copied');
            return;
          }
          throw new Error('클립보드 API를 사용할 수 없습니다.');
        } catch (error) {
          logWarning(error);
          // 복사에 실패하면 캡처를 잃지 않도록 파일로 저장한다.
          if (!saved) {
            downloadBlob(blob, filename);
            saved = true;
          }
        }
      }

      showStatus(saved ? 'saved' : 'failed');
    } catch (error) {
      logWarning(error);
      showStatus('failed');
    } finally {
      capturingRef.current = false;
    }
  }, [mode, showStatus]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.shiftKey) return;
      if (event.key !== 's' && event.key !== 'S') return;
      if (isTypingTarget(event.target)) return;

      event.preventDefault();
      event.stopPropagation();
      void captureVideo();
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [captureVideo]);

  const clickedHandler = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    void captureVideo();
  };

  return (
    <button
      aria-label="스크린샷"
      className="pzp-button pzp-setting-button pzp-pc-setting-button pzp-pc__setting-button"
      data-active={status !== 'idle' ? 'true' : 'false'}
      onClick={clickedHandler}
    >
      <span className="pzp-button__tooltip pzp-button__tooltip--top">{TOOLTIP[status]}</span>
      <span className={`pzp-ui-icon pzp-setting-button__icon czp-capture-button czp-capture-button--${status}`}>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="pzp-ui-icon__svg"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          strokeWidth="2"
          stroke="currentColor"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path stroke="none" d="M0 0h24v24H0z" fill="none" />
          <path d="M4 8v-2a2 2 0 0 1 2 -2h2" />
          <path d="M4 16v2a2 2 0 0 0 2 2h2" />
          <path d="M16 4h2a2 2 0 0 1 2 2v2" />
          <path d="M16 20h2a2 2 0 0 0 2 -2v-2" />
          <path d="M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" />
        </svg>
      </span>
    </button>
  );
}
