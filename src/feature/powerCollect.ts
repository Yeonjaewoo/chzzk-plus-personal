/**
 * 통나무(파워) 자동 수집.
 *
 * - API claim(60초) + 채팅 영역의 수령 버튼 클릭(5초)을 함께 사용한다.
 * - 실제 영상이 재생 중일 때만 수집한다. (일시정지/종료/로딩 중 제외)
 * - 여러 치지직 탭이 열려 있으면 storage lease 로 한 탭만 수집한다.
 */
import { isLivePage } from '../utils/page';
import { POWER_COLLECT_ENABLE, POWER_COLLECT_LEADER } from '../constants/storage';
import { CHAT_CONTAINER } from '../constants/class';
import { getChannelIDByUrl } from '../utils/channel';
import { logWarning } from '../utils/log';
import { findMainPlaybackVideo, findPowerClaimButton, isPowerPlaybackActive } from '../utils/powerDom';

const API_BASE = 'https://api.chzzk.naver.com/service/v1';
const COLLECT_INTERVAL = 60_000; // API claim 수령 주기
const BUTTON_INTERVAL = 5_000; // 보조 버튼 클릭 주기
const BUTTON_COOLDOWN = 3_000; // 같은 버튼을 연속 클릭하지 않는 시간
const LEADER_LEASE = 45_000; // 리더 탭 lease
const LEADER_HEARTBEAT = 15_000; // 리더 lease 갱신 주기

const TAB_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

type LeaderRecord = { id: string; expiresAt: number };

let enabled = false;
let started = false;
let running = false;
let collecting = false;
let isLeader = false;
let lastHref = location.href;

let collectTimer: number | null = null;
let buttonTimer: number | null = null;
let leaderTimer: number | null = null;
let collectTimeout: number | null = null;

const clickedAt = new WeakMap<HTMLButtonElement, number>();

const readLeader = (callback: (leader: LeaderRecord | undefined) => void): void => {
  chrome.storage.local.get([POWER_COLLECT_LEADER], res => {
    callback(res[POWER_COLLECT_LEADER] as LeaderRecord | undefined);
  });
};

const canCollect = (): boolean => {
  if (!enabled || !isLeader || !isLivePage()) return false;
  return isPowerPlaybackActive(findMainPlaybackVideo());
};

const scheduleCollect = (delay: number): void => {
  if (!enabled) return;
  if (collectTimeout !== null) window.clearTimeout(collectTimeout);
  collectTimeout = window.setTimeout(() => {
    collectTimeout = null;
    void collectViaApi();
  }, delay);
};

const collectViaApi = async (): Promise<void> => {
  if (!canCollect() || collecting) return;
  const channelId = getChannelIDByUrl(location.pathname);
  if (!channelId) return;

  collecting = true;
  try {
    const res = await fetch(`${API_BASE}/channels/${channelId}/log-power`, { credentials: 'include' });
    if (!res.ok) return;

    const data = await res.json();
    const claims: Array<{ claimId?: string }> = Array.isArray(data?.content?.claims) ? data.content.claims : [];
    if (claims.length === 0) return;

    for (const claim of claims) {
      if (!claim?.claimId) continue;
      try {
        await fetch(`${API_BASE}/channels/${channelId}/log-power/claims/${claim.claimId}`, {
          method: 'PUT',
          credentials: 'include',
        });
      } catch {
        /* 개별 실패 무시 (다음 주기에 다시 시도) */
      }
    }
  } catch (err) {
    logWarning(err);
  } finally {
    collecting = false;
  }
};

// 보조: 채팅 영역(#aside-chatting)의 "통나무 받기" 버튼이 보이면 클릭.
const clickPowerButton = (): void => {
  if (!canCollect()) return;
  const aside = document.querySelector(CHAT_CONTAINER);
  if (!aside) return;

  const button = findPowerClaimButton(aside);
  if (!button) return;

  const now = Date.now();
  if (now - (clickedAt.get(button) ?? 0) < BUTTON_COOLDOWN) return;
  clickedAt.set(button, now);
  button.click();
};

