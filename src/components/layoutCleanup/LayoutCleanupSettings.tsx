import { useEffect, useState } from 'react';

import './LayoutCleanupSettings.css';

import {
  LAYOUT_DEFAULT_KEYWORDS,
  LAYOUT_HEADER_TAB_OPTIONS,
  LAYOUT_MAX_CUSTOM_KEYWORDS,
  LAYOUT_MAX_HIDDEN_MENUS,
  LAYOUT_MENU_OPTIONS,
  type LayoutDefaultKeyword,
  type LayoutHeaderTabKey,
  type LayoutMenuKey,
} from '../../constants/layout';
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
} from '../../constants/storage';
import {
  LAYOUT_CLEANUP_STORAGE_KEYS,
  normalizeLayoutCleanupSettings,
  normalizeLayoutMenuKeys,
  normalizeLayoutText,
} from '../../utils/layoutCleanup';
import TextInput from '../input/TextInput/TextInput';
import TextButton from '../button/TextButton/TextButton';
import CloseButton from '../button/CloseButton/CloseButton';

interface ToggleRowProps {
  id: string;
  title: string;
  description?: string;
  checked: boolean;
  onChange: () => void;
}

const ToggleRow = ({ id, title, description, checked, onChange }: ToggleRowProps) => (
  <div className="form-group">
    <div className="menu">
      <p className="menu-title">{title}</p>
      {description ? <p className="menu-desc">{description}</p> : null}
    </div>
    <input checked={checked} onChange={onChange} className="form-switch-input" type="checkbox" id={id} />
    <label className="form-switch-label" htmlFor={id}>
      Switch
    </label>
  </div>
);

interface OptionCheckboxProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}

const OptionCheckbox = ({ label, checked, disabled = false, onChange }: OptionCheckboxProps) => (
  <label className={`czp-cleanup-option ${checked ? 'is-checked' : ''} ${disabled ? 'is-disabled' : ''}`}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} />
    <span>{label}</span>
  </label>
);

export interface LayoutCleanupSettingsProps {
  embedded?: boolean;
}

