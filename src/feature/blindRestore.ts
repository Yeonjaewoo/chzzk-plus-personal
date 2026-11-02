import { BLIND_REMOVER, BLIND_RESTORE_ENABLE, BLIND_RESTORE_MODE, BlindRestoreMode } from '../constants/storage';
import { CHAT_CONTAINER, DATA_CHAT_ITEM } from '../constants/class';

const STYLE_ID = 'czp-blind-restore-style';
const MAX_CACHE_SIZE = 2000;

export const messageTextCache = new Map<string, string>();

let observer: MutationObserver | null = null;
let currentChatTarget: Element | null = null;
let restoreEnabled = false;
let restoreMode: BlindRestoreMode = 'hover';
let removerEnabled = false;

const ensureStyle = (): void => {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .czp-blinded-target {
      cursor: help !important;
      transition: background-color 0.2s ease;
    }
    .czp-blinded-target:hover {
      background-color: rgba(255, 170, 0, 0.08) !important;
    }
    .czp-blinded-restored {
      color: var(--Content-Neutral-Cool-Stronger, #ffaa00) !important;
      font-style: italic !important;
    }
    .czp-blinded-restored::before {
      content: '[원문] ';
      font-size: 0.85em;
      font-weight: bold;
      color: #ff9800;
      margin-right: 2px;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
};

export const isBlindedText = (text: string | null | undefined): boolean => {
  if (!text) return false;
  const t = text.trim();
  return (
    t.includes('클린봇') ||
    t.includes('블라인드') ||
    t.includes('삭제된 메시지') ||
    t.includes('부적절한 표현') ||
    t.includes('가려진 메시지')
  );
};

export const findTextElement = (item: HTMLElement): HTMLElement | null => {
  // 1. 명시적 메시지 텍스트 클래스
  const explicit = item.querySelector<HTMLElement>(
    '[class*="live_chatting_message_text__"], [class*="message_text"], [class*="chatting_message_text"], ._text_1s877_1',
  );
  if (explicit && !explicit.closest('button, [class*="nickname"], [class*="name"], [class*="badge"], [class*="_dtc6c_"]')) {
    return explicit;
  }

  // 2. 닉네임, 배지, 버튼 등을 제외한 텍스트 요소 탐색
  const candidates = item.querySelectorAll<HTMLElement>('[class*="text"], span');
  for (const el of Array.from(candidates)) {
    if (el.closest('button, [class*="nickname"], [class*="name"], [class*="badge"], [class*="_dtc6c_"]')) {
      continue;
    }
    // 자식 엘리먼트가 없는 말단(leaf) 텍스트 노드를 우선
    if (el.children.length === 0 && el.textContent && el.textContent.trim().length > 0) {
      return el;
    }
  }

  // 3. 자식이 있더라도 비닉네임 요소 중 텍스트가 있는 첫 요소
  for (const el of Array.from(candidates)) {
    if (el.closest('button, [class*="nickname"], [class*="name"], [class*="badge"], [class*="_dtc6c_"]')) {
      continue;
    }
    if (el.textContent && el.textContent.trim().length > 0) {
      return el;
    }
  }

  return null;
};

export const isBlindItem = (item: HTMLElement): boolean => {
  if (
    item.matches(
      '[class*="is_hidden"], [class*="is_blind"], [class*="hidden"], [class*="blind"], [class*="message_is_hidden"]',
    ) ||
    item.querySelector(
      '[class*="is_hidden"], [class*="is_blind"], [class*="hidden"], [class*="blind"], [class*="message_is_hidden"]',
    )
  ) {
    return true;
  }
  const textEl = findTextElement(item);
  return isBlindedText(textEl?.textContent);
};

export const extractOriginalText = (item: HTMLElement): string | null => {
  const fromAttr = item.getAttribute('data-czp-original-content');
  if (fromAttr && !isBlindedText(fromAttr)) return fromAttr;

  const cachedAttr = item.getAttribute('data-czp-cached-text');
  if (cachedAttr && !isBlindedText(cachedAttr)) return cachedAttr;

  const msgId = item.getAttribute('data-czp-msg-id');
  if (msgId && messageTextCache.has(msgId)) {
    const fromMap = messageTextCache.get(msgId);
    if (fromMap && !isBlindedText(fromMap)) return fromMap;
  }

  // 자식 요소에 찍혀 있는 속성 폴백
  const childAttr = item.querySelector('[data-czp-original-content]')?.getAttribute('data-czp-original-content');
  if (childAttr && !isBlindedText(childAttr)) return childAttr;

  const childCached = item.querySelector('[data-czp-cached-text]')?.getAttribute('data-czp-cached-text');
  if (childCached && !isBlindedText(childCached)) return childCached;

  return null;
};

export const cacheOriginalMessage = (item: HTMLElement): void => {
  const fromAttr = item.getAttribute('data-czp-original-content');
  const msgId = item.getAttribute('data-czp-msg-id');

  if (fromAttr && !isBlindedText(fromAttr)) {
    item.setAttribute('data-czp-cached-text', fromAttr);
    if (msgId) {
      if (messageTextCache.size >= MAX_CACHE_SIZE) {
        const oldestKey = messageTextCache.keys().next().value;
        if (oldestKey) messageTextCache.delete(oldestKey);
      }
      messageTextCache.set(msgId, fromAttr);
    }
    return;
  }

  const textEl = findTextElement(item);
  const text = textEl?.textContent?.trim();
  if (text && !isBlindedText(text)) {
    item.setAttribute('data-czp-cached-text', text);
    if (msgId) {
      if (messageTextCache.size >= MAX_CACHE_SIZE) {
        const oldestKey = messageTextCache.keys().next().value;
        if (oldestKey) messageTextCache.delete(oldestKey);
      }
      messageTextCache.set(msgId, text);
    }
  }
};

export const processBlindItem = (item: HTMLElement): void => {
  cacheOriginalMessage(item);

  const textEl = findTextElement(item);
  const isBlind = isBlindItem(item);

  if (!isBlind) return;
  if (removerEnabled) return;
  if (!restoreEnabled) return;
  if (item.hasAttribute('data-czp-blind-applied')) return;

  const originalText = extractOriginalText(item);
  if (!originalText || !textEl) return;

  item.setAttribute('data-czp-blind-applied', 'true');

  if (restoreMode === 'always') {
    textEl.textContent = originalText;
    textEl.classList.add('czp-blinded-restored');
  } else {
    const originalNotice = textEl.textContent || '블라인드 처리된 메시지입니다.';
    item.classList.add('czp-blinded-target');
    item.title = `[원문]: ${originalText} (클릭하여 고정)`;

    const handleEnter = () => {
      textEl.textContent = originalText;
      textEl.classList.add('czp-blinded-restored');
    };
    const handleLeave = () => {
      if (!item.hasAttribute('data-czp-blind-locked')) {
        textEl.textContent = originalNotice;
        textEl.classList.remove('czp-blinded-restored');
      }
    };
    const handleClick = () => {
      item.setAttribute('data-czp-blind-locked', 'true');
      textEl.textContent = originalText;
      textEl.classList.add('czp-blinded-restored');
      item.title = `[복구됨]: ${originalText}`;
    };

    item.addEventListener('mouseenter', handleEnter);
    item.addEventListener('mouseleave', handleLeave);
    item.addEventListener('click', handleClick);
  }
};

export const initBlindRestore = (): void => {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;

  chrome.storage.local.get([BLIND_RESTORE_ENABLE, BLIND_RESTORE_MODE, BLIND_REMOVER], res => {
    restoreEnabled = Boolean(res[BLIND_RESTORE_ENABLE]);
    restoreMode = res[BLIND_RESTORE_MODE] === 'always' ? 'always' : 'hover';
    removerEnabled = Boolean(res[BLIND_REMOVER]);

    if (restoreEnabled && !removerEnabled) {
      ensureStyle();
      startBlindObserver();
    } else {
      stopBlindObserver();
    }
  });

  chrome.storage.onChanged.addListener(changes => {
    let changed = false;
    if (BLIND_RESTORE_ENABLE in changes) {
      restoreEnabled = Boolean(changes[BLIND_RESTORE_ENABLE].newValue);
      changed = true;
    }
    if (BLIND_RESTORE_MODE in changes) {
      restoreMode = changes[BLIND_RESTORE_MODE].newValue === 'always' ? 'always' : 'hover';
      changed = true;
    }
    if (BLIND_REMOVER in changes) {
      removerEnabled = Boolean(changes[BLIND_REMOVER].newValue);
      changed = true;
    }

    if (changed) {
      if (restoreEnabled && !removerEnabled) {
        ensureStyle();
        startBlindObserver();
      } else {
        stopBlindObserver();
      }
    }
  });
};

const handleChatMutation = (mutations: MutationRecord[]): void => {
  for (const mutation of mutations) {
    if (mutation.type === 'childList') {
      mutation.addedNodes.forEach(node => {
        if (node instanceof HTMLElement) {
          if (
            node.hasAttribute(DATA_CHAT_ITEM) ||
            node.matches('[class*="_item_"], [class*="live_chatting_list_item__"], [role="listitem"]')
          ) {
            processBlindItem(node);
          } else {
            const items = node.querySelectorAll<HTMLElement>(
              `[${DATA_CHAT_ITEM}], [class*="_item_"], [class*="live_chatting_list_item__"], [role="listitem"]`,
            );
            items.forEach(processBlindItem);
          }
        }
      });

      // 기존 메시지 아이템 내부 텍스트가 바뀐 경우 (클린봇/매니저 블라인드로 사후 치환)
      const target = mutation.target instanceof HTMLElement ? mutation.target : mutation.target.parentElement;
      const item = target?.closest<HTMLElement>(
        `[${DATA_CHAT_ITEM}], [class*="_item_"], [class*="live_chatting_list_item__"], [role="listitem"]`,
      );
      if (item) {
        processBlindItem(item);
      }
    } else if (mutation.type === 'attributes' || mutation.type === 'characterData') {
      const target = mutation.target instanceof HTMLElement ? mutation.target : mutation.target.parentElement;
      const item = target?.closest<HTMLElement>(
        `[${DATA_CHAT_ITEM}], [class*="_item_"], [class*="live_chatting_list_item__"], [role="listitem"]`,
      );
      if (item) {
        processBlindItem(item);
      }
    }
  }
};

export const startBlindObserver = (): void => {
  ensureStyle();
  const container = document.querySelector(CHAT_CONTAINER);
  if (!container) return;
  if (currentChatTarget === container && observer) return;

  observer?.disconnect();
  currentChatTarget = container;

  // 기존에 이미 렌더링된 아이템 일괄 처리
  const existing = container.querySelectorAll<HTMLElement>(
    `[${DATA_CHAT_ITEM}], [class*="_item_"], [class*="live_chatting_list_item__"], [role="listitem"]`,
  );
  existing.forEach(processBlindItem);

  observer = new MutationObserver(handleChatMutation);
  observer.observe(container, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'data-czp-original-content', 'data-czp-cached-text'],
    characterData: true,
  });
};

export const stopBlindObserver = (): void => {
  observer?.disconnect();
  observer = null;
  currentChatTarget = null;
};
