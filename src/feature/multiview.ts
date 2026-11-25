/**
 * 멀티뷰 (메인 1 + 사이드 서브 3/5/7).
 *
 * - 레이아웃(치지직 커스텀 방식): 치지직 좌측 사이드바·우측 채팅창은 유지하고
 *   중앙 플레이어 영역을 16:9 멀티뷰 호스트로 전환한다.
 * - 더블클릭 주 채널 전환(라이트 방식 UX + 커스텀 SPA 전환):
 *   사이드 서브 칸을 더블클릭하면 큰 메인 자리와 맞교환하며
 *   `history.pushState('/live/' + id)` + `popstate` 로 소리·우측 채팅창을 함께 전환한다.
 */
import Hls from 'hls.js';
import { PLAYER_LAYOUT_ID, WEBPLAYER_VIDEO } from '../constants/class';
import {
  GRID_BYPASS_ENABLE,
  MULTIVIEW_ENABLE,
  MULTIVIEW_GRID_SIZE,
  MULTIVIEW_GRID_SIZE_DEFAULT,
  MULTIVIEW_SUB_QUALITY,
  MULTIVIEW_SUB_QUALITY_DEFAULT,
  normalizeMultiviewGridSize,
  normalizeMultiviewSubQuality,
  type MultiviewGridSize,
  type MultiviewSubQuality,
} from '../constants/storage';
import { getChannelIDByUrl } from '../utils/channel';
import { logWarning } from '../utils/log';
import { computeMultiviewSlots, pickSubHlsLevel, readSidebarLiveChannels, type MultiviewSlotCoord } from '../utils/multiviewLayout';
import { isLivePage } from '../utils/page';
import {
  fetchFollowingLiveChannels,
  getLiveDetail,
  searchLiveChannels,
  type LiveDetail,
  type LiveSearchChannel,
} from '../utils/stream';
import './multiview.css';

export const MULTIVIEW_TOGGLE_BTN_ID = 'czp-mv-toggle-btn';

const DEFAULT_PROFILE_IMG = 'https://ssl.pstatic.net/static/nng/glive/image/default_profile_dark.png';
const MAX_VOLUME_CACHE = 30;
const SWAP_TIMEOUT_MS = 5000;

interface MultiviewHost {
  host: HTMLElement;
  main: HTMLElement;
}

interface SubCellEntry {
  id: string;
  pos: number;
  el: HTMLElement;
  video: HTMLVideoElement;
  hls: Hls | null;
  quality: MultiviewSubQuality;
  channelName: string;
  cleanup: () => void;
}

interface SearchPopoverState {
  pos: number;
  box: HTMLElement;
  list: HTMLUListElement;
  results: LiveSearchChannel[];
  timer: number;
  seq: number;
  outsideHandler: (e: MouseEvent) => void;
}

let initialized = false;
let enabled = true;
let gridSize: MultiviewGridSize = MULTIVIEW_GRID_SIZE_DEFAULT;
let subQuality: MultiviewSubQuality = MULTIVIEW_SUB_QUALITY_DEFAULT;
let gridBypassEnabled = true;

let activeHost: MultiviewHost | null = null;
let mainChannelId: string | null = null;
let expectedMainChannelId: string | null = null;
let isSwapping = false;
let swapTimer: number | null = null;
let swapLoadListener: ((e: Event) => void) | null = null;
let swapDomObserver: MutationObserver | null = null;
let swapCoverEl: HTMLCanvasElement | null = null;
let swapCoverTimer: number | null = null;
let swapReadyListener: ((e: Event) => void) | null = null;
let mvSessionSeq = 0;

const cells = new Map<number, SubCellEntry>();
let emptySlots: HTMLElement[] = [];
let slotCoords: MultiviewSlotCoord[] = [];
let toolbarEl: HTMLElement | null = null;
let activeSearch: SearchPopoverState | null = null;
let resizeObserver: ResizeObserver | null = null;

const volumeCache = new Map<string, number>();
let draggedChannelId: string | null = null;
let keydownBound = false;
let visibilityBound = false;
let dndBound = false;

const getCurrentMainChannelId = (): string => getChannelIDByUrl(location.href).toLowerCase();

const isSubChannelActive = (channelId: string): boolean => {
  const lower = channelId.toLowerCase();
  for (const entry of cells.values()) {
    if (entry.id === lower) return true;
  }
  return false;
};

const getSavedVolume = (channelId: string): number => volumeCache.get(channelId.toLowerCase()) ?? 0;

const saveVolume = (channelId: string, volume: number): void => {
  const key = channelId.toLowerCase();
  const clamped = Math.max(0, Math.min(1, Math.round(volume * 100) / 100));
  volumeCache.delete(key);
  volumeCache.set(key, clamped);
  if (volumeCache.size > MAX_VOLUME_CACHE) {
    const oldest = volumeCache.keys().next().value;
    if (oldest !== undefined) volumeCache.delete(oldest);
  }
};

export const findMultiviewHost = (): MultiviewHost | null => {
  const playerLayout = document.getElementById(PLAYER_LAYOUT_ID);
  if (!playerLayout) return null;

  const mainCandidate = playerLayout.parentElement?.parentElement;
  const hostCandidate = mainCandidate?.parentElement;
  if (mainCandidate && hostCandidate && mainCandidate.closest('#layout-body main')) {
    return { host: hostCandidate, main: mainCandidate };
  }

  if (playerLayout.parentElement) {
    return { host: playerLayout.parentElement, main: playerLayout };
  }

  return null;
};

