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
    t.includes('클린봇이 부적절한') ||
    t.includes('부적절한 표현을 감지') ||
    t.includes('부적절한 표현이 감지') ||
    t.includes('블라인드 처리된') ||
    t.includes('블라인드 처리되었습니다') ||
    t.includes('메시지가 블라인드') ||
    t.includes('운영원칙에 따라 삭제') ||
    t.includes('삭제된 메시지') ||
    t.includes('삭제된 채팅') ||
    t.includes('가려진 메시지') ||
    t === '블라인드 처리된 메시지입니다.' ||
    t === '삭제된 메시지입니다.' ||
    t === '가려진 메시지입니다.'
  );
};

const EXCLUDED_TAGS =
  'button, [class*="nickname"], [class*="name"], [class*="badge"], [class*="_dtc6c_"], .blind, [class*="blind"], [class*="cheese"], [class*="amount"], [class*="donation_header"]';

export const findTextElement = (item: HTMLElement): HTMLElement | null => {
  // 1. 명시적 메시지 텍스트 클래스
  const explicit = item.querySelector<HTMLElement>(
    '[class*="live_chatting_message_text__"], [class*="message_text"], [class*="chatting_message_text"], ._text_1s877_1',
  );
  if (explicit && !explicit.closest(EXCLUDED_TAGS)) {
    return explicit;
  }

  // 2. 닉네임, 배지, 버튼, 치즈/후원정보, 네이버 a11y 숨김태그(.blind) 등을 제외한 텍스트 요소 탐색
  const candidates = item.querySelectorAll<HTMLElement>('[class*="text"], span');
  for (const el of Array.from(candidates)) {
    if (el.closest(EXCLUDED_TAGS)) {
      continue;
    }
    // 자식 엘리먼트가 없는 말단(leaf) 텍스트 노드를 우선
    if (el.children.length === 0 && el.textContent && el.textContent.trim().length > 0) {
      return el;
    }
  }

  // 3. 자식이 있더라도 제외 태그가 아닌 요소 중 텍스트가 있는 첫 요소
  for (const el of Array.from(candidates)) {
    if (el.closest(EXCLUDED_TAGS)) {
      continue;
    }
    if (el.textContent && el.textContent.trim().length > 0) {
      return el;
    }
  }

  return null;
};

export const isBlindItem = (item: HTMLElement): boolean => {
  if (item.hasAttribute('data-czp-blind-applied')) {
    return false;
  }

  const textEl = findTextElement(item);
  const text = textEl?.textContent?.trim();

  // 1. 텍스트가 시스템 블라인드/클린봇/삭제 안내 문구인 경우 확실한 블라인드 대상
  if (isBlindedText(text)) {
    return true;
  }

  // 2. 텍스트가 정상적인 일반 메시지인 경우, 네이버 a11y 클래스(.blind)나
  // 치즈 후원 아이콘(<span class="blind">치즈</span>) 등이 자식 요소로 존재하더라도 절대 블라인드로 판정하지 않음 (치즈 후원 오인식 방지)
  if (text && !isBlindedText(text)) {
    return false;
  }

  // 3. 텍스트가 비어있거나 없는 경우에 한해, 치지직 전용 숨김 메시지 클래스 확인
  const hasHiddenClass =
    item.matches('[class*="message_is_hidden"], [class*="live_chatting_message_is_hidden"]') ||
    Boolean(item.querySelector('[class*="message_is_hidden"], [class*="live_chatting_message_is_hidden"]'));

  return hasHiddenClass;
};

export const extractOriginalText = (item: HTMLElement): string | null => {
  const cachedAttr = item.getAttribute('data-czp-cached-text');
  if (cachedAttr && !isBlindedText(cachedAttr)) return cachedAttr;

  const msgId = item.getAttribute('data-czp-msg-id');
  if (msgId && messageTextCache.has(msgId)) {
    const fromMap = messageTextCache.get(msgId);
    if (fromMap && !isBlindedText(fromMap)) return fromMap;
  }

  const childCached = item.querySelector('[data-czp-cached-text]')?.getAttribute('data-czp-cached-text');
  if (childCached && !isBlindedText(childCached)) return childCached;

  return null;
};

export const cacheOriginalMessage = (item: HTMLElement): void => {
  if (item.hasAttribute('data-czp-cached-text')) return;

  const msgId = item.getAttribute('data-czp-msg-id');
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

      // 기존 메시지 아이템 내부 자식 노드나 텍스트가 바뀐 경우 (사후 블라인드 감지)
      const target = mutation.target instanceof HTMLElement ? mutation.target : mutation.target.parentElement;
      const parentItem = target?.closest<HTMLElement>(
        `[${DATA_CHAT_ITEM}], [class*="_item_"], [class*="live_chatting_list_item__"], [role="listitem"]`,
      );
      if (parentItem && isBlindItem(parentItem) && !parentItem.hasAttribute('data-czp-blind-applied')) {
        processBlindItem(parentItem);
      }
    } else if (mutation.type === 'attributes') {
      if (mutation.attributeName === 'class') {
        const target = mutation.target instanceof HTMLElement ? mutation.target : mutation.target.parentElement;
        const item = target?.closest<HTMLElement>(
          `[${DATA_CHAT_ITEM}], [class*="_item_"], [class*="live_chatting_list_item__"], [role="listitem"]`,
        );
        if (item && isBlindItem(item) && !item.hasAttribute('data-czp-blind-applied')) {
          processBlindItem(item);
        }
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
    attributeFilter: ['class'],
  });
};

export const stopBlindObserver = (): void => {
  observer?.disconnect();
  observer = null;
  currentChatTarget = null;
};
