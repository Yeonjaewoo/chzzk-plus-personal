import { normalizePreferredQuality, PreferredQuality } from '../constants/storage';

/**
 * 치지직 플레이어가 시작 화질을 복원할 때 읽는 저장 키.
 * 값은 { label, width, height } 형태이며, label 이 실제 화질 선택 기준이다.
 */
export const QUALITY_TRACK_STORAGE_KEY = 'live-player-video-track';

/** 우리가 마지막으로 심은 값. 사용자가 직접 바꾼 값과 구분하기 위해 둔다. */
const QUALITY_MANAGED_KEY = 'czp-quality-fix-managed';
/** 기능을 끌 때 되돌릴, 우리가 건드리기 전의 사이트 저장값. */
const QUALITY_BACKUP_KEY = 'czp-quality-fix-backup';

const QUALITY_DIMENSIONS: Record<PreferredQuality, { width: number; height: number }> = {
  '1080p': { width: 1920, height: 1080 },
  '720p': { width: 1280, height: 720 },
  '480p': { width: 854, height: 480 },
  '360p': { width: 640, height: 360 },
};

export const qualityTrackPayload = (quality: PreferredQuality) => ({
  label: quality,
  ...QUALITY_DIMENSIONS[quality],
});

const readRaw = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeRaw = (key: string, value: string | null): void => {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* 저장소 접근이 막힌 컨텍스트에서는 조용히 포기한다. */
  }
};

/**
 * 지정 화질을 치지직 플레이어의 시작 화질 저장값으로 심는다.
 *
 * 플레이어가 이미 만들어진 뒤에는 현재 재생 화질이 바뀌지 않으므로
 * 페이지 진입(document_start)과 SPA 이동 시점에 호출해야 한다.
 *
 * 사용자가 그 사이 직접 화질을 바꿨다면 그 값을 백업해 두었다가,
 * 기능을 끌 때 원래 값으로 되돌린다.
 */
export const applyQualityPreference = (quality: unknown): PreferredQuality | null => {
  const normalized = normalizePreferredQuality(quality);
  try {
    const managed = readRaw(QUALITY_MANAGED_KEY);
    const current = readRaw(QUALITY_TRACK_STORAGE_KEY);

    // 마지막으로 우리가 심은 값과 달라졌다면 사용자의 수동 선택이다.
    if (current !== managed) writeRaw(QUALITY_BACKUP_KEY, current);

    const payload = JSON.stringify(qualityTrackPayload(normalized));
    writeRaw(QUALITY_TRACK_STORAGE_KEY, payload);
    writeRaw(QUALITY_MANAGED_KEY, payload);
    return normalized;
  } catch {
    return null;
  }
};

/**
 * 화질 고정을 끌 때 호출한다.
 * 현재 저장값이 우리가 심은 값일 때만 백업(사용자의 마지막 수동 선택)으로 되돌린다.
 * 사용자가 그 뒤에 직접 바꾼 값은 건드리지 않는다.
 */
export const clearQualityPreference = (): void => {
  try {
    const managed = readRaw(QUALITY_MANAGED_KEY);
    const current = readRaw(QUALITY_TRACK_STORAGE_KEY);

    if (managed !== null && current === managed) {
      writeRaw(QUALITY_TRACK_STORAGE_KEY, readRaw(QUALITY_BACKUP_KEY));
    }
  } finally {
    writeRaw(QUALITY_MANAGED_KEY, null);
    writeRaw(QUALITY_BACKUP_KEY, null);
  }
};

/** 현재 저장된 시작 화질을 읽는다. 값이 없거나 해석할 수 없으면 null. */
export const readPreferredQuality = (): PreferredQuality | null => {
  try {
    const raw = readRaw(QUALITY_TRACK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { label?: unknown } | null;
    if (!parsed || typeof parsed.label !== 'string') return null;
    const match = parsed.label
      .trim()
      .toLowerCase()
      .match(/^(1080|720|480|360)p/);
    return match ? (`${match[1]}p` as PreferredQuality) : null;
  } catch {
    return null;
  }
};