const positionSlotElement = (el: HTMLElement, coord: MultiviewSlotCoord): void => {
  el.style.left = `${coord.leftPct}%`;
  el.style.top = `${coord.topPct}%`;
};

const closeSearchPopover = (): void => {
  if (!activeSearch) return;
  window.clearTimeout(activeSearch.timer);
  document.removeEventListener('mousedown', activeSearch.outsideHandler, true);
  activeSearch.box.remove();
  activeSearch = null;
};

const updateToggleButtonState = (): void => {
  const root = document.getElementById(MULTIVIEW_TOGGLE_BTN_ID);
  const btn = root?.querySelector('button');
  if (!btn) return;
  const isActive = Boolean(activeHost);
  btn.dataset.active = String(isActive);
  btn.setAttribute('aria-pressed', String(isActive));
  btn.querySelector('.czp-mv-toggle-button')?.classList.toggle('czp-mv-toggle-button--active', isActive);
  const tooltip = btn.querySelector('.pzp-button__tooltip');
  if (tooltip) tooltip.textContent = isActive ? '멀티뷰 종료' : '멀티뷰';
};

const applySubCellLevel = (entry: SubCellEntry, mode: MultiviewSubQuality): void => {
  entry.quality = mode;
  const select = entry.el.querySelector<HTMLSelectElement>('.czp-mv-quality');
  if (select && select.value !== mode) select.value = mode;

  const hls = entry.hls;
  if (!hls || !Array.isArray(hls.levels) || hls.levels.length === 0) return;

  const heightPx = Math.round(entry.el.getBoundingClientRect().height * (window.devicePixelRatio || 1));
  const levelIdx = pickSubHlsLevel(hls.levels, mode, heightPx);
  if (levelIdx >= 0 && hls.nextLevel !== levelIdx) {
    hls.nextLevel = levelIdx;
  }
};

const removeSubCell = (pos: number, keepModeIfEmpty = false): void => {
  const entry = cells.get(pos);
  if (!entry) return;

  try {
    entry.cleanup();
  } catch {
    /* noop */
  }
  try {
    entry.hls?.destroy();
  } catch {
    /* noop */
  }
  entry.video.pause();
  entry.video.src = '';
  entry.el.remove();
  cells.delete(pos);

  if (!keepModeIfEmpty && cells.size === 0) {
    exitMultiview();
  }
};

const renderToolbar = (host: HTMLElement): void => {
  toolbarEl?.remove();
  const bar = document.createElement('div');
  bar.className = 'czp-mv-toolbar';

  const gridSizes: Array<{ size: MultiviewGridSize; label: string }> = [
    { size: 2, label: '1+3' },
    { size: 3, label: '1+5' },
    { size: 4, label: '1+7' },
  ];

  for (const item of gridSizes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = item.label;
    btn.dataset.grid = String(item.size);
    btn.dataset.active = String(gridSize === item.size);
    btn.addEventListener('click', () => {
      applyGridSizeChange(item.size);
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.set({ [MULTIVIEW_GRID_SIZE]: String(item.size) });
      }
    });
    bar.appendChild(btn);
  }

  const sep = document.createElement('span');
  sep.className = 'czp-mv-toolbar-sep';
  bar.appendChild(sep);

  const syncBtn = document.createElement('button');
  syncBtn.type = 'button';
  syncBtn.textContent = '지연 점프';
  syncBtn.title = '모든 화면을 최신 라이브 지점으로 동기화';
  syncBtn.addEventListener('click', () => {
    syncAllLatency();
  });
  bar.appendChild(syncBtn);

  const exitBtn = document.createElement('button');
  exitBtn.type = 'button';
  exitBtn.className = 'czp-mv-exit';
  exitBtn.textContent = '종료';
  exitBtn.title = '멀티뷰 종료 (ESC)';
  exitBtn.addEventListener('click', () => {
    exitMultiview();
  });
  bar.appendChild(exitBtn);

  host.appendChild(bar);
  toolbarEl = bar;
};