const releaseLeadership = (): void => {
  isLeader = false;
  readLeader(leader => {
    // 해제 도중 다시 켜졌다면 새 리더 기록을 지우지 않는다.
    if (leader?.id === TAB_ID && !enabled) chrome.storage.local.remove(POWER_COLLECT_LEADER);
  });
};

const claimLeadership = (): void => {
  if (!enabled) return;

  readLeader(leader => {
    if (!enabled) return;

    const now = Date.now();
    if (leader && leader.id !== TAB_ID && leader.expiresAt > now) {
      isLeader = false;
      return;
    }

    const next: LeaderRecord = { id: TAB_ID, expiresAt: now + LEADER_LEASE };
    chrome.storage.local.set({ [POWER_COLLECT_LEADER]: next }, () => {
      // 동시에 여러 탭이 lease 를 갱신했을 수 있으므로 실제 저장된 리더를 다시 확인한다.
      readLeader(confirmed => {
        const owned = confirmed?.id === TAB_ID;
        if (owned && !isLeader) scheduleCollect(1000);
        isLeader = owned;
      });
    });
  });
};

const checkRouteChange = (): void => {
  if (location.href === lastHref) return;
  lastHref = location.href;
  if (!enabled) return;

  claimLeadership();
  scheduleCollect(2000);
};

const start = (): void => {
  if (running) return;
  running = true;
  lastHref = location.href;

  claimLeadership();
  leaderTimer = window.setInterval(claimLeadership, LEADER_HEARTBEAT);
  collectTimer = window.setInterval(() => {
    checkRouteChange();
    void collectViaApi();
  }, COLLECT_INTERVAL);
  buttonTimer = window.setInterval(() => {
    checkRouteChange();
    clickPowerButton();
  }, BUTTON_INTERVAL);

  scheduleCollect(3000); // 진입 직후 1회
};

const stop = (): void => {
  if (!running) return;
  running = false;

  if (collectTimer !== null) {
    window.clearInterval(collectTimer);
    collectTimer = null;
  }
  if (buttonTimer !== null) {
    window.clearInterval(buttonTimer);
    buttonTimer = null;
  }
  if (leaderTimer !== null) {
    window.clearInterval(leaderTimer);
    leaderTimer = null;
  }
  if (collectTimeout !== null) {
    window.clearTimeout(collectTimeout);
    collectTimeout = null;
  }

  releaseLeadership();
};

const handlePlaybackStart = (event: Event): void => {
  if (!(event.target instanceof HTMLVideoElement)) return;
  scheduleCollect(1500);
};

const handleResume = (): void => {
  if (!enabled) return;
  claimLeadership();
  scheduleCollect(1000);
};

const handleStorageChanged = (changes: { [key: string]: chrome.storage.StorageChange }, area: string): void => {
  if (area !== 'local') return;

  if (POWER_COLLECT_ENABLE in changes) {
    enabled = !!changes[POWER_COLLECT_ENABLE].newValue;
    if (enabled) start();
    else stop();
  }

  if (POWER_COLLECT_LEADER in changes) {
    const leader = changes[POWER_COLLECT_LEADER].newValue as LeaderRecord | undefined;
    isLeader = Boolean(leader && leader.id === TAB_ID && leader.expiresAt > Date.now());
  }
};

export const initPowerCollect = (): void => {
  if (started) return;
  started = true;

  chrome.storage.local.get([POWER_COLLECT_ENABLE], res => {
    enabled = !!res[POWER_COLLECT_ENABLE];
    if (enabled) start();
  });
  chrome.storage.onChanged.addListener(handleStorageChanged);

  document.addEventListener('playing', handlePlaybackStart, true);
  document.addEventListener('visibilitychange', handleResume);
  window.addEventListener('focus', handleResume);
};
