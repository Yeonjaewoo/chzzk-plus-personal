import {
  LAYOUT_DEFAULT_KEYWORDS,
  LAYOUT_HEADER_TAB_OPTIONS,
  LAYOUT_MAX_CUSTOM_KEYWORDS,
  LAYOUT_MAX_HIDDEN_MENUS,
  LAYOUT_MENU_OPTIONS,
  type LayoutDefaultKeyword,
  type LayoutHeaderTabKey,
  type LayoutMenuKey,
} from '../constants/layout';
import {
  LAYOUT_HIDDEN_HEADER_TABS,
  LAYOUT_HIDDEN_MENUS,
  LAYOUT_HIDE_CHEATKEY,
  LAYOUT_HIDE_CHEESE,
  LAYOUT_HIDE_HOME_RECOMMEND,
  LAYOUT_HIDE_STUDIO,
  LAYOUT_WORD_FILTER_CUSTOM,
  LAYOUT_WORD_FILTER_DEFAULTS,
  LAYOUT_WORD_FILTER_ENABLE,
  NOTICE_ICON_ENABLE,
} from '../constants/storage';

/** 제목 비교용 정규화. 치지직은 같은 섹션을 `방송일정`/`방송 일정`처럼 다르게 표기할 수 있다. */
export const normalizeLayoutText = (value: unknown): string => {
  return typeof value === 'string' ? value.replace(/\s+/g, '').toLowerCase() : '';
};

const uniqueStrings = (values: unknown[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    if (typeof value !== 'string') continue;
    const trimmed = value.replace(/\s+/g, ' ').trim();
    const key = normalizeLayoutText(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }

  return result;
};

export const normalizeLayoutKeywords = (value: unknown): string[] => {
  return Array.isArray(value) ? uniqueStrings(value) : [];
};

/** 저장된 기본 키워드 중 현재 앱이 아는 값만 남기고, 표기 차이는 상수 표기로 맞춘다. */
export const normalizeDefaultKeywords = (value: unknown): LayoutDefaultKeyword[] => {
  const selected = new Set(normalizeLayoutKeywords(value).map(normalizeLayoutText));
  return LAYOUT_DEFAULT_KEYWORDS.filter(keyword => selected.has(normalizeLayoutText(keyword)));
};

export const normalizeCustomKeywords = (value: unknown, defaults: readonly string[] = []): string[] => {
  const defaultKeys = new Set(defaults.map(normalizeLayoutText));
  return normalizeLayoutKeywords(value)
    .filter(keyword => !defaultKeys.has(normalizeLayoutText(keyword)))
    .slice(0, LAYOUT_MAX_CUSTOM_KEYWORDS);
};

export const getActiveLayoutKeywords = (defaults: unknown, custom: unknown): string[] => {
  const normalizedDefaults = normalizeDefaultKeywords(defaults);
  const normalizedCustom = normalizeCustomKeywords(custom, normalizedDefaults);
  return uniqueStrings([...normalizedDefaults, ...normalizedCustom]);
};

export const matchesLayoutKeyword = (title: unknown, keyword: unknown): boolean => {
  const normalizedTitle = normalizeLayoutText(title);
  const normalizedKeyword = normalizeLayoutText(keyword);
  return Boolean(normalizedTitle && normalizedKeyword && normalizedTitle.includes(normalizedKeyword));
};

export const normalizeLayoutMenuKeys = (value: unknown): LayoutMenuKey[] => {
  const selected = new Set(Array.isArray(value) ? value : []);
  return LAYOUT_MENU_OPTIONS.map(option => option.key)
    .filter(key => selected.has(key))
    .slice(0, LAYOUT_MAX_HIDDEN_MENUS);
};

export const normalizeLayoutHeaderTabKeys = (value: unknown): LayoutHeaderTabKey[] => {
  const selected = new Set(Array.isArray(value) ? value : []);
  return LAYOUT_HEADER_TAB_OPTIONS.map(option => option.key).filter(key => selected.has(key));
};

export interface LayoutCleanupSettings {
  wordFilterEnabled: boolean;
  wordFilterDefaults: string[];
  wordFilterCustom: string[];
  hiddenMenus: LayoutMenuKey[];
  hiddenHeaderTabs: LayoutHeaderTabKey[];
  hideStudio: boolean;
  hideCheese: boolean;
  hideCheatkey: boolean;
  hideHomeRecommend: boolean;
  noticeIconEnabled: boolean;
}

export const DEFAULT_LAYOUT_CLEANUP_SETTINGS: LayoutCleanupSettings = {
  wordFilterEnabled: false,
  wordFilterDefaults: [...LAYOUT_DEFAULT_KEYWORDS],
  wordFilterCustom: [],
  hiddenMenus: [],
  hiddenHeaderTabs: [],
  hideStudio: false,
  hideCheese: false,
  hideCheatkey: false,
  hideHomeRecommend: false,
  noticeIconEnabled: false,
};

export const LAYOUT_CLEANUP_STORAGE_KEYS = [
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
] as const;

const readBoolean = (value: unknown): boolean => value === true;

const readDefaults = (value: unknown): string[] => {
  // 저장값이 없을 때만 기본 키워드를 채운다. 사용자가 전부 해제한 빈 배열은 그대로 존중한다.
  return Array.isArray(value) ? normalizeDefaultKeywords(value) : [...LAYOUT_DEFAULT_KEYWORDS];
};

export const normalizeLayoutCleanupSettings = (value: Record<string, unknown>): LayoutCleanupSettings => {
  const defaults = readDefaults(value[LAYOUT_WORD_FILTER_DEFAULTS]);

  return {
    wordFilterEnabled: readBoolean(value[LAYOUT_WORD_FILTER_ENABLE]),
    wordFilterDefaults: defaults,
    wordFilterCustom: normalizeCustomKeywords(value[LAYOUT_WORD_FILTER_CUSTOM], defaults),
    hiddenMenus: normalizeLayoutMenuKeys(value[LAYOUT_HIDDEN_MENUS]),
    hiddenHeaderTabs: normalizeLayoutHeaderTabKeys(value[LAYOUT_HIDDEN_HEADER_TABS]),
    hideStudio: readBoolean(value[LAYOUT_HIDE_STUDIO]),
    hideCheese: readBoolean(value[LAYOUT_HIDE_CHEESE]),
    hideCheatkey: readBoolean(value[LAYOUT_HIDE_CHEATKEY]),
    hideHomeRecommend: readBoolean(value[LAYOUT_HIDE_HOME_RECOMMEND]),
    noticeIconEnabled: readBoolean(value[NOTICE_ICON_ENABLE]),
  };
};