const openSearchPopover = (pos: number): void => {
  const alreadySame = activeSearch?.pos === pos;
  closeSearchPopover();
  const slotEl = emptySlots[pos];
  const coord = slotCoords[pos];
  if (alreadySame || !slotEl || !coord) return;

  const slotContainer = slotEl.querySelector('.czp-mv-slot');
  if (!slotContainer) return;

  const box = document.createElement('div');
  box.className = coord.isBottomRow ? 'czp-mv-search up' : 'czp-mv-search';

  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = '채널 이름 검색';
  input.maxLength = 40;

  const list = document.createElement('ul');
  box.append(input, list);
  slotContainer.appendChild(box);

  const outsideHandler = (e: MouseEvent) => {
    const target = e.target as Element | null;
    if (target && !box.contains(target) && !target.closest('.czp-mv-add')) {
      closeSearchPopover();
    }
  };

  const state: SearchPopoverState = {
    pos,
    box,
    list,
    results: [],
    timer: 0,
    seq: 0,
    outsideHandler,
  };
  activeSearch = state;

  const renderResults = (channels: LiveSearchChannel[], emptyText?: string): void => {
    if (activeSearch !== state) return;
    state.results = channels;
    list.replaceChildren(
      ...channels.map(ch => {
        const li = document.createElement('li');
        const img = document.createElement('img');
        img.src = ch.channelImageUrl || DEFAULT_PROFILE_IMG;
        img.alt = '';
        const span = document.createElement('span');
        span.textContent = ch.channelName;
        li.append(img, span);
        li.addEventListener('click', () => {
          const targetPos = state.pos;
          closeSearchPopover();
          void addSubChannel(ch.channelId, targetPos);
        });
        return li;
      }),
      ...(emptyText
        ? [
            (() => {
              const emptyLi = document.createElement('li');
              emptyLi.className = 'czp-mv-search-empty';
              emptyLi.textContent = emptyText;
              return emptyLi;
            })(),
          ]
        : []),
    );
  };

  const getExcludeSet = (): Set<string> => {
    const set = new Set<string>();
    const mainId = mainChannelId || getCurrentMainChannelId();
    if (mainId) set.add(mainId.toLowerCase());
    for (const entry of cells.values()) set.add(entry.id);
    return set;
  };

  const refreshFollowingResults = (): void => {
    const seq = ++state.seq;
    void fetchFollowingLiveChannels().then(apiList => {
      if (activeSearch !== state || state.seq !== seq || input.value.trim() !== '') return;
      if (apiList === null) return;
      const exclude = getExcludeSet();
      const filtered = apiList.filter(ch => !exclude.has(ch.channelId.toLowerCase()));
      renderResults(filtered, filtered.length === 0 ? '방송 중인 팔로잉 채널이 없습니다' : undefined);
    });
  };

  // 초기에는 사이드바 DOM 목록을 즉시 보여주고, 곧바로 팔로잉 API(파티·접힌 채널 포함)로 갱신
  const initial = readSidebarLiveChannels(getExcludeSet());
  renderResults(initial, initial.length === 0 ? '방송 중인 팔로잉 채널을 불러오는 중...' : undefined);
  refreshFollowingResults();

  document.addEventListener('mousedown', outsideHandler, true);

  input.addEventListener('input', () => {
    window.clearTimeout(state.timer);
    const keyword = input.value.trim();
    if (!keyword) {
      const sidebarList = readSidebarLiveChannels(getExcludeSet());
      renderResults(sidebarList, sidebarList.length === 0 ? '방송 중인 팔로잉 채널이 없습니다' : undefined);
      refreshFollowingResults();
      return;
    }

    state.timer = window.setTimeout(async () => {
      const seq = ++state.seq;
      const exclude = getExcludeSet();
      const found = (await searchLiveChannels(keyword)).filter(ch => !exclude.has(ch.channelId.toLowerCase()));
      if (activeSearch !== state || state.seq !== seq) return;
      renderResults(found, found.length === 0 ? '방송 중인 채널이 없습니다' : undefined);
    }, 250);
  });

  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeSearchPopover();
    } else if (e.key === 'Enter' && state.results.length === 1) {
      const only = state.results[0];
      const targetPos = state.pos;
      closeSearchPopover();
      void addSubChannel(only.channelId, targetPos);
    }
  });

  input.focus({ preventScroll: true });
};

const rebuildEmptySlots = (): void => {
  if (!activeHost) return;
  closeSearchPopover();
  for (const el of emptySlots) el.remove();
  slotCoords = computeMultiviewSlots(gridSize);
  document.documentElement.style.setProperty('--czp-mv-n', String(gridSize));

  emptySlots = slotCoords.map((coord, idx) => {
    const emptyEl = document.createElement('div');
    emptyEl.className = 'czp-mv-empty';
    emptyEl.dataset.czpMvPos = String(idx);

    const numSpan = document.createElement('span');
    numSpan.textContent = String(idx + 2);

    const slotWrap = document.createElement('div');
    slotWrap.className = 'czp-mv-slot';

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'czp-mv-add';
    addBtn.setAttribute('aria-label', '채널 추가');
    addBtn.addEventListener('click', () => openSearchPopover(idx));

    slotWrap.appendChild(addBtn);
    emptyEl.append(numSpan, slotWrap);
    positionSlotElement(emptyEl, coord);
    const firstCell = activeHost?.host.querySelector('.czp-mv-cell') ?? null;
    activeHost?.host.insertBefore(emptyEl, firstCell);
    return emptyEl;
  });
};

const applyGridSizeChange = (nextSize: MultiviewGridSize): void => {
  gridSize = nextSize;
  if (!activeHost) return;

  const existingEntries = [...cells.entries()].sort((a, b) => a[0] - b[0]).map(([, entry]) => entry);
  cells.clear();
  rebuildEmptySlots();
  renderToolbar(activeHost.host);

  existingEntries.forEach((entry, idx) => {
    if (idx >= slotCoords.length) {
      try {
        entry.cleanup();
      } catch {
        /* noop */
      }
      try {
        entry.hls?.destroy();
      } catch {
        /* noop */
      }
      entry.video.pause();
      entry.video.src = '';
      entry.el.remove();
      return;
    }
    entry.pos = idx;
    entry.el.dataset.czpMvPos = String(idx);
    cells.set(idx, entry);
    positionSlotElement(entry.el, slotCoords[idx]);
    if (entry.quality === 'auto') applySubCellLevel(entry, 'auto');
    if (entry.video.paused && !document.hidden) {
      entry.video.play().catch(() => {});
    }
  });
};

type ParentWithMoveBefore = ParentNode & {
  moveBefore?: (node: Node, child: Node | null) => void;
};

const moveNodePreservingMedia = (parent: HTMLElement, node: Node): void => {
  if (node.parentNode === parent && !node.nextSibling) return;
  const mover = (parent as ParentWithMoveBefore).moveBefore;
  if (typeof mover === 'function' && node.isConnected && parent.isConnected) {
    try {
      mover.call(parent, node, null);
      return;
    } catch {
      /* 섀도우 루트·문서 경계 등 moveBefore 불가 시 appendChild 로 폴백한다. */
    }
  }
  parent.appendChild(node);
};

