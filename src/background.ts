import {
  PREVIEW_ENABLE,
  GUARD_ENALBE,
  CHAT_STORAGE_ENABLE,
  FAVORITE_ENABLE,
  LAYOUT_CUSTOM_ENABLE,
  BUFFER_DISPLAY_ENABLE,
  AUDIO_COMPRESSOR,
  AUDIO_COMPRESSOR_AUTO,
  WHEEL_VOLUME_ENABLE,
  FAST_BUTTON,
  CHAT_EMOJI_SEARCH_ENABLE,
  CHAT_TIMESTAMP_FORMAT,
  CHAT_TIMESTAMP_FORMAT_DEFAULT,
  AD_SKIP_ENABLE,
  GRID_BYPASS_ENABLE,
  RECORD_ENABLE,
  CAPTURE_ENABLE,
  CAPTURE_MODE,
  CAPTURE_MODE_DEFAULT,
  QUALITY_FIX_ENABLE,
  PREFERRED_QUALITY,
  PREFERRED_QUALITY_DEFAULT,
  FOLLOWING_AUTO_EXPAND,
  FOLLOWING_HIDE_OFFLINE,
  OFFLINE_LIVE_BUTTON_ENABLE,
  LAYOUT_WORD_FILTER_ENABLE,
  LAYOUT_WORD_FILTER_DEFAULTS,
  LAYOUT_WORD_FILTER_CUSTOM,
  LAYOUT_HIDDEN_MENUS,
  LAYOUT_HIDDEN_HEADER_TABS,
  LAYOUT_HIDE_STUDIO,
  LAYOUT_HIDE_CHEESE,
  LAYOUT_HIDE_CHEATKEY,
  LAYOUT_HIDE_HOME_RECOMMEND,
  NOTICE_ICON_ENABLE,
  CHAT_COLLECTOR_ENABLE,
  CHAT_COLLECTOR_ICON_ENABLE,
  CHAT_COLLECTOR_ROLES,
  CHAT_COLLECTOR_TARGET_USERS,
  CHAT_COLLECTOR_PANEL_HEIGHT,
  CHAT_COLLECTOR_ACTIVE,
  CHAT_COLLECTOR_DEFAULT_ROLES,
  CHAT_COLLECTOR_DEFAULT_HEIGHT,
  BLIND_RESTORE_ENABLE,
  BLIND_RESTORE_MODE,
  BLIND_RESTORE_MODE_DEFAULT,
  MULTIVIEW_ENABLE,
  MULTIVIEW_GRID_SIZE,
  MULTIVIEW_GRID_SIZE_DEFAULT,
  MULTIVIEW_SUB_QUALITY,
  MULTIVIEW_SUB_QUALITY_DEFAULT,
} from './constants/storage';
import { LAYOUT_DEFAULT_KEYWORDS } from './constants/layout';
import {
  CONTENT_READY_MESSAGE,
  LAST_BUILD_ID_STORAGE_KEY,
  MAX_RELOAD_ATTEMPTS,
  RELOAD_ATTEMPT_STORAGE_KEY,
  UPDATE_ALARM_NAME,
  UPDATE_CHECK_MESSAGE,
  UPDATE_CHECK_PERIOD_MINUTES,
  UPDATE_PENDING_STORAGE_KEY,
  UPDATE_STATUS_MESSAGE,
  type ReloadAttempt,
  type UpdateStatus,
} from './constants/update';
import { BUILD_INFO, isBuildInfo, shouldReloadForBuild, type BuildInfo } from './utils/buildInfo';
import { disableSidePanelActionClick } from './utils/sidePanel';

// side_panel 선언만으로는 툴바 아이콘이 사이드 패널을 연다.
// 설정 팝업(default_popup)이 열리도록 서비스 워커가 시작될 때 동작을 끈다.
disableSidePanelActionClick();

