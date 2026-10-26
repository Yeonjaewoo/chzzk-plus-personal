import { useEffect, useRef, useState } from 'react';
import './RecordButton.css';
import {
  CapturableVideo,
  downloadBlob,
  extensionForMime,
  fileTimestamp,
  findMainVideo,
  pickRecorderMime,
} from '../../../utils/capture';
import { logWarning } from '../../../utils/log';

type RecordStatus = 'idle' | 'recording' | 'saving';

const TOOLTIP: Record<RecordStatus, string> = {
  idle: '녹화',
  recording: '녹화중 (클릭하여 저장)',
  saving: '저장중',
};

export default function RecordButton() {
  const [status, setStatus] = useState<RecordStatus>('idle');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<CapturableVideo | null>(null);
  const endedHandlerRef = useRef<(() => void) | null>(null);

  /** 녹화 상태와 무관한 자원 정리. */
  const releaseStream = () => {
    if (videoRef.current && endedHandlerRef.current) {
      videoRef.current.removeEventListener('ended', endedHandlerRef.current);
    }
    endedHandlerRef.current = null;
    videoRef.current = null;

    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (!recorder) return;

    setStatus('saving');
    try {
      if (recorder.state === 'recording') recorder.requestData();
      if (recorder.state !== 'inactive') recorder.stop();
    } catch (error) {
      logWarning(error);
      releaseStream();
      setStatus('idle');
    }
  };

  const startRecording = () => {
    if (recorderRef.current) return;

    const video = findMainVideo();
    if (!video || typeof video.captureStream !== 'function') {
      logWarning('이 브라우저에서는 녹화를 지원하지 않습니다.');
      return;
    }

    try {
      const stream = video.captureStream();
      const mime = pickRecorderMime();
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);

      chunksRef.current = [];

      recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        const type = recorder.mimeType || mime || 'video/webm';
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];

        if (blob.size > 0) {
          const extension = extensionForMime(blob.type);
          downloadBlob(blob, `chzzk_${fileTimestamp()}.${extension}`);
        }

        releaseStream();
        setStatus('idle');
      };

      recorder.onerror = event => {
        logWarning(event);
        releaseStream();
        setStatus('idle');
      };

      // 방송이 끝나면 자동 저장
      const onEnded = () => stopRecording();
      videoRef.current = video;
      endedHandlerRef.current = onEnded;
      video.addEventListener('ended', onEnded);

      recorder.start(1000);
      recorderRef.current = recorder;
      streamRef.current = stream;
      setStatus('recording');
    } catch (error) {
      logWarning(error);
      releaseStream();
      setStatus('idle');
    }
  };

  // 페이지 이동/언마운트 시 녹화 중단 + 자원 해제
  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = null;
        try {
          recorder.stop();
        } catch {
          /* noop */
        }
      }
      releaseStream();
    };
  }, []);

  const clickedHandler = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (status === 'idle') startRecording();
    else if (status === 'recording') stopRecording();
  };

  return (
    <button
      aria-label="녹화"
      className="pzp-button pzp-setting-button pzp-pc-setting-button pzp-pc__setting-button"
      data-active={status === 'recording' ? 'true' : 'false'}
      onClick={clickedHandler}
    >
      <span className="pzp-button__tooltip pzp-button__tooltip--top">{TOOLTIP[status]}</span>
      <span
        className={`pzp-ui-icon pzp-setting-button__icon czp-record-btn ${status === 'recording' ? 'recording' : ''}`}
      >
        {status === 'saving' ? (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pzp-ui-icon__svg"
          >
            <path stroke="none" d="M0 0h24v24H0z" fill="none" />
            <path d="M12 3a9 9 0 1 0 9 9" />
          </svg>
        ) : status === 'recording' ? (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            className="pzp-ui-icon__svg"
          >
            <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
          </svg>
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            className="pzp-ui-icon__svg"
          >
            <circle cx="12" cy="12" r="7" fill="currentColor" />
          </svg>
        )}
      </span>
    </button>
  );
}