const scheduleElementFadeRemoval = (el: HTMLElement, onDone?: () => void): number => {
  el.classList.add('is-fading');
  return window.setTimeout(() => {
    el.remove();
    onDone?.();
  }, 200);
};

const clearSwapCover = (): void => {
  if (swapCoverTimer !== null) {
    window.clearTimeout(swapCoverTimer);
    swapCoverTimer = null;
  }
  if (swapReadyListener) {
    document.removeEventListener('loadeddata', swapReadyListener, true);
    document.removeEventListener('canplay', swapReadyListener, true);
    document.removeEventListener('playing', swapReadyListener, true);
    swapReadyListener = null;
  }
  swapCoverEl?.remove();
  swapCoverEl = null;
};

const fadeOutSwapCover = (): void => {
  if (!swapCoverEl) {
    clearSwapCover();
    return;
  }
  if (swapReadyListener) {
    document.removeEventListener('loadeddata', swapReadyListener, true);
    document.removeEventListener('canplay', swapReadyListener, true);
    document.removeEventListener('playing', swapReadyListener, true);
    swapReadyListener = null;
  }
  if (swapCoverTimer !== null) {
    window.clearTimeout(swapCoverTimer);
    swapCoverTimer = null;
  }
  const cover = swapCoverEl;
  swapCoverTimer = scheduleElementFadeRemoval(cover, () => {
    if (swapCoverEl === cover) {
      swapCoverEl = null;
      swapCoverTimer = null;
    }
  });
};

const createVideoSnapshotCanvas = (video: HTMLVideoElement | null, className: string): HTMLCanvasElement | null => {
  if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.className = className;
    canvas.setAttribute('aria-hidden', 'true');
    return canvas;
  } catch {
    return null;
  }
};

const clearSwapListeners = (): void => {
  if (swapTimer !== null) {
    window.clearTimeout(swapTimer);
    swapTimer = null;
  }
  if (swapLoadListener) {
    document.removeEventListener('loadstart', swapLoadListener, true);
    swapLoadListener = null;
  }
  swapDomObserver?.disconnect();
  swapDomObserver = null;
  document.documentElement.classList.remove('czp-mv-swapping');
};

const reattachHost = (nextHost: MultiviewHost): void => {
  if (activeHost) {
    delete activeHost.host.dataset.czpMvHost;
    delete activeHost.main.dataset.czpMvMain;
  }
  activeHost = nextHost;
  nextHost.host.dataset.czpMvHost = 'true';
  nextHost.main.dataset.czpMvMain = 'true';

  resizeObserver?.disconnect();
  resizeObserver?.observe(nextHost.host);

  for (const el of emptySlots) moveNodePreservingMedia(nextHost.host, el);
  for (const entry of cells.values()) {
    moveNodePreservingMedia(nextHost.host, entry.el);
    if (entry.video.paused && !document.hidden) {
      entry.video.play().catch(() => {});
    }
  }
  if (toolbarEl) moveNodePreservingMedia(nextHost.host, toolbarEl);
  if (swapCoverEl) moveNodePreservingMedia(nextHost.main, swapCoverEl);
};

