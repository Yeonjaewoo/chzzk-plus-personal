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
  return text.includes('클린봇이 부적절한') || text.includes('블라인드 처리된') || text.includes('메시지가 블라인드');
};

const findTextElement = (item: HTMLElement): HTMLElement | null => {
  return (
    item.querySelector<HTMLElement>('[class*="live_chatting_message_text__"]') ??
    item.querySelector<HTMLElement>('[class*="_text_"]') ??
    item.querySelector<HTMLElement>('span')
  );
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
  const currentText = textEl?.textContent ?? '';
  const isBlind = isBlindedText(currentText) || item.matches('[class*="is_hidden"], [class*="is_blind"]');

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
    const originalNotice = currentText;
    item.classList.add('czp-blinded-target');
    item.title = '마우스를 올리면 원문이 표시됩니다.';

    item.addEventListener('mouseenter', () => {
      textEl.textContent = originalText;
      textEl.classList.add('czp-blinded-restored');
    });

    item.addEventListener('mouseleave', () => {
      textEl.textContent = originalNotice;
      textEl.classList.remove('czp-blinded-restored');
    });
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
        if (!(node instanceof HTMLElement)) return;
        if (node.hasAttribute(DATA_CHAT_ITEM) || node.matches('[class*="_item_"], [class*="live_chatting_list_item__"]')) {
          processBlindItem(node);
        } else {
          const items = node.querySelectorAll<HTMLElement>(
            `[${DATA_CHAT_ITEM}], [class*="_item_"], [class*="live_chatting_list_item__"]`,
          );
          items.forEach(processBlindItem);
        }
      });
    } else if (mutation.type === 'attributes' || mutation.type === 'characterData') {
      const target = mutation.target instanceof HTMLElement ? mutation.target : mutation.target.parentElement;
      const item = target?.closest<HTMLElement>(
        `[${DATA_CHAT_ITEM}], [class*="_item_"], [class*="live_chatting_list_item__"]`,
      );
      if (item) {
        processBlindItem(item);
      }
    }
  }
};

export const startBlindObserver = (): void => {
  const container = document.querySelector(CHAT_CONTAINER);
  if (!container) return;
  if (currentChatTarget === container && observer) return;

  observer?.disconnect();
  currentChatTarget = container;

  // 기존에 이미 렌더링된 아이템 일괄 처리
  const existing = container.querySelectorAll<HTMLElement>(
    `[${DATA_CHAT_ITEM}], [class*="_item_"], [class*="live_chatting_list_item__"]`,
  );
  existing.forEach(processBlindItem);

  observer = new MutationObserver(handleChatMutation);
  observer.observe(container, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'data-czp-original-content'],
    characterData: true,
  });
};

export const stopBlindObserver = (): void => {
  observer?.disconnect();
  observer = null;
  currentChatTarget = null;
};