const defaultValues: Record<string, unknown> = {
  [PREVIEW_ENABLE]: true,
  [GUARD_ENALBE]: true,
  [CHAT_STORAGE_ENABLE]: true,
  [FAVORITE_ENABLE]: true,
  [LAYOUT_CUSTOM_ENABLE]: true,
  [BUFFER_DISPLAY_ENABLE]: true,
  [AUDIO_COMPRESSOR]: true,
  [AUDIO_COMPRESSOR_AUTO]: true,
  [WHEEL_VOLUME_ENABLE]: true,
  [FAST_BUTTON]: true,
  [CHAT_EMOJI_SEARCH_ENABLE]: true,
  [CHAT_TIMESTAMP_FORMAT]: CHAT_TIMESTAMP_FORMAT_DEFAULT,
  [AD_SKIP_ENABLE]: true,
  [GRID_BYPASS_ENABLE]: true,
  [RECORD_ENABLE]: true,
  [CAPTURE_ENABLE]: true,
  [CAPTURE_MODE]: CAPTURE_MODE_DEFAULT,
  [QUALITY_FIX_ENABLE]: false,
  [PREFERRED_QUALITY]: PREFERRED_QUALITY_DEFAULT,
  [FOLLOWING_AUTO_EXPAND]: true,
  [FOLLOWING_HIDE_OFFLINE]: true,
  [OFFLINE_LIVE_BUTTON_ENABLE]: true,
  [LAYOUT_WORD_FILTER_ENABLE]: false,
  [LAYOUT_WORD_FILTER_DEFAULTS]: [...LAYOUT_DEFAULT_KEYWORDS],
  [LAYOUT_WORD_FILTER_CUSTOM]: [],
  [LAYOUT_HIDDEN_MENUS]: [],
  [LAYOUT_HIDDEN_HEADER_TABS]: [],
  [LAYOUT_HIDE_STUDIO]: false,
  [LAYOUT_HIDE_CHEESE]: false,
  [LAYOUT_HIDE_CHEATKEY]: false,
  [LAYOUT_HIDE_HOME_RECOMMEND]: false,
  [NOTICE_ICON_ENABLE]: false,
  [CHAT_COLLECTOR_ENABLE]: true,
  [CHAT_COLLECTOR_ICON_ENABLE]: true,
  [CHAT_COLLECTOR_ROLES]: [...CHAT_COLLECTOR_DEFAULT_ROLES],
  [CHAT_COLLECTOR_TARGET_USERS]: [],
  [CHAT_COLLECTOR_PANEL_HEIGHT]: CHAT_COLLECTOR_DEFAULT_HEIGHT,
  [CHAT_COLLECTOR_ACTIVE]: true,
  [BLIND_RESTORE_ENABLE]: true,
  [BLIND_RESTORE_MODE]: BLIND_RESTORE_MODE_DEFAULT,
  [MULTIVIEW_ENABLE]: true,
  [MULTIVIEW_GRID_SIZE]: String(MULTIVIEW_GRID_SIZE_DEFAULT),
  [MULTIVIEW_SUB_QUALITY]: MULTIVIEW_SUB_QUALITY_DEFAULT,
};

const DEFAULT_ACTION_TITLE = 'Cheese Plus Setting';
const UPDATE_BADGE_COLOR = '#ff8a00';

let updateCheckInFlight: Promise<UpdateStatus> | null = null;
let reloadRequested = false;

const readStorage = (keys: string | string[]): Promise<Record<string, unknown>> =>
  chrome.storage.local.get(keys) as Promise<Record<string, unknown>>;

const writeStorage = (items: Record<string, unknown>): Promise<void> => chrome.storage.local.set(items);

const removeStorage = (keys: string | string[]): Promise<void> => chrome.storage.local.remove(keys);

const isUpdatePending = async (): Promise<boolean> => {
  const result = await readStorage(UPDATE_PENDING_STORAGE_KEY);
  return result[UPDATE_PENDING_STORAGE_KEY] === true;
};

