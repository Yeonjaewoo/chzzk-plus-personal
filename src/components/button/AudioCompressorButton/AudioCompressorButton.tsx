import { useCallback, useEffect, useState } from 'react';
import { WEBPLAYER_VIDEO } from '../../../constants/class';
import { AUDIO_COMPRESSOR_AUTO, AUDIO_PARAM_KEYS } from '../../../constants/storage';
import {
  applyAudioCompressorParams,
  bindGestureResume,
  clearGestureResume,
  getCompressorAudioContext,
  getCompressorGraphVideo,
  getCurrentPlayerVideo,
  isAudioCompressorActiveForCurrentVideo,
  isManuallyDisabledForVideo,
  setAudioCompressorActive,
  setManuallyDisabledVideo,
} from '../../../utils/audioCompressor';
import './AudioCompressorButton.css';

export default function AudioCompressorButton() {
  const [acActive, setAcActive] = useState(() => isAudioCompressorActiveForCurrentVideo());

  // 설정 슬라이더 변경 시 실시간 반영
  useEffect(() => {
    const listener = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (AUDIO_PARAM_KEYS.some(key => key in changes)) applyAudioCompressorParams();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  // '항상 활성화' 옵션: 라이브 진입(버튼 마운트) 또는 새 <video> 교체 시 자동으로 켠다.
  // 이전 방송에서 active=true 가 남아 있어도 현재 <video>에 연결돼 있지 않으면 다시 연결한다.
  useEffect(() => {
    let alive = true;
    let autoEnabled = false;

    const ensureForCurrentVideo = (targetVideo?: HTMLVideoElement | null) => {
      const video = targetVideo ?? getCurrentPlayerVideo();
      if (!video || !autoEnabled) return;
      if (isManuallyDisabledForVideo(video)) return;

      if (!isAudioCompressorActiveForCurrentVideo() || getCompressorGraphVideo() !== video) {
        setAcActive(setAudioCompressorActive(true));
      } else {
        const ctx = getCompressorAudioContext();
        if (ctx?.state === 'suspended') {
          void ctx.resume?.()?.catch?.(() => undefined);
          bindGestureResume(ctx);
        }
      }
    };

    const onMediaReady = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLVideoElement)) return;
      if (!target.matches(WEBPLAYER_VIDEO)) return;
      if (autoEnabled) {
        ensureForCurrentVideo(target);
      } else {
        setAcActive(isAudioCompressorActiveForCurrentVideo());
      }
    };

    const onStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (!(AUDIO_COMPRESSOR_AUTO in changes)) return;
      autoEnabled = Boolean(changes[AUDIO_COMPRESSOR_AUTO].newValue);
      if (autoEnabled) ensureForCurrentVideo();
    };

    chrome.storage.onChanged.addListener(onStorageChange);
    document.addEventListener('loadeddata', onMediaReady, true);
    document.addEventListener('play', onMediaReady, true);

    chrome.storage.local.get([AUDIO_COMPRESSOR_AUTO], res => {
      if (!alive) return;
      autoEnabled = Boolean(res[AUDIO_COMPRESSOR_AUTO]);

      if (autoEnabled) {
        ensureForCurrentVideo();
      } else {
        setAcActive(isAudioCompressorActiveForCurrentVideo());
      }
    });

    return () => {
      alive = false;
      clearGestureResume();
      chrome.storage.onChanged.removeListener(onStorageChange);
      document.removeEventListener('loadeddata', onMediaReady, true);
      document.removeEventListener('play', onMediaReady, true);
    };
  }, []);

  const onClickHandler = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const video = getCurrentPlayerVideo();
    const next = !isAudioCompressorActiveForCurrentVideo();
    setManuallyDisabledVideo(next ? null : video);
    setAcActive(setAudioCompressorActive(next));
  }, []);

  return (
    <button
      aria-label="오디오 압축"
      className="pzp-viewmode-button pzp-pc-viewmode-button pzp-pc__viewmode-button pzp-button"
      data-active={String(acActive)}
      onClick={onClickHandler}
    >
      <span className="pzp-button__tooltip pzp-button__tooltip--top czp-pzp-ac-button">오디오 압축</span>
      <span
        className={`pzp-ui-icon pzp-setting-button__icon czp-compressor-button ${acActive ? 'czp-compressor-active' : ''}`}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M3 11V13M6 8V16M9 10V14M12 7V17M15 4V20M18 9V15M21 11V13"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </button>
  );
}