const LayoutCleanupSettings = ({ embedded = false }: LayoutCleanupSettingsProps) => {
  const [wordFilterEnabled, setWordFilterEnabled] = useState(false);
  const [defaultKeywords, setDefaultKeywords] = useState<LayoutDefaultKeyword[]>([...LAYOUT_DEFAULT_KEYWORDS]);
  const [customKeywords, setCustomKeywords] = useState<string[]>([]);
  const [hiddenMenus, setHiddenMenus] = useState<LayoutMenuKey[]>([]);
  const [hiddenHeaderTabs, setHiddenHeaderTabs] = useState<LayoutHeaderTabKey[]>([]);
  const [hideStudio, setHideStudio] = useState(false);
  const [hideCheese, setHideCheese] = useState(false);
  const [hideCheatkey, setHideCheatkey] = useState(false);
  const [hideHomeRecommend, setHideHomeRecommend] = useState(false);
  const [noticeIconEnabled, setNoticeIconEnabled] = useState(false);
  const [newKeyword, setNewKeyword] = useState('');

  useEffect(() => {
    chrome.storage.local.get([...LAYOUT_CLEANUP_STORAGE_KEYS], result => {
      const next = normalizeLayoutCleanupSettings(result);
      setWordFilterEnabled(next.wordFilterEnabled);
      setDefaultKeywords(next.wordFilterDefaults as LayoutDefaultKeyword[]);
      setCustomKeywords(next.wordFilterCustom);
      setHiddenMenus(next.hiddenMenus);
      setHiddenHeaderTabs(next.hiddenHeaderTabs);
      setHideStudio(next.hideStudio);
      setHideCheese(next.hideCheese);
      setHideCheatkey(next.hideCheatkey);
      setHideHomeRecommend(next.hideHomeRecommend);
      setNoticeIconEnabled(next.noticeIconEnabled);
    });
  }, []);

  const updateStorage = (items: Record<string, unknown>) => {
    chrome.storage.local.set(items);
  };

  const toggleWordFilter = () => {
    const next = !wordFilterEnabled;
    setWordFilterEnabled(next);
    updateStorage({ [LAYOUT_WORD_FILTER_ENABLE]: next });
  };

  const toggleDefaultKeyword = (keyword: LayoutDefaultKeyword) => {
    const next = defaultKeywords.includes(keyword)
      ? defaultKeywords.filter(item => item !== keyword)
      : [...defaultKeywords, keyword];
    const ordered = LAYOUT_DEFAULT_KEYWORDS.filter(item => next.includes(item));
    setDefaultKeywords(ordered);

    const nextCustom = customKeywords.filter(item => normalizeLayoutText(item) !== normalizeLayoutText(keyword));
    if (nextCustom.length !== customKeywords.length) {
      setCustomKeywords(nextCustom);
      updateStorage({ [LAYOUT_WORD_FILTER_CUSTOM]: nextCustom });
    }

    updateStorage({ [LAYOUT_WORD_FILTER_DEFAULTS]: ordered });
  };

  const addCustomKeyword = () => {
    const trimmed = newKeyword.replace(/\s+/g, ' ').trim();
    if (!trimmed) return;

    const normalized = normalizeLayoutText(trimmed);
    const exists = [...defaultKeywords, ...customKeywords].some(keyword => normalizeLayoutText(keyword) === normalized);
    if (exists) {
      setNewKeyword('');
      return;
    }
    if (customKeywords.length >= LAYOUT_MAX_CUSTOM_KEYWORDS) return;

    const next = [...customKeywords, trimmed];
    setCustomKeywords(next);
    setNewKeyword('');
    updateStorage({ [LAYOUT_WORD_FILTER_CUSTOM]: next });
  };

  const removeCustomKeyword = (keyword: string) => {
    const next = customKeywords.filter(item => item !== keyword);
    setCustomKeywords(next);
    updateStorage({ [LAYOUT_WORD_FILTER_CUSTOM]: next });
  };

  const toggleHiddenMenu = (key: LayoutMenuKey) => {
    const selected = hiddenMenus.includes(key);
    if (!selected && hiddenMenus.length >= LAYOUT_MAX_HIDDEN_MENUS) return;

    const next = normalizeLayoutMenuKeys(selected ? hiddenMenus.filter(item => item !== key) : [...hiddenMenus, key]);
    setHiddenMenus(next);
    updateStorage({ [LAYOUT_HIDDEN_MENUS]: next });
  };

  const toggleHiddenHeaderTab = (key: LayoutHeaderTabKey) => {
    const next = hiddenHeaderTabs.includes(key)
      ? hiddenHeaderTabs.filter(item => item !== key)
      : [...hiddenHeaderTabs, key];
    const ordered = LAYOUT_HEADER_TAB_OPTIONS.map(option => option.key).filter(item => next.includes(item));
    setHiddenHeaderTabs(ordered);
    updateStorage({ [LAYOUT_HIDDEN_HEADER_TABS]: ordered });
  };

  const allHeaderTabsSelected = hiddenHeaderTabs.length === LAYOUT_HEADER_TAB_OPTIONS.length;

  const toggleAllHeaderTabs = () => {
    const next = allHeaderTabsSelected ? [] : LAYOUT_HEADER_TAB_OPTIONS.map(option => option.key);
    setHiddenHeaderTabs(next);
    updateStorage({ [LAYOUT_HIDDEN_HEADER_TABS]: next });
  };

  const toggleBoolean = (key: string, current: boolean, setter: (next: boolean) => void) => {
    const next = !current;
    setter(next);
    updateStorage({ [key]: next });
  };

  const menuAtLimit = hiddenMenus.length >= LAYOUT_MAX_HIDDEN_MENUS;

  const content = (
    <div className="menus">
        <ToggleRow
          id={LAYOUT_WORD_FILTER_ENABLE}
          title="사이드바 단어 필터"
          description="섹션 제목에 포함된 키워드로 사이드바 섹션을 숨깁니다"
          checked={wordFilterEnabled}
          onChange={toggleWordFilter}
        />

        <div className="czp-cleanup-panel depth-2 depth-last">
          <div className="czp-cleanup-panel-head">
            <p className="menu-title">기본 키워드</p>
            <span className="czp-cleanup-hint">공백은 무시하고 비교합니다</span>
          </div>
          <div className="czp-cleanup-options">
            {LAYOUT_DEFAULT_KEYWORDS.map(keyword => (
              <OptionCheckbox
                key={keyword}
                label={keyword}
                checked={defaultKeywords.includes(keyword)}
                onChange={() => toggleDefaultKeyword(keyword)}
              />
            ))}
          </div>

          <div className="czp-cleanup-panel-head">
            <p className="menu-title">직접 추가</p>
            <span className="czp-cleanup-hint">
              {customKeywords.length}/{LAYOUT_MAX_CUSTOM_KEYWORDS}
            </span>
          </div>
          <TextInput
            value={newKeyword}
            onChange={event => setNewKeyword(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addCustomKeyword();
              }
            }}
            placeholder="숨길 키워드 입력"
          >
            <TextButton text="추가" onClick={addCustomKeyword} isActive={newKeyword.trim() !== ''} />
          </TextInput>

          {customKeywords.length > 0 ? (
            <div className="czp-cleanup-chips">
              {customKeywords.map(keyword => (
                <span className="czp-cleanup-chip" key={keyword}>
                  {keyword}
                  <CloseButton onClick={() => removeCustomKeyword(keyword)} aria-label={`${keyword} 삭제`} />
                </span>
              ))}
            </div>
          ) : (
            <p className="czp-cleanup-empty">추가한 키워드가 없습니다.</p>
          )}
        </div>

        <div className="form-group czp-cleanup-block">
          <div className="czp-cleanup-block-head">
            <div className="menu">
              <p className="menu-title">기본 메뉴 숨김</p>
              <p className="menu-desc">사이드바 상단 메뉴에서 선택한 항목을 숨깁니다</p>
            </div>
            <span className="czp-cleanup-count">
              {hiddenMenus.length}/{LAYOUT_MAX_HIDDEN_MENUS}
            </span>
          </div>
          <div className="czp-cleanup-options">
            {LAYOUT_MENU_OPTIONS.map(option => {
              const checked = hiddenMenus.includes(option.key);
              return (
                <OptionCheckbox
                  key={option.key}
                  label={option.label}
                  checked={checked}
                  disabled={!checked && menuAtLimit}
                  onChange={() => toggleHiddenMenu(option.key)}
                />
              );
            })}
          </div>
        </div>

        <div className="form-group czp-cleanup-block">
          <div className="czp-cleanup-block-head">
            <div className="menu">
              <p className="menu-title">헤더 탭 숨김</p>
              <p className="menu-desc">상단 주제 탭에서 선택한 항목을 숨깁니다</p>
            </div>
            <TextButton
              text={allHeaderTabsSelected ? '전체 해제' : '전체 선택'}
              onClick={toggleAllHeaderTabs}
              isActive={allHeaderTabsSelected}
            />
          </div>
          <div className="czp-cleanup-options">
            {LAYOUT_HEADER_TAB_OPTIONS.map(option => (
              <OptionCheckbox
                key={option.key}
                label={option.label}
                checked={hiddenHeaderTabs.includes(option.key)}
                onChange={() => toggleHiddenHeaderTab(option.key)}
              />
            ))}
          </div>
        </div>

        <div className="form-group czp-cleanup-block">
          <div className="czp-cleanup-block-head">
            <div className="menu">
              <p className="menu-title">헤더 버튼 숨김</p>
              <p className="menu-desc">상단 헤더의 스튜디오·치즈·치트키 버튼을 숨깁니다</p>
            </div>
          </div>
          <div className="czp-cleanup-options">
            <OptionCheckbox
              label="스튜디오"
              checked={hideStudio}
              onChange={() => toggleBoolean(LAYOUT_HIDE_STUDIO, hideStudio, setHideStudio)}
            />
            <OptionCheckbox
              label="치즈"
              checked={hideCheese}
              onChange={() => toggleBoolean(LAYOUT_HIDE_CHEESE, hideCheese, setHideCheese)}
            />
            <OptionCheckbox
              label="치트키"
              checked={hideCheatkey}
              onChange={() => toggleBoolean(LAYOUT_HIDE_CHEATKEY, hideCheatkey, setHideCheatkey)}
            />
          </div>
        </div>

        <ToggleRow
          id={LAYOUT_HIDE_HOME_RECOMMEND}
          title="홈 추천 섹션 숨김"
          description="홈 화면의 '치지직 추천 콘텐츠' 묶음과 '이런 채널도 마음에 드실 거예요!' 섹션을 숨깁니다"
          checked={hideHomeRecommend}
          onChange={() => toggleBoolean(LAYOUT_HIDE_HOME_RECOMMEND, hideHomeRecommend, setHideHomeRecommend)}
        />

        <ToggleRow
          id={NOTICE_ICON_ENABLE}
          title="공지사항 아이콘"
          description="알림 버튼 오른쪽에 공지사항 아이콘을 추가하고 최근 공지를 표시합니다"
          checked={noticeIconEnabled}
          onChange={() => toggleBoolean(NOTICE_ICON_ENABLE, noticeIconEnabled, setNoticeIconEnabled)}
        />
      </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className="setting-group" id="section-cleanup">
      <h2 className="setting-label">화면 정리</h2>
      {content}
    </div>
  );
};

export default LayoutCleanupSettings;