const setActionState = async (pending: boolean): Promise<void> => {
  await Promise.all([
    chrome.action.setBadgeText({ text: pending ? '↑' : '' }),
    chrome.action.setBadgeBackgroundColor({ color: UPDATE_BADGE_COLOR }),
    chrome.action.setTitle({
      title: pending ? '치즈 플러스 업데이트 - 치지직 탭 새로고침 필요' : DEFAULT_ACTION_TITLE,
    }),
  ]);
};

const refreshActionBadge = async (): Promise<void> => {
  try {
    await setActionState(await isUpdatePending());
  } catch {
    // 액션 UI 갱신 실패는 업데이트 판정 자체를 막지 않는다.
  }
};

const markUpdatePending = async (): Promise<void> => {
  await writeStorage({ [UPDATE_PENDING_STORAGE_KEY]: true });
  await refreshActionBadge();
};

const clearUpdatePending = async (): Promise<void> => {
  await removeStorage(UPDATE_PENDING_STORAGE_KEY);
  await refreshActionBadge();
};

const fetchDiskBuildInfo = async (): Promise<BuildInfo | null> => {
  try {
    // 쿼리 문자열과 no-store 로 확장 패키지 리소스 캐시를 우회한다.
    const url = `${chrome.runtime.getURL('build-info.json')}?v=${Date.now()}`;
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return null;

    const data: unknown = await response.json();
    return isBuildInfo(data) ? data : null;
  } catch {
    return null;
  }
};

const readReloadAttempt = async (): Promise<ReloadAttempt | null> => {
  const result = await readStorage(RELOAD_ATTEMPT_STORAGE_KEY);
  const value = result[RELOAD_ATTEMPT_STORAGE_KEY];
  if (!value || typeof value !== 'object') return null;

  const record = value as Record<string, unknown>;
  if (typeof record.buildId !== 'string' || typeof record.count !== 'number') return null;
  return { buildId: record.buildId, count: record.count };
};

/**
 * 디스크의 build-info.json 이 현재 실행 중인 코드와 다르면 확장을 다시 로드한다.
 * 재로드가 반복 실패하는 경우(예: 파일이 잠김) 무한 루프를 막기 위해 두 번까지만 시도한다.
 */
const checkForUpdate = (): Promise<UpdateStatus> => {
  if (updateCheckInFlight) return updateCheckInFlight;

  const run = (async (): Promise<UpdateStatus> => {
    const pending = await isUpdatePending();
    const disk = await fetchDiskBuildInfo();

    if (!disk) {
      return { current: BUILD_INFO, disk: null, pending, reloading: false, error: 'build-info-unavailable' };
    }

    if (!shouldReloadForBuild(BUILD_INFO, disk)) {
      await removeStorage(RELOAD_ATTEMPT_STORAGE_KEY);
      return { current: BUILD_INFO, disk, pending, reloading: false };
    }

    const attempt = await readReloadAttempt();
    const attemptCount = attempt && attempt.buildId === disk.buildId ? attempt.count : 0;

    if (reloadRequested || attemptCount >= MAX_RELOAD_ATTEMPTS) {
      await markUpdatePending();
      return { current: BUILD_INFO, disk, pending: true, reloading: false, error: 'reload-limit' };
    }

    await writeStorage({
      [RELOAD_ATTEMPT_STORAGE_KEY]: { buildId: disk.buildId, count: attemptCount + 1 },
    });
    await markUpdatePending();

    reloadRequested = true;
    try {
      chrome.runtime.reload();
    } catch {
      reloadRequested = false;
      return { current: BUILD_INFO, disk, pending: true, reloading: false, error: 'reload-failed' };
    }

    return { current: BUILD_INFO, disk, pending: true, reloading: true };
  })();

  updateCheckInFlight = run;
  return run.finally(() => {
    if (updateCheckInFlight === run) updateCheckInFlight = null;
  });
};

