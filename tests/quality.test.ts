import { afterEach, describe, expect, it } from 'vitest';
import {
  PREFERRED_QUALITY_DEFAULT,
  QUALITY_FIX_ENABLE,
  PREFERRED_QUALITY,
  normalizePreferredQuality,
} from '../src/constants/storage';
import {
  QUALITY_TRACK_STORAGE_KEY,
  applyQualityPreference,
  clearQualityPreference,
  qualityTrackPayload,
  readPreferredQuality,
} from '../src/utils/quality';

const MANAGED_KEY = 'czp-quality-fix-managed';
const BACKUP_KEY = 'czp-quality-fix-backup';

const siteTrack = (label: string) => JSON.stringify({ label, width: 1920, height: 1080 });

afterEach(() => {
  window.localStorage.clear();
});

describe('선호 화질 정규화', () => {
  it('지원하는 화질만 허용하고 나머지는 기본값으로 되돌린다', () => {
    expect(normalizePreferredQuality('1080p')).toBe('1080p');
    expect(normalizePreferredQuality('720p')).toBe('720p');
    expect(normalizePreferredQuality('480P')).toBe('480p');
    expect(normalizePreferredQuality('1080p(원본)')).toBe('1080p');
    expect(normalizePreferredQuality('unknown')).toBe(PREFERRED_QUALITY_DEFAULT);
    expect(normalizePreferredQuality(undefined)).toBe(PREFERRED_QUALITY_DEFAULT);
  });

  it('화질별 저장 페이로드에 실제 해상도를 넣는다', () => {
    expect(qualityTrackPayload('720p')).toEqual({ label: '720p', width: 1280, height: 720 });
    expect(qualityTrackPayload('480p')).toEqual({ label: '480p', width: 854, height: 480 });
  });
});

describe('시작 화질 저장', () => {
  it('플레이어가 읽는 키에 지정 화질을 심는다', () => {
    expect(applyQualityPreference('720p')).toBe('720p');
    expect(readPreferredQuality()).toBe('720p');
    expect(JSON.parse(window.localStorage.getItem(QUALITY_TRACK_STORAGE_KEY) ?? '{}')).toEqual({
      label: '720p',
      width: 1280,
      height: 720,
    });
    expect(window.localStorage.getItem(MANAGED_KEY)).toBe(window.localStorage.getItem(QUALITY_TRACK_STORAGE_KEY));
  });

  it('기능을 끄면 우리가 건드리기 전의 사이트 저장값으로 되돌린다', () => {
    window.localStorage.setItem(QUALITY_TRACK_STORAGE_KEY, siteTrack('1080p'));

    applyQualityPreference('720p');
    expect(readPreferredQuality()).toBe('720p');

    clearQualityPreference();
    expect(readPreferredQuality()).toBe('1080p');
    expect(window.localStorage.getItem(MANAGED_KEY)).toBeNull();
    expect(window.localStorage.getItem(BACKUP_KEY)).toBeNull();
  });

  it('사용자가 직접 바꾼 화질은 끌 때 덮어쓰지 않는다', () => {
    window.localStorage.setItem(QUALITY_TRACK_STORAGE_KEY, siteTrack('1080p'));
    applyQualityPreference('720p');

    // 사용자가 재생 중 480p 를 직접 선택한 상황
    window.localStorage.setItem(QUALITY_TRACK_STORAGE_KEY, siteTrack('480p'));

    clearQualityPreference();
    expect(readPreferredQuality()).toBe('480p');
  });

  it('같은 화질을 다시 적용해도 최초 백업을 유지한다', () => {
    window.localStorage.setItem(QUALITY_TRACK_STORAGE_KEY, siteTrack('1080p'));
    applyQualityPreference('720p');
    applyQualityPreference('720p');

    clearQualityPreference();
    expect(readPreferredQuality()).toBe('1080p');
  });

  it('사이트에 저장값이 없었으면 끌 때 키를 제거한다', () => {
    applyQualityPreference('480p');
    clearQualityPreference();

    expect(window.localStorage.getItem(QUALITY_TRACK_STORAGE_KEY)).toBeNull();
  });
});

describe('화질 고정 설정 키', () => {
  it('설정 키가 다른 기능과 겹치지 않는다', () => {
    expect(QUALITY_FIX_ENABLE).toBe('czp-quality-fix');
    expect(PREFERRED_QUALITY).toBe('czp-preferred-quality');
  });
});
