import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Hls from 'hls.js';

import { logWarning } from '../../../utils/log';
import { getChannelIDByUrl } from '../../../utils/channel';
import {
  calculatePreviewPosition,
  formatUptime,
  getLiveDetail,
  parseChzzkOpenDate,
} from '../../../utils/stream';
import { SIDEBAR } from '../../../constants/class';
import { PREVIEW_VOLUME } from '../../../constants/storage';

import './Preview.css';

const isLiveSidebarItem = (element: HTMLElement): boolean => {
  const item = element.closest('li');
  if (!item) return false;

  const anchor = element.closest('a');
  const href = anchor?.getAttribute('href') ?? '';
  if (href.includes('/live/')) return true;
  if (item.querySelector('[class*="_is_live_"]')) return true;
  return /\bLIVE\b/i.test(item.textContent ?? '');
};

export default function Preview() {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const volumeRef = useRef(0);
  const lastNonZero = useRef(0.5);
  const pinnedRef = useRef(false);
  const currentAnchorRef = useRef<HTMLElement | null>(null);
  const isMovedRef = useRef<boolean>(false);

  const [channelId, setChannelId] = useState<string>('');
  const [visible, setVisible] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0);
  const [pinned, setPinned] = useState<boolean>(false);
  const [title, setTitle] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [adult, setAdult] = useState<boolean>(false);
  const [hasHlsUrl, setHasHlsUrl] = useState<boolean>(false);
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [uptime, setUptime] = useState<string>('');

  useEffect(() => {
    pinnedRef.current = pinned;
  }, [pinned]);

  // 저장된 볼륨 로드
  useEffect(() => {
    chrome.storage.local.get([PREVIEW_VOLUME], res => {
      if (typeof res[PREVIEW_VOLUME] === 'number') setVolume(res[PREVIEW_VOLUME]);
    });
  }, []);

  // 볼륨 변경 시 비디오에 즉시 반영
  useEffect(() => {
    volumeRef.current = volume;
    if (volume > 0) lastNonZero.current = volume;
    const video = videoRef.current;
    if (video) {
      video.volume = volume;
      video.muted = volume === 0;
    }
  }, [volume]);

  // 방송 업타임 1초 실시간 갱신 타이머
  useEffect(() => {
    if (!visible || !startDate) {
      setUptime('');
      return;
    }

    setUptime(formatUptime(startDate));
    const timer = window.setInterval(() => {
      setUptime(formatUptime(startDate));
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [visible, startDate]);

  const persistVolume = (v: number) => {
    setVolume(v);
    chrome.storage.local.set({ [PREVIEW_VOLUME]: v });
  };

  const onVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => persistVolume(Number(e.target.value));
  const toggleMute = () => persistVolume(volume > 0 ? 0 : lastNonZero.current);

  /* ── 표시/숨김 ─────────────────────────────────────────── */
  const cancelHide = useCallback(() => {
    if (hideTimer.current) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = undefined;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    if (pinnedRef.current) return; // 핀 상태면 숨기지 않음
    cancelHide();
    hideTimer.current = window.setTimeout(() => {
      setVisible(false);
      setTitle('');
      setCategory('');
      setAdult(false);
      setHasHlsUrl(false);
      setChannelId('');
      setStartDate(null);
      setUptime('');
      currentAnchorRef.current = null;
      isMovedRef.current = false;
    }, 100);
  }, [cancelHide]);

  const togglePin = () => {
    setPinned(prev => {
      const next = !prev;
      if (next) cancelHide();
      else scheduleHide();
      return next;
    });
  };

  // 헤더 또는 하단 바 드래그로 프리뷰를 화면 어디로든 이동
  const startMove = (e: React.MouseEvent) => {
    e.preventDefault();
    isMovedRef.current = true;
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;
    cancelHide();
    document.body.style.userSelect = 'none';

    const onMove = (ev: MouseEvent) => {
      container.style.left = `${ev.clientX - offsetX}px`;
      container.style.top = `${ev.clientY - offsetY}px`;
    };
    const onUp = () => {
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  /* ── HLS 스트림 연결 ───────────────────────────────────── */
  useEffect(() => {
    if (!visible || !channelId || !videoRef.current) return;

    const video = videoRef.current;

    const applyVolume = () => {
      video.volume = volumeRef.current;
      video.muted = volumeRef.current === 0;
    };

    const startStream = async () => {
      video.poster = ''; // 이전 채널 썸네일 잔상 제거

      const detail = await getLiveDetail(channelId);
      // API 로 가져온 실제 방송 제목으로 하단 갱신
      if (detail.title) setTitle(detail.title);
      setCategory(detail.category || '');
      setAdult(Boolean(detail.adult));
      // 방송 시작 시간 파싱 및 업타임 설정
      if (detail.openDate) {
        const parsed = parseChzzkOpenDate(detail.openDate);
        setStartDate(parsed);
        if (parsed) setUptime(formatUptime(parsed));
      } else {
        setStartDate(null);
        setUptime('');
      }
      // 영상 첫 프레임이 그려지기 전까지 썸네일을 poster 로 보여준다 (재생되면 자동으로 덮임)
      if (detail.thumbnail) video.poster = detail.thumbnail;

      const hlsUrl = detail.hlsUrl;
      setHasHlsUrl(Boolean(hlsUrl));
      if (!hlsUrl || !videoRef.current) return;

      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }

      // PiP 대상에서 제외 (브라우저 PiP 버튼/우클릭 메뉴 노출 방지)
      video.disablePictureInPicture = true;

      // 자동재생이 보장되도록 일단 음소거로 시작한 뒤 저장된 볼륨 적용
      video.muted = true;

      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: false,
          lowLatencyMode: true,
          liveSyncDurationCount: 2,
          liveMaxLatencyDurationCount: 3,
          maxLiveSyncPlaybackRate: 1.15,
          liveDurationInfinity: true,
          maxBufferLength: 4,
          maxMaxBufferLength: 6,
          backBufferLength: 0,
          startPosition: -1,
        });
        hlsRef.current = hls;
        hls.loadSource(hlsUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          video.play().then(applyVolume).catch(logWarning);
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = hlsUrl;
        video
          .play()
          .then(applyVolume)
          .catch(() => {});
      }
    };

    startStream().catch(logWarning);

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.src = '';
    };
  }, [channelId, visible]);

  const applyPosition = useCallback((anchor: HTMLElement) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = anchor.getBoundingClientRect();
    const { left, top } = calculatePreviewPosition(
      rect,
      container.offsetWidth || 440,
      container.offsetHeight || 340
    );
    container.style.left = `${left}px`;
    container.style.top = `${top}px`;
  }, []);

  // visible, title, category, uptime 등 내용 변경 시 DOM 실측 크기를 반영하여 뷰포트 하단 짤림 방지
  useLayoutEffect(() => {
    if (!visible || !currentAnchorRef.current || isMovedRef.current) return;
    applyPosition(currentAnchorRef.current);
  }, [visible, title, category, uptime, applyPosition]);

  // 창 크기 변경 시에도 화면 밖으로 밀려나지 않도록 안전 영역 재계산
  useEffect(() => {
    if (!visible) return;
    const onResize = () => {
      if (!currentAnchorRef.current || isMovedRef.current) return;
      applyPosition(currentAnchorRef.current);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [visible, applyPosition]);

  /* ── 사이드바 교체에도 유지되도록 document 에 이벤트 위임 ── */
  useEffect(() => {
    const navHoverListener = (event: Event) => {
      try {
        const target = event.target;
        if (!(target instanceof Element) || !target.closest(SIDEBAR)) return;
        if (target.closest('.czp-preview')) return;

        const anchor = (event.target as HTMLElement)?.closest?.('a');
        const href = anchor?.getAttribute('href');
        const channelID = href ? getChannelIDByUrl(href) : null;

        // 채널 링크가 아니면 (지연) 숨김. 핀 상태면 scheduleHide 가 무시한다.
        if (!anchor || !channelID) {
          scheduleHide();
          return;
        }

        if (!isLiveSidebarItem(event.target as HTMLElement)) {
          scheduleHide();
          return;
        }

        // 핀/이동 중이어도 다른 채널 호버 시에는 원래 위치(링크 옆)로 되돌리고 채널을 전환한다.
        cancelHide();
        currentAnchorRef.current = anchor;
        isMovedRef.current = false;
        applyPosition(anchor);

        setChannelId(channelID);
        setVisible(true);
      } catch (err) {
        logWarning(err);
      }
    };

    const onSidebarLeave = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const sidebar = target.closest(SIDEBAR);
      if (!sidebar) return;
      // mouseleave 는 버블링하지 않으므로 mouseout 으로 사이드바 경계를 검사한다.
      if (event.relatedTarget instanceof Node && sidebar.contains(event.relatedTarget)) return;
      if (!pinnedRef.current) scheduleHide();
    };

    document.addEventListener('mouseover', navHoverListener);
    document.addEventListener('mouseout', onSidebarLeave);

    return () => {
      document.removeEventListener('mouseover', navHoverListener);
      document.removeEventListener('mouseout', onSidebarLeave);
      cancelHide();
    };
  }, [applyPosition, cancelHide, scheduleHide]);

  return (
    <div
      className="czp-preview"
      ref={containerRef}
      style={{ display: visible ? 'block' : 'none' }}
      onMouseEnter={cancelHide}
      onMouseLeave={scheduleHide}
    >
      {/* 1. 상단 미디어 영역 (비디오 + LIVE 뱃지 + 이동/핀 버튼 + 볼륨 컨트롤) */}
      <div className="czp-preview-media">
        <video ref={videoRef} className="czp-preview-video" muted playsInline autoPlay disablePictureInPicture />

        {/* 좌상단: LIVE 뱃지 & 19금 뱃지 */}
        <div className="czp-preview-badge-group">
          <span className="czp-preview-live-dot" aria-hidden="true" />
          <span className="czp-preview-live-tag">LIVE</span>
          {adult ? <span className="czp-preview-adult-badge" title="연령 제한 방송">19</span> : null}
        </div>

        {/* 연령 제한 방송인데 성인 인증 미완료 등으로 스트림을 불러오지 못한 경우 안내 */}
        {adult && !hasHlsUrl ? (
          <div className="czp-preview-adult-overlay">
            <span className="czp-preview-adult-overlay-icon">19</span>
            <span className="czp-preview-adult-overlay-text">연령 제한 방송입니다</span>
            <span className="czp-preview-adult-overlay-sub">성인 인증이 완료된 계정으로 시청할 수 있습니다</span>
          </div>
        ) : null}

        {/* 우상단: 드래그 이동 핸들 & 핀 고정 버튼 */}
        <div className="czp-preview-top-actions">
          <button
            type="button"
            className="czp-preview-btn czp-preview-move"
            onMouseDown={startMove}
            title="드래그하여 이동"
            aria-label="이동"
          >
            <svg viewBox="0 0 24 24" fill="currentColor">
              <circle cx="9" cy="6" r="1.6" />
              <circle cx="15" cy="6" r="1.6" />
              <circle cx="9" cy="12" r="1.6" />
              <circle cx="15" cy="12" r="1.6" />
              <circle cx="9" cy="18" r="1.6" />
              <circle cx="15" cy="18" r="1.6" />
            </svg>
          </button>
          <button
            type="button"
            className="czp-preview-btn czp-preview-pin"
            data-pinned={pinned}
            onClick={togglePin}
            onMouseDown={e => e.stopPropagation()}
            title={pinned ? '고정 해제' : '화면에 고정'}
            aria-label="고정"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 17v5" />
              <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
            </svg>
          </button>
        </div>

        {/* 영상 하단: 볼륨 및 음소거 컨트롤 (마우스 호버 시 노출) */}
        <div className="czp-preview-controls">
          <button type="button" className="czp-preview-mute" onClick={toggleMute} aria-label="음소거 토글">
            {volume > 0 ? (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M11 5 6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M11 5 6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            )}
          </button>
          <input
            type="range"
            className="czp-preview-volume"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={onVolumeChange}
          />
          <span className="czp-preview-volume-label">{Math.round(volume * 100)}</span>
        </div>
      </div>

      {/* 2. 하단 정보 영역: 제목이 영상 밑으로 배치되며, 제목 아래 카테고리 및 업타임 표시 (드래그 이동 지원) */}
      <div className="czp-preview-footer" onMouseDown={startMove}>
        <div className="czp-preview-title" title={title}>
          {title || '방송 제목 정보 없음'}
        </div>
        {category || uptime ? (
          <div className="czp-preview-meta-row">
            {category ? (
              <span className="czp-preview-category" title={category}>
                {category}
              </span>
            ) : null}
            {uptime ? (
              <div className="czp-preview-uptime-row">
                <svg
                  className="czp-preview-uptime-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span className="czp-preview-uptime-label">방송 시간</span>
                <span className="czp-preview-uptime">{uptime}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