const getUpdateStatus = async (): Promise<UpdateStatus> => ({
  current: BUILD_INFO,
  disk: null,
  pending: await isUpdatePending(),
  reloading: reloadRequested,
});

/**
 * 설치/업데이트/브라우저 시작 시 마지막으로 실행한 buildId 와 비교한다.
 * - 새 설치: 현재 buildId 만 기록
 * - 업데이트: 이전 buildId 와 다르면 새로고침 배지 표시
 * - 일반 서비스 워커 재시작: 변화가 없으면 아무것도 하지 않음
 */
const syncBuildState = async (reason?: string): Promise<void> => {
  const result = await readStorage(LAST_BUILD_ID_STORAGE_KEY);
  const lastBuildId = result[LAST_BUILD_ID_STORAGE_KEY];

  if (typeof lastBuildId === 'string') {
    if (lastBuildId === BUILD_INFO.buildId) return;

    await markUpdatePending();
    await writeStorage({ [LAST_BUILD_ID_STORAGE_KEY]: BUILD_INFO.buildId });
    return;
  }

  if (reason === 'update') {
    await markUpdatePending();
    await writeStorage({ [LAST_BUILD_ID_STORAGE_KEY]: BUILD_INFO.buildId });
    return;
  }

  if (reason === 'install') {
    await writeStorage({ [LAST_BUILD_ID_STORAGE_KEY]: BUILD_INFO.buildId });
  }
};

const ensureUpdateAlarm = (): void => {
  chrome.alarms.create(UPDATE_ALARM_NAME, { periodInMinutes: UPDATE_CHECK_PERIOD_MINUTES });
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'czp-open-tab' && typeof message.url === 'string') {
    chrome.tabs.create({ url: message.url, active: message.active !== false });
    return;
  }

  if (message?.type === UPDATE_CHECK_MESSAGE) {
    checkForUpdate()
      .then(sendResponse)
      .catch(error => {
        sendResponse({
          current: BUILD_INFO,
          disk: null,
          pending: false,
          reloading: false,
          error: String(error),
        } satisfies UpdateStatus);
      });
    return true;
  }

  if (message?.type === UPDATE_STATUS_MESSAGE) {
    getUpdateStatus()
      .then(sendResponse)
      .catch(error => {
        sendResponse({
          current: BUILD_INFO,
          disk: null,
          pending: false,
          reloading: false,
          error: String(error),
        } satisfies UpdateStatus);
      });
    return true;
  }

  if (message?.type === CONTENT_READY_MESSAGE) {
    if (typeof sender.tab?.url === 'string' && sender.tab.url.includes('chzzk.naver.com')) {
      void clearUpdatePending().catch(() => undefined);
    }
    return;
  }
});

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === UPDATE_ALARM_NAME) void checkForUpdate().catch(() => undefined);
});

chrome.runtime.onStartup.addListener(() => {
  ensureUpdateAlarm();
  void syncBuildState('startup')
    .then(refreshActionBadge)
    .catch(() => undefined);
  void checkForUpdate().catch(() => undefined);
});

chrome.runtime.onInstalled.addListener(details => {
  ensureUpdateAlarm();
  void syncBuildState(details.reason)
    .then(refreshActionBadge)
    .catch(() => undefined);

  chrome.storage.local.get(Object.keys(defaultValues), result => {
    const valuesToSet = Object.entries(defaultValues).reduce(
      (acc, [key, value]) => {
        if (result[key] === undefined) {
          acc[key] = value;
        }
        return acc;
      },
      {} as Record<string, unknown>,
    );

    if (Object.keys(valuesToSet).length > 0) {
      chrome.storage.local.set(valuesToSet);
    }
  });
});

// 서비스 워커가 다시 뜰 때(자동 재로드 포함) 이전 실행 buildId 와 비교해 배지를 복원한다.
void syncBuildState()
  .then(refreshActionBadge)
  .catch(() => undefined);