export const swapWithMain = (cellPos: number): void => {
  if (isSwapping || !activeHost) return;
  const targetCell = cells.get(cellPos);
  const prevMainId = mainChannelId || getCurrentMainChannelId();
  if (!targetCell || !prevMainId || targetCell.id === prevMainId) return;

  isSwapping = true;
  document.documentElement.classList.add('czp-mv-swapping');
  clearSwapCover();
  const targetId = targetCell.id;
  expectedMainChannelId = targetId;
  const sessionAtStart = mvSessionSeq;

  // 전환 직후 서브 슬롯이 즉시 스트림을 열 수 있도록 SPA 이동과 병렬로 live-detail 을 미리 조회한다.
  const prevDetailPromise = getLiveDetail(prevMainId, { gridBypass: gridBypassEnabled });

  const targetCover = createVideoSnapshotCanvas(targetCell.video, 'czp-mv-swap-cover');
  const mainCover = createVideoSnapshotCanvas(
    document.querySelector<HTMLVideoElement>(WEBPLAYER_VIDEO),
    'czp-mv-sub-cover',
  );

  if (targetCover) {
    activeHost.main.appendChild(targetCover);
    swapCoverEl = targetCover;
  }

  // SPA 라우터가 host/main DOM 을 교체하는 즉시 서브 셀·스냅샷 커버를 새 컨테이너로 무손실 이동해 깜빡임을 차단한다.
  const layoutMain = document.querySelector('#layout-body main');
  if (layoutMain && typeof MutationObserver !== 'undefined') {
    swapDomObserver = new MutationObserver(() => {
      if (!isSwapping || sessionAtStart !== mvSessionSeq || !activeHost) return;
      const nextHost = findMultiviewHost();
      if (nextHost && (nextHost.host !== activeHost.host || nextHost.main !== activeHost.main)) {
        reattachHost(nextHost);
      }
    });
    swapDomObserver.observe(layoutMain, { childList: true, subtree: true });
  }

  let finished = false;
  const finalizeSwap = (): void => {
    if (finished) return;
    finished = true;
    clearSwapListeners();
    isSwapping = false;

    if (sessionAtStart !== mvSessionSeq || !activeHost) {
      mainCover?.remove();
      clearSwapCover();
      return;
    }

    const nextHost = findMultiviewHost();
    if (!nextHost) {
      mainCover?.remove();
      clearSwapCover();
      exitMultiview();
      return;
    }

    mainChannelId = targetId;
    if (nextHost.host !== activeHost.host || nextHost.main !== activeHost.main) {
      reattachHost(nextHost);
    }

    removeSubCell(cellPos, true);
    void addSubChannel(prevMainId, cellPos, {
      startMuted: true,
      coverCanvas: mainCover,
      detailPromise: prevDetailPromise,
    });

    if (swapCoverEl) {
      const mainVideo = document.querySelector<HTMLVideoElement>(WEBPLAYER_VIDEO);
      if (mainVideo && mainVideo.readyState >= 2) {
        fadeOutSwapCover();
      } else {
        swapReadyListener = (e: Event) => {
          const el = e.target as Element | null;
          if (el?.matches?.(WEBPLAYER_VIDEO)) {
            fadeOutSwapCover();
          }
        };
        document.addEventListener('loadeddata', swapReadyListener, true);
        document.addEventListener('canplay', swapReadyListener, true);
        document.addEventListener('playing', swapReadyListener, true);
        swapCoverTimer = window.setTimeout(fadeOutSwapCover, 1500);
      }
    }
  };

  swapLoadListener = (e: Event) => {
    const target = e.target as Element | null;
    if (target?.matches?.(WEBPLAYER_VIDEO)) {
      window.requestAnimationFrame(finalizeSwap);
    }
  };
  document.addEventListener('loadstart', swapLoadListener, true);
  swapTimer = window.setTimeout(finalizeSwap, SWAP_TIMEOUT_MS);

  history.pushState(null, '', `/live/${targetId}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

export const syncAllLatency = (): void => {
  const videos: HTMLVideoElement[] = [];
  const mainVideo = document.querySelector<HTMLVideoElement>(WEBPLAYER_VIDEO);
  if (mainVideo) videos.push(mainVideo);
  for (const entry of cells.values()) videos.push(entry.video);

  for (const video of videos) {
    try {
      if (video.seekable && video.seekable.length > 0) {
        const end = video.seekable.end(video.seekable.length - 1);
        if (Number.isFinite(end) && end - video.currentTime > 2) {
          video.currentTime = Math.max(0, end - 1.5);
        }
      }
    } catch {
      /* noop */
    }
  }
};

const onDocumentKeyDown = (e: KeyboardEvent): void => {
  if (e.key !== 'Escape' || !activeHost) return;
  const target = e.target as Element | null;
  if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
  if (activeSearch) {
    closeSearchPopover();
    return;
  }
  exitMultiview();
};

const onVisibilityChange = (): void => {
  for (const entry of cells.values()) {
    if (document.hidden) {
      entry.video.pause();
    } else {
      entry.video.play().catch(() => {});
    }
  }
};

export const enterMultiview = (): boolean => {
  if (activeHost) return true;
  if (!enabled || !isLivePage()) return false;

  const host = findMultiviewHost();
  if (!host) return false;

  mvSessionSeq += 1;
  activeHost = host;
  mainChannelId = getCurrentMainChannelId();
  expectedMainChannelId = mainChannelId;

  host.host.dataset.czpMvHost = 'true';
  host.main.dataset.czpMvMain = 'true';
  document.documentElement.classList.add('czp-mv');

  rebuildEmptySlots();
  renderToolbar(host.host);

  if (!resizeObserver && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      for (const entry of cells.values()) {
        if (entry.quality === 'auto') applySubCellLevel(entry, 'auto');
      }
    });
  }
  resizeObserver?.disconnect();
  resizeObserver?.observe(host.host);

  if (!keydownBound) {
    document.addEventListener('keydown', onDocumentKeyDown);
    keydownBound = true;
  }
  if (!visibilityBound) {
    document.addEventListener('visibilitychange', onVisibilityChange);
    visibilityBound = true;
  }

  updateToggleButtonState();
  return true;
};

export const exitMultiview = (): void => {
  mvSessionSeq += 1;
  clearSwapListeners();
  clearSwapCover();
  isSwapping = false;
  expectedMainChannelId = null;
  mainChannelId = null;
  closeSearchPopover();

  for (const pos of [...cells.keys()]) {
    removeSubCell(pos, true);
  }

  for (const el of emptySlots) el.remove();
  emptySlots = [];
  slotCoords = [];

  toolbarEl?.remove();
  toolbarEl = null;

  if (activeHost) {
    delete activeHost.host.dataset.czpMvHost;
    delete activeHost.main.dataset.czpMvMain;
    activeHost = null;
  }

  resizeObserver?.disconnect();
  document.documentElement.classList.remove('czp-mv');
  document.documentElement.style.removeProperty('--czp-mv-n');

  if (keydownBound) {
    document.removeEventListener('keydown', onDocumentKeyDown);
    keydownBound = false;
  }
  if (visibilityBound) {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    visibilityBound = false;
  }

  updateToggleButtonState();
};

export const toggleMultiview = (): void => {
  if (activeHost) {
    exitMultiview();
  } else {
    enterMultiview();
  }
};

export const addSubChannel = async (
  rawChannelId: string,
  preferredPos?: number,
  options?: { startMuted?: boolean; coverCanvas?: HTMLCanvasElement | null; detailPromise?: Promise<LiveDetail> },
): Promise<boolean> => {
  const channelId = rawChannelId.toLowerCase();
  if (!enabled || !channelId) {
    options?.coverCanvas?.remove();
    return false;
  }

  const currentMain = mainChannelId || getCurrentMainChannelId();
  if (channelId === currentMain || isSubChannelActive(channelId)) {
    options?.coverCanvas?.remove();
    return false;
  }

  if (!activeHost && !enterMultiview()) {
    options?.coverCanvas?.remove();
    return false;
  }

  let slotPos = -1;
  if (typeof preferredPos === 'number' && slotCoords[preferredPos] && !cells.has(preferredPos)) {
    slotPos = preferredPos;
  } else {
    slotPos = slotCoords.findIndex((_, idx) => !cells.has(idx));
  }
  if (slotPos < 0) {
    options?.coverCanvas?.remove();
    return false;
  }

  const sessionSeq = mvSessionSeq;
  const coord = slotCoords[slotPos];
  const cellEl = document.createElement('div');
  cellEl.className = 'czp-mv-cell';
  cellEl.dataset.czpMvPos = String(slotPos);
  cellEl.dataset.czpMvChannel = channelId;
  positionSlotElement(cellEl, coord);

  const screen = document.createElement('div');
  screen.className = 'czp-mv-screen';

  const video = document.createElement('video');
  video.dataset.czpMvVideo = 'true';
  video.playsInline = true;
  video.autoplay = true;
  video.disablePictureInPicture = true;

  const coverCanvas = options?.coverCanvas ?? null;
  let coverTimer: number | null = null;
  let coverFaded = false;
  const detachSubCoverListeners = (): void => {
    video.removeEventListener('loadeddata', fadeOutSubCover);
    video.removeEventListener('canplay', fadeOutSubCover);
    video.removeEventListener('playing', fadeOutSubCover);
  };
  const fadeOutSubCover = (): void => {
    if (!coverCanvas || coverFaded) return;
    coverFaded = true;
    detachSubCoverListeners();
    if (coverTimer !== null) {
      window.clearTimeout(coverTimer);
      coverTimer = null;
    }
    coverTimer = scheduleElementFadeRemoval(coverCanvas, () => {
      coverTimer = null;
    });
  };
  const cleanupSubCover = (): void => {
    detachSubCoverListeners();
    if (coverTimer !== null) {
      window.clearTimeout(coverTimer);
      coverTimer = null;
    }
    coverCanvas?.remove();
  };
  if (coverCanvas) {
    video.addEventListener('loadeddata', fadeOutSubCover);
    video.addEventListener('canplay', fadeOutSubCover);
    video.addEventListener('playing', fadeOutSubCover);
    coverTimer = window.setTimeout(fadeOutSubCover, 1500);
  }

  const initialVol = options?.startMuted ? 0 : getSavedVolume(channelId);
  video.volume = initialVol;
  video.muted = initialVol === 0;

  const overlay = document.createElement('div');
  overlay.className = 'czp-mv-overlay';

  const topBar = document.createElement('div');
  topBar.className = 'czp-mv-top-bar';

  const badgeGroup = document.createElement('div');
  badgeGroup.className = 'czp-mv-badge-group';

  const nameSpan = document.createElement('span');
  nameSpan.className = 'czp-mv-name';
  nameSpan.textContent = '로딩 중...';

  const hintSpan = document.createElement('span');
  hintSpan.className = 'czp-mv-hint';
  hintSpan.textContent = '더블클릭: 메인 전환';

  badgeGroup.append(nameSpan, hintSpan);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'czp-mv-x';
  closeBtn.setAttribute('aria-label', '닫기');
  closeBtn.textContent = '✕';

  topBar.append(badgeGroup, closeBtn);

  const controls = document.createElement('div');
  controls.className = 'czp-mv-controls';

  const volWrap = document.createElement('div');
  volWrap.className = 'czp-mv-vol';

  const muteBtn = document.createElement('button');
  muteBtn.type = 'button';
  muteBtn.className = 'czp-mv-mute';
  muteBtn.setAttribute('aria-label', '음소거 전환');

  const volRange = document.createElement('input');
  volRange.type = 'range';
  volRange.className = 'czp-mv-vol-range';
  volRange.min = '0';
  volRange.max = '1';
  volRange.step = '0.05';
  volRange.value = String(initialVol);

  let lastNonZeroVol = initialVol > 0 ? initialVol : 0.5;
  const syncVolUi = (): void => {
    const effective = video.muted ? 0 : video.volume;
    muteBtn.textContent = effective === 0 ? '🔇' : '🔊';
    volRange.value = String(effective);
  };
  syncVolUi();

  muteBtn.addEventListener('click', e => {
    e.stopPropagation();
    if (video.muted || video.volume === 0) {
      video.muted = false;
      video.volume = lastNonZeroVol;
    } else {
      lastNonZeroVol = video.volume;
      video.muted = true;
    }
    saveVolume(channelId, video.muted ? 0 : video.volume);
    syncVolUi();
  });

  volRange.addEventListener('input', e => {
    e.stopPropagation();
    const nextVol = Number(volRange.value);
    if (nextVol > 0) lastNonZeroVol = nextVol;
    video.volume = nextVol;
    video.muted = nextVol === 0;
    saveVolume(channelId, nextVol);
    syncVolUi();
  });

  const onVolWheel = (e: WheelEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    const base = video.muted ? 0 : video.volume;
    const next = Math.max(0, Math.min(1, Math.round((base + delta) * 20) / 20));
    if (next > 0) lastNonZeroVol = next;
    video.volume = next;
    video.muted = next === 0;
    saveVolume(channelId, next);
    syncVolUi();
  };
  volWrap.addEventListener('wheel', onVolWheel, { passive: false });
  volWrap.append(muteBtn, volRange);

  const qualitySelect = document.createElement('select');
  qualitySelect.className = 'czp-mv-quality';
  qualitySelect.setAttribute('aria-label', '서브 화면 화질');
  const qOpts: Array<{ value: MultiviewSubQuality; label: string }> = [
    { value: 'auto', label: '자동' },
    { value: '360', label: '360p' },
    { value: '480', label: '480p' },
    { value: '720', label: '720p' },
    { value: '1080', label: '1080p' },
  ];
  for (const opt of qOpts) {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    qualitySelect.appendChild(o);
  }
  qualitySelect.value = subQuality;

  controls.append(volWrap, qualitySelect);
  overlay.append(topBar, controls);
  if (coverCanvas) {
    screen.append(video, coverCanvas, overlay);
  } else {
    screen.append(video, overlay);
  }
  cellEl.appendChild(screen);

  const entry: SubCellEntry = {
    id: channelId,
    pos: slotPos,
    el: cellEl,
    video,
    hls: null,
    quality: subQuality,
    channelName: '',
    cleanup: () => {
      volWrap.removeEventListener('wheel', onVolWheel);
      cleanupSubCover();
    },
  };

  closeBtn.addEventListener('click', e => {
    e.stopPropagation();
    removeSubCell(entry.pos);
  });

  qualitySelect.addEventListener('change', e => {
    e.stopPropagation();
    applySubCellLevel(entry, normalizeMultiviewSubQuality(qualitySelect.value));
  });

  cellEl.addEventListener('dblclick', e => {
    const target = e.target as Element | null;
    if (target?.closest('.czp-mv-controls, .czp-mv-x, button, input, select, .czp-mv-search')) return;
    e.preventDefault();
    e.stopPropagation();
    swapWithMain(entry.pos);
  });

  cells.set(slotPos, entry);
  activeHost?.host.appendChild(cellEl);

  const detail = await (options?.detailPromise ?? getLiveDetail(channelId, { gridBypass: gridBypassEnabled }));
  if (sessionSeq !== mvSessionSeq || cells.get(slotPos) !== entry) {
    return false;
  }

  entry.channelName = detail.channelName || detail.title || channelId;
  nameSpan.textContent = entry.channelName;

  if (!detail.hlsUrl) {
    removeSubCell(slotPos);
    return false;
  }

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
    entry.hls = hls;
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      if (sessionSeq !== mvSessionSeq || cells.get(slotPos) !== entry) return;
      applySubCellLevel(entry, entry.quality);
      video.play().catch(logWarning);
    });
    hls.loadSource(detail.hlsUrl);
    hls.attachMedia(video);
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.src = detail.hlsUrl;
    video.play().catch(() => {});
  }

  return true;
};

const clearDropHighlights = (): void => {
  document.querySelector('#layout-body main')?.classList.remove('czp-mv-drop-target');
  document.querySelectorAll('.czp-mv-drop-over').forEach(el => el.classList.remove('czp-mv-drop-over'));
};

const installDragAndDropHandlers = (): void => {
  if (dndBound) return;
  dndBound = true;

  document.addEventListener(
    'dragstart',
    e => {
      if (!enabled) return;
      const target = e.target as Element | null;
      const sidebarAnchor = target?.closest?.('#sidebar a[href^="/live/"]') as HTMLAnchorElement | null;
      if (!sidebarAnchor) return;
      const id = getChannelIDByUrl(sidebarAnchor.getAttribute('href') ?? '').toLowerCase();
      if (!id) return;
      draggedChannelId = id;
      e.dataTransfer?.setData('text/x-czp-channel', id);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
    },
    true,
  );

  document.addEventListener('dragend', () => {
    draggedChannelId = null;
    clearDropHighlights();
  });

  document.addEventListener('dragover', e => {
    if (!enabled || !draggedChannelId || !isLivePage()) return;
    const target = e.target as Element | null;
    const slotTarget = target?.closest?.('.czp-mv-empty, .czp-mv-cell') as HTMLElement | null;
    const mainTarget = target?.closest?.('#layout-body main') as HTMLElement | null;
    if (!slotTarget && !mainTarget) return;

    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';

    clearDropHighlights();
    if (slotTarget) {
      slotTarget.classList.add('czp-mv-drop-over');
    } else if (mainTarget && !activeHost) {
      mainTarget.classList.add('czp-mv-drop-target');
    }
  });

  document.addEventListener('dragleave', e => {
    const target = e.target as Element | null;
    const related = e.relatedTarget as Element | null;
    const mainEl = document.querySelector('#layout-body main');
    if (mainEl && target === mainEl && (!related || !mainEl.contains(related))) {
      mainEl.classList.remove('czp-mv-drop-target');
    }
    const slotEl = target?.closest?.('.czp-mv-empty, .czp-mv-cell');
    if (slotEl && (!related || !slotEl.contains(related))) {
      slotEl.classList.remove('czp-mv-drop-over');
    }
  });

  document.addEventListener('drop', e => {
    if (!enabled || !isLivePage()) return;
    const channelId = (draggedChannelId || e.dataTransfer?.getData('text/x-czp-channel') || '').toLowerCase();
    draggedChannelId = null;
    clearDropHighlights();
    if (!channelId) return;

    const target = e.target as Element | null;
    const slotEl = target?.closest?.('.czp-mv-empty, .czp-mv-cell') as HTMLElement | null;
    const mainTarget = target?.closest?.('#layout-body main');
    if (!slotEl && !mainTarget) return;

    e.preventDefault();
    const posAttr = slotEl?.dataset.czpMvPos;
    const pos = posAttr !== undefined ? Number(posAttr) : undefined;
    if (typeof pos === 'number' && Number.isInteger(pos) && cells.has(pos)) {
      if (cells.get(pos)?.id === channelId || isSubChannelActive(channelId) || channelId === (mainChannelId || getCurrentMainChannelId())) {
        return;
      }
      removeSubCell(pos, true);
      void addSubChannel(channelId, pos);
      return;
    }

    void addSubChannel(channelId, typeof pos === 'number' && Number.isInteger(pos) ? pos : undefined);
  });
};

export const mountMultiviewToggleButton = (parent: Element | null, featureEnabled: boolean): void => {
  enabled = featureEnabled;
  const existing = document.getElementById(MULTIVIEW_TOGGLE_BTN_ID);

  if (!featureEnabled) {
    existing?.remove();
    if (activeHost) exitMultiview();
    return;
  }

  if (!parent) return;
  if (existing && parent.contains(existing)) {
    updateToggleButtonState();
    return;
  }
  existing?.remove();

  const wrap = document.createElement('div');
  wrap.id = MULTIVIEW_TOGGLE_BTN_ID;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pzp-button pzp-setting-button pzp-pc-setting-button pzp-pc__setting-button';
  btn.setAttribute('aria-label', '멀티뷰');
  btn.dataset.active = String(Boolean(activeHost));
  btn.setAttribute('aria-pressed', String(Boolean(activeHost)));

  const tooltip = document.createElement('span');
  tooltip.className = 'pzp-button__tooltip pzp-button__tooltip--top';
  tooltip.textContent = activeHost ? '멀티뷰 종료' : '멀티뷰';

  const iconWrap = document.createElement('span');
  iconWrap.className = 'pzp-ui-icon pzp-setting-button__icon czp-mv-toggle-button';
  iconWrap.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" class="pzp-ui-icon__svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></svg>';

  btn.append(tooltip, iconWrap);
  btn.addEventListener('click', () => toggleMultiview());
  wrap.appendChild(btn);

  parent.prepend(wrap);
  updateToggleButtonState();
};

export const reconcileMultiview = (): void => {
  if (!activeHost) return;
  if (!isLivePage()) {
    exitMultiview();
    return;
  }
  const currentId = getCurrentMainChannelId();
  if (currentId && currentId !== expectedMainChannelId && currentId !== mainChannelId) {
    exitMultiview();
    return;
  }
  if (!isSwapping && (!activeHost.host.isConnected || !activeHost.main.isConnected)) {
    exitMultiview();
  }
};

export const onMultiviewRouteChange = (): void => {
  reconcileMultiview();
};

export const initMultiview = (): void => {
  if (initialized) return;
  initialized = true;

  installDragAndDropHandlers();

  chrome.storage.local.get(
    [MULTIVIEW_ENABLE, MULTIVIEW_GRID_SIZE, MULTIVIEW_SUB_QUALITY, GRID_BYPASS_ENABLE],
    res => {
      if (typeof res[MULTIVIEW_ENABLE] === 'boolean') enabled = res[MULTIVIEW_ENABLE];
      gridSize = normalizeMultiviewGridSize(res[MULTIVIEW_GRID_SIZE]);
      subQuality = normalizeMultiviewSubQuality(res[MULTIVIEW_SUB_QUALITY]);
      if (typeof res[GRID_BYPASS_ENABLE] === 'boolean') gridBypassEnabled = res[GRID_BYPASS_ENABLE];
    },
  );

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;

    if (changes[MULTIVIEW_ENABLE]) {
      const next = Boolean(changes[MULTIVIEW_ENABLE].newValue);
      enabled = next;
      if (!next) {
        document.getElementById(MULTIVIEW_TOGGLE_BTN_ID)?.remove();
        exitMultiview();
      }
    }

    if (changes[MULTIVIEW_GRID_SIZE]) {
      const nextSize = normalizeMultiviewGridSize(changes[MULTIVIEW_GRID_SIZE].newValue);
      if (nextSize !== gridSize) {
        applyGridSizeChange(nextSize);
      }
    }

    if (changes[MULTIVIEW_SUB_QUALITY]) {
      subQuality = normalizeMultiviewSubQuality(changes[MULTIVIEW_SUB_QUALITY].newValue);
      for (const entry of cells.values()) {
        applySubCellLevel(entry, subQuality);
      }
    }

    if (changes[GRID_BYPASS_ENABLE]) {
      gridBypassEnabled = Boolean(changes[GRID_BYPASS_ENABLE].newValue);
    }
  });
};

export const __resetMultiviewForTest = (): void => {
  exitMultiview();
  volumeCache.clear();
  draggedChannelId = null;
  enabled = true;
  gridSize = MULTIVIEW_GRID_SIZE_DEFAULT;
  subQuality = MULTIVIEW_SUB_QUALITY_DEFAULT;
  gridBypassEnabled = true;
};

export const __getMultiviewStateForTest = () => ({
  active: Boolean(activeHost),
  mainChannelId,
  gridSize,
  subCount: cells.size,
  subChannels: [...cells.entries()].map(([pos, entry]) => ({ pos, id: entry.id })),
});
