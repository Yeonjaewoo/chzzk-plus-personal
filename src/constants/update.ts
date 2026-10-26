import type { BuildInfo } from '../utils/buildInfo';

export const UPDATE_ALARM_NAME = 'czp-build-info-check';
export const UPDATE_CHECK_PERIOD_MINUTES = 1;
export const MAX_RELOAD_ATTEMPTS = 2;

export const UPDATE_CHECK_MESSAGE = 'czp-check-update';
export const UPDATE_STATUS_MESSAGE = 'czp-update-status';
export const CONTENT_READY_MESSAGE = 'czp-content-ready';

export const UPDATE_PENDING_STORAGE_KEY = 'czp-update-pending';
export const LAST_BUILD_ID_STORAGE_KEY = 'czp-last-build-id';
export const RELOAD_ATTEMPT_STORAGE_KEY = 'czp-update-reload-attempt';

export type ReloadAttempt = {
  buildId: string;
  count: number;
};

export type UpdateStatus = {
  current: BuildInfo;
  disk: BuildInfo | null;
  pending: boolean;
  reloading: boolean;
  error?: string;
};
