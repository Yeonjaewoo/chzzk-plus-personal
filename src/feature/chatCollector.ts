import {
  CHAT_COLLECTOR_ENABLE,
  CHAT_COLLECTOR_ICON_ENABLE,
  CHAT_COLLECTOR_ROLES,
  CHAT_COLLECTOR_TARGET_USERS,
  CHAT_COLLECTOR_PANEL_HEIGHT,
  CHAT_COLLECTOR_ACTIVE,
  CHAT_COLLECTOR_DEFAULT_ROLES,
  CHAT_COLLECTOR_DEFAULT_HEIGHT,
} from '../constants/storage';
import { CHAT_CONTAINER, DATA_CHAT_ITEM, DATA_CHAT_NICK } from '../constants/class';
import {
  clearCollectedChats,
  getCollectedChats,
  getCurrentChannelId,
  saveCollectedChat,
  CollectedChatRecord,
} from '../utils/chatCollectorStore';
import { getChatLog, getChatMessageList, getChatNickname } from '../utils/chatDom';
import './chatCollector.css';

const COLLECTOR_PANEL_ID = 'czp-collector-panel';
const COLLECTOR_BTN_ID = 'czp-collector-header-btn-wrap';

let isEnabled = true;
let isIconEnabled = true;
let isActive = true;
let targetRoles = new Set<string>(CHAT_COLLECTOR_DEFAULT_ROLES);
let targetUsers = new Set<string>();
let panelHeight = CHAT_COLLECTOR_DEFAULT_HEIGHT;
let currentChannelId = '';

let chatObserver: MutationObserver | null = null;
let currentObservedContainer: Element | null = null;
let shortcutRegistered = false;
let collectorKeepAliveTimer: number | null = null;

const FUNNEL_SVG = `
<svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M4 6H20M7 12H17M10 18H14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;

export const getCollectorPanel = (): HTMLElement | null => {
  return document.getElementById(COLLECTOR_PANEL_ID);
};

export const updateBadgeCount = (count?: number): void => {
  const panel = getCollectorPanel();
  if (!panel) return;

  const countBadge = panel.querySelector<HTMLElement>('.czp-collector-count');
  if (!countBadge) return;

  const list = panel.querySelector<HTMLElement>('.czp-collector-list');
  const actualCount = count ?? list?.querySelectorAll('.czp-collected-item').length ?? 0;
  countBadge.textContent = `${actualCount}개`;

  const emptyMsg = panel.querySelector<HTMLElement>('.czp-collector-empty');
  if (emptyMsg) {
    emptyMsg.style.display = actualCount === 0 ? 'block' : 'none';
  }
};

export const createCollectorPanel = (): HTMLElement => {
  const panel = document.createElement('div');
  panel.id = COLLECTOR_PANEL_ID;
  panel.className = 'czp-collector-panel';
  panel.style.height = `${panelHeight}px`;

  // Header (전용 상단 바 - 네이티브 헤더와 겹치지 않도록 클래스 분리)
  const header = document.createElement('div');
  header.className = 'czp-collector-topbar';

  const titleArea = document.createElement('div');
  titleArea.className = 'czp-collector-title-area';
  titleArea.innerHTML = `
    <span>모아보기 채팅</span>
    <span class="czp-collector-count">0개</span>
  `;

  const actions = document.createElement('div');
  actions.className = 'czp-collector-actions';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'czp-collector-btn-text czp-collector-clear-btn';
  clearBtn.textContent = '지우기';
  clearBtn.title = '수집된 채팅 비우기';
  clearBtn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    clearCollectedChats(getCurrentChannelId());
    const list = panel.querySelector('.czp-collector-list');
    if (list) {
      list.innerHTML = '<div class="czp-collector-empty">수집된 채팅이 없습니다.</div>';
    }
    updateBadgeCount(0);
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'czp-collector-btn-text';
  closeBtn.textContent = '✕';
  closeBtn.title = '모아보기 닫기 (Ctrl+Shift+K)';
  closeBtn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    toggleCollector(false);
  });

  actions.appendChild(clearBtn);
  actions.appendChild(closeBtn);
  header.appendChild(titleArea);
  header.appendChild(actions);

  // List
  const list = document.createElement('div');
  list.className = 'czp-collector-list';
  list.innerHTML = '<div class="czp-collector-empty">수집된 채팅이 없습니다.</div>';

  // Resize Handle
  const resizeHandle = document.createElement('div');
  resizeHandle.className = 'czp-collector-resize-handle';
  resizeHandle.title = '드래그하여 높이 조절';

  resizeHandle.addEventListener('mousedown', e => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = panel.getBoundingClientRect().height;
    resizeHandle.classList.add('is-dragging');

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaY = moveEvent.clientY - startY;
      const newHeight = Math.max(100, Math.min(600, startHeight + deltaY));
      panel.style.height = `${newHeight}px`;
      panelHeight = newHeight;
    };

    const onMouseUp = () => {
      resizeHandle.classList.remove('is-dragging');
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      chrome.storage.local.set({ [CHAT_COLLECTOR_PANEL_HEIGHT]: panelHeight });
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  });

  panel.appendChild(header);
  panel.appendChild(list);
  panel.appendChild(resizeHandle);

  return panel;
};

export const renderSavedMessages = (targetChannelId: string = getCurrentChannelId()): void => {
  const panel = getCollectorPanel();
  if (!panel) return;

  const list = panel.querySelector<HTMLElement>('.czp-collector-list');
  if (!list) return;

  const channel = targetChannelId || getCurrentChannelId();
  if (!channel || channel === 'unknown') {
    list.innerHTML = '<div class="czp-collector-empty">수집된 채팅이 없습니다.</div>';
    updateBadgeCount(0);
    return;
  }

  const saved = getCollectedChats(channel);
  if (saved.length === 0) {
    list.innerHTML = '<div class="czp-collector-empty">수집된 채팅이 없습니다.</div>';
    updateBadgeCount(0);
    return;
  }

  list.innerHTML = saved.map(item => item.html).join('');
  updateBadgeCount(saved.length);
  list.scrollTop = list.scrollHeight;
};

export const mountCollectorPanel = (): void => {
  if (!isEnabled || !isActive) {
    unmountCollectorPanel();
    return;
  }

  // 플레이어 레이아웃 내부에 잘못 들어간 고아 패널이 있으면 즉시 제거 (PiP 창 오염 방지)
  const existingPanel = getCollectorPanel();
  if (existingPanel && existingPanel.closest('#live_player_layout, #player_layout')) {
    existingPanel.remove();
  }

  const container = document.querySelector<HTMLElement>(CHAT_CONTAINER);
  if (!container) return;

  const header = findChatHeader();
  const anchor = header ?? getChatLog(container);
  // anchor 는 반드시 container(#aside-chatting) 내부에 온전히 위치해야 함
  if (!anchor || anchor === container || !container.contains(anchor)) {
    return;
  }

  let panel = getCollectorPanel();
  const isNew = !panel;
  if (!panel) {
    panel = createCollectorPanel();
  }

  // 헤더가 있으면 헤더 바로 뒤에 마운트하여 가상화 메시지 리스트([role="log"])와 React DOM 충돌 방지
  if (header && container.contains(header)) {
    if (panel.previousElementSibling !== header) {
      header.insertAdjacentElement('afterend', panel);
    }
  } else {
    // 헤더가 없는 경우: role="log" 또는 메시지 리스트의 최상위 래퍼(aside 직계 자식)를 찾아 그 앞에 삽입
    const log = getChatLog(container) ?? getChatMessageList(container);
    if (!log) return;

    let targetSibling: HTMLElement | null = log;
    while (targetSibling && targetSibling.parentElement && targetSibling.parentElement !== container) {
      targetSibling = targetSibling.parentElement;
    }

    if (targetSibling && targetSibling.parentElement === container) {
      if (panel.nextElementSibling !== targetSibling) {
        container.insertBefore(panel, targetSibling);
      }
    } else if (panel.parentElement !== container) {
      container.prepend(panel);
    }
  }

  panel.style.display = 'flex';
  panel.style.height = `${panelHeight}px`;

  // 채널 세션 복원: 패널이 새로 마운트되었거나 채널이 변경되었으면 즉시 복원
  const channel = getCurrentChannelId();
  if (channel && channel !== 'unknown') {
    const channelChanged = currentChannelId !== channel;
    currentChannelId = channel;
    if (isNew || channelChanged) {
      renderSavedMessages(channel);
    }
  }
};

export const unmountCollectorPanel = (): void => {
  const panel = getCollectorPanel();
  if (panel) {
    panel.style.display = 'none';
  }
};

export const findChatHeader = (): HTMLElement | null => {
  const container =
    document.querySelector<HTMLElement>(CHAT_CONTAINER) ||
    document.querySelector<HTMLElement>('[class*="live_chatting_container"], [class*="chatting_container"]');
  if (!container) return null;

  const isExcluded = (el: Element | null): boolean => {
    if (!el) return true;
    if (el.closest(`#${COLLECTOR_PANEL_ID}, .czp-collector-panel`)) return true;
    if (
      el.closest(
        '[class*="fixed"], [class*="mission"], [class*="pin"], [class*="ranking"], [class*="popup"], [class*="donation"]',
      )
    ) {
      return true;
    }
    if (el.closest('[role="log"], [class*="message_list"], [class*="virtual"]')) return true;
    return false;
  };

  // 1. "채팅" 타이틀을 포함하는 최상단 네이티브 헤더 우선 탐색
  const titleCandidates = Array.from(
    container.querySelectorAll<HTMLElement>('h1, h2, h3, h4, strong, span, div, p'),
  );
  const chatTitle = titleCandidates.find(el => {
    if (isExcluded(el)) return false;
    const text = el.textContent?.trim();
    return text === '채팅' && el.children.length === 0;
  });

  if (chatTitle) {
    let current: HTMLElement | null = chatTitle.parentElement;
    let headerCandidate: HTMLElement | null = null;
    while (current && current !== container) {
      if (
        current.matches('header, [class*="header"], [class*="_header_"]') &&
        !isExcluded(current)
      ) {
        headerCandidate = current;
        if (current.parentElement === container) {
          return current;
        }
      }
      if (current.parentElement === container) {
        return headerCandidate || current;
      }
      current = current.parentElement;
    }
    if (headerCandidate) return headerCandidate;
  }

  // 2. 클래스 기반 네이티브 헤더 컨테이너 탐색 (고정핀/미션/랭킹/팝업 등 배제)
  const selectors = [
    ':is([class*="live_chatting_header_container"], [class*="_header_container_"])',
    '[class*="live_chatting_header"]',
    'header',
  ];
  for (const sel of selectors) {
    const candidate = Array.from(container.querySelectorAll<HTMLElement>(sel)).find(el => !isExcluded(el));
    if (candidate) return candidate;
  }

  // 3. 헤더 버튼 기반 상위 탐색 (헤더 컨테이너 추정)
  const nativeBtn = Array.from(
    container.querySelectorAll<HTMLButtonElement>(
      'button[class*="live_chatting_header_button"], button[aria-label*="접기"], button[aria-label*="설정"], button[title*="접기"], button[title*="설정"]',
    ),
  ).find(b => !isExcluded(b) && !b.closest(`#${COLLECTOR_BTN_ID}`));

  if (nativeBtn) {
    const btnWrapper = nativeBtn.parentElement;
    const toolsContainer = btnWrapper?.parentElement;
    const headerContainer = toolsContainer?.parentElement;
    if (
      headerContainer &&
      headerContainer !== container &&
      !isExcluded(headerContainer)
    ) {
      return headerContainer;
    }
    if (
      toolsContainer &&
      toolsContainer !== container &&
      !isExcluded(toolsContainer)
    ) {
      return toolsContainer;
    }
    if (btnWrapper && btnWrapper !== container && !isExcluded(btnWrapper)) {
      return btnWrapper;
    }
  }

  return null;
};

export const mountHeaderButton = (): void => {
  if (!isEnabled || !isIconEnabled) {
    document.getElementById(COLLECTOR_BTN_ID)?.remove();
    return;
  }

  const header = findChatHeader();
  if (!header) return;

  // 모아보기 패널 또는 고정/미션 영역 내부에는 절대 버튼을 넣지 않는다.
  if (
    header.closest(
      `#${COLLECTOR_PANEL_ID}, .czp-collector-panel, [class*="fixed"], [class*="mission"], [class*="pin"]`,
    )
  ) {
    return;
  }

  // 헤더 내 버튼 목록 탐색 (고정/미션 등 배제)
  const buttons = Array.from(header.querySelectorAll<HTMLButtonElement>('button')).filter(
    b =>
      !b.closest(
        `#${COLLECTOR_BTN_ID}, #${COLLECTOR_PANEL_ID}, .czp-collector-panel, [class*="fixed"], [class*="mission"], [class*="pin"]`,
      ),
  );

  // 세로 점 3개(설정/옵션/더보기) 버튼 탐색
  // (목표: "채팅" 타이틀 오른쪽, "세로 점 3개" 버튼 바로 왼쪽에 위치시킴)
  let targetDotsBtn: HTMLButtonElement | null = null;

  // 1. aria-label/title 에 설정/옵션/더보기/메뉴 키워드가 있는 버튼 (접기/닫기 제외)
  targetDotsBtn =
    buttons.find(b => {
      const label = (b.getAttribute('aria-label') || b.getAttribute('title') || '').toLowerCase();
      return /설정|더보기|옵션|메뉴|setting|more|menu/.test(label) && !/접기|닫기|펼치기|fold|close/.test(label);
    }) || null;

  // 2. 3개의 점(circle 3개 또는 dots/more svg)을 가진 버튼
  if (!targetDotsBtn) {
    targetDotsBtn =
      buttons.find(b => {
        const circles = b.querySelectorAll('circle');
        if (circles.length === 3) return true;
        const html = b.innerHTML.toLowerCase();
        return html.includes('dots') || html.includes('more');
      }) || null;
  }

  // 3. "채팅" 텍스트 타이틀 뒤에 위치하는 버튼 (접기 버튼은 타이틀 앞, 점3개 버튼은 타이틀 뒤)
  if (!targetDotsBtn) {
    const titleEl = Array.from(header.querySelectorAll<HTMLElement>('*')).find(
      el => el.textContent?.trim() === '채팅' && el.children.length === 0,
    );
    if (titleEl) {
      targetDotsBtn =
        buttons.find(b => {
          const pos = titleEl.compareDocumentPosition(b);
          return (pos & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        }) || null;
    }
  }

  // 4. 폴백: 우측 끝에 위치한 버튼 (buttons 배열의 마지막 버튼)
  if (!targetDotsBtn && buttons.length > 0) {
    targetDotsBtn = buttons[buttons.length - 1];
  }

  // 대상 버튼이 발견되면 해당 버튼의 래퍼(또는 버튼) 바로 앞에 삽입
  const targetSibling =
    targetDotsBtn?.parentElement && targetDotsBtn.parentElement !== header
      ? targetDotsBtn.parentElement
      : targetDotsBtn;

  const existing = document.getElementById(COLLECTOR_BTN_ID);
  if (existing && header.contains(existing)) {
    if (targetSibling && existing.nextElementSibling === targetSibling) {
      updateHeaderButtonState();
      return;
    }
    existing.remove();
  }

  const wrapper = document.createElement('div');
  wrapper.id = COLLECTOR_BTN_ID;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `czp-collector-header-btn ${isActive ? 'is-active' : ''}`;
  btn.setAttribute('aria-label', '채팅 모아보기 (Ctrl+Shift+K)');
  btn.title = '채팅 모아보기 (Ctrl+Shift+K)';
  btn.innerHTML = FUNNEL_SVG;
  btn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    toggleCollector();
  });

  wrapper.appendChild(btn);

  if (targetSibling && targetSibling.parentElement) {
    wrapper.className = `czp-collector-header-wrapper ${targetSibling.className || ''}`.trim();
    targetSibling.parentElement.insertBefore(wrapper, targetSibling);
  } else {
    wrapper.className = 'czp-collector-header-wrapper';
    header.appendChild(wrapper);
  }
};

export const updateHeaderButtonState = (): void => {
  const btn = document.querySelector<HTMLButtonElement>(`#${COLLECTOR_BTN_ID} button`);
  if (!btn) return;
  btn.classList.toggle('is-active', isActive);
};

export const toggleCollector = (nextActive?: boolean): void => {
  isActive = nextActive !== undefined ? nextActive : !isActive;
  chrome.storage.local.set({ [CHAT_COLLECTOR_ACTIVE]: isActive });

  if (isActive) {
    mountCollectorPanel();
  } else {
    unmountCollectorPanel();
  }
  updateHeaderButtonState();
};

export const matchesCollectorFilter = (item: HTMLElement): boolean => {
  if (!isEnabled) return false;

  const roleAttr = (item.getAttribute('data-czp-role') || '').toLowerCase();
  const isDonationAttr = item.getAttribute('data-czp-donation') === 'true';
  const nickname = (item.getAttribute(DATA_CHAT_NICK) || getChatNickname(item) || '').trim().toLowerCase();

  // 1. 역할 필터 검사
  if (targetRoles.has('streamer')) {
    if (
      roleAttr.includes('streamer') ||
      Boolean(
        item.querySelector(
          '[class*="streamer"], img[src*="streamer"], img[alt*="스트리머"], [title*="스트리머"], [aria-label*="스트리머"]',
        ),
      )
    ) {
      return true;
    }
  }

  if (targetRoles.has('manager')) {
    if (
      roleAttr.includes('manager') ||
      Boolean(
        item.querySelector(
          '[class*="manager"], img[src*="manager"], img[alt*="매니저"], img[alt*="관리자"], [title*="매니저"], [title*="관리자"], [aria-label*="매니저"], [aria-label*="관리자"], [data-tooltip*="매니저"], [data-tooltip*="관리자"]',
        ),
      )
    ) {
      return true;
    }
  }

  if (targetRoles.has('donation')) {
    if (
      isDonationAttr ||
      item.matches('[class*="donation"], [class*="_cheese_"]') ||
      Boolean(item.querySelector('[class*="donation"], [class*="_cheese_"]'))
    ) {
      return true;
    }
  }

  // 2. 지정 유저 닉네임 검사
  if (nickname && targetUsers.size > 0 && targetUsers.has(nickname)) {
    return true;
  }

  return false;
};

export const processChatItemForCollector = (item: HTMLElement): void => {
  if (!isEnabled) return;
  if (!matchesCollectorFilter(item)) return;

  const rawMsgId =
    item.getAttribute('data-czp-msg-id') ||
    `${Date.now()}_${item.getAttribute(DATA_CHAT_NICK) || ''}_${item.textContent?.slice(0, 10) || ''}`;
  const safeMsgId =
    typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(rawMsgId) : rawMsgId.replace(/["\\]/g, '\\$&');

  const clone = item.cloneNode(true) as HTMLElement;
  clone.classList.add('czp-collected-item');
  clone.setAttribute('data-czp-collected-id', rawMsgId);
  clone.style.position = 'static';
  clone.style.transform = 'none';
  clone.style.width = '100%';

  const channel = getCurrentChannelId();
  if (channel && channel !== 'unknown' && currentChannelId !== channel) {
    currentChannelId = channel;
    renderSavedMessages(channel);
  }

  const panel = getCollectorPanel();
  const list = panel?.querySelector<HTMLElement>('.czp-collector-list');

  // 활성 패널이 있고 현재 채널과 일치하면 화면에 즉시 표시
  if (list && (!currentChannelId || currentChannelId === channel)) {
    if (!list.querySelector(`[data-czp-collected-id="${safeMsgId}"]`)) {
      const emptyMsg = list.querySelector('.czp-collector-empty');
      if (emptyMsg) {
        emptyMsg.remove();
      }

      list.appendChild(clone);

      while (list.children.length > 200) {
        list.removeChild(list.firstElementChild!);
      }

      updateBadgeCount();

      const isScrolledUp = list.scrollTop + list.clientHeight < list.scrollHeight - 60;
      if (!isScrolledUp) {
        list.scrollTop = list.scrollHeight;
      }
    }
  }

  // 패널이 닫혀있거나 아직 마운트되지 않은 상태여도 채널별 세션 스토리지에 무조건 저장 보장
  if (channel && channel !== 'unknown') {
    currentChannelId = channel;
    const record: CollectedChatRecord = {
      id: rawMsgId,
      channelId: channel,
      time: Date.now(),
      nickname: item.getAttribute(DATA_CHAT_NICK) || getChatNickname(item) || '',
      role: item.getAttribute('data-czp-role') || undefined,
      isDonation: item.getAttribute('data-czp-donation') === 'true',
      html: clone.outerHTML,
    };
    saveCollectedChat(record, channel);
  }
};

const handleChatMutations = (mutations: MutationRecord[]): void => {
  for (const mutation of mutations) {
    if (mutation.type === 'childList') {
      mutation.addedNodes.forEach(node => {
        if (!(node instanceof HTMLElement)) return;
        if (node.closest(`#${COLLECTOR_PANEL_ID}, .czp-collector-panel`)) return;

        if (node.hasAttribute(DATA_CHAT_ITEM) || node.matches('[class*="_item_"], [class*="live_chatting_list_item__"]')) {
          processChatItemForCollector(node);
        } else {
          const items = node.querySelectorAll<HTMLElement>(
            `[${DATA_CHAT_ITEM}], [class*="_item_"], [class*="live_chatting_list_item__"]`,
          );
          items.forEach(processChatItemForCollector);
        }
      });
    } else if (mutation.type === 'attributes') {
      const target = mutation.target instanceof HTMLElement ? mutation.target : mutation.target.parentElement;
      const item = target?.closest<HTMLElement>(
        `[${DATA_CHAT_ITEM}], [class*="_item_"], [class*="live_chatting_list_item__"]`,
      );
      if (item && !item.closest(`#${COLLECTOR_PANEL_ID}, .czp-collector-panel`)) {
        processChatItemForCollector(item);
      }
    }
  }
};

export const startCollectorObserver = (): void => {
  const container = document.querySelector(CHAT_CONTAINER);
  if (!container) return;
  if (currentObservedContainer === container && chatObserver) return;

  chatObserver?.disconnect();
  currentObservedContainer = container;

  chatObserver = new MutationObserver(handleChatMutations);
  chatObserver.observe(container, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['data-czp-role', 'data-czp-donation', 'data-czp-chat-item'],
  });
};

export const registerCollectorShortcut = (): void => {
  if (shortcutRegistered || typeof window === 'undefined') return;
  shortcutRegistered = true;

  window.addEventListener('keydown', e => {
    // Ctrl + Shift + K (또는 Mac 에서 Cmd + Shift + K)
    const isModifier = e.ctrlKey || e.metaKey;
    if (isModifier && e.shiftKey && (e.key === 'K' || e.key === 'k')) {
      e.preventDefault();
      e.stopPropagation();
      toggleCollector();
    }
  });
};

export const initChatCollector = (): void => {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;

  currentChannelId = getCurrentChannelId();
  registerCollectorShortcut();

  chrome.storage.local.get(
    [
      CHAT_COLLECTOR_ENABLE,
      CHAT_COLLECTOR_ICON_ENABLE,
      CHAT_COLLECTOR_ROLES,
      CHAT_COLLECTOR_TARGET_USERS,
      CHAT_COLLECTOR_PANEL_HEIGHT,
      CHAT_COLLECTOR_ACTIVE,
    ],
    res => {
      isEnabled = res[CHAT_COLLECTOR_ENABLE] !== false;
      isIconEnabled = res[CHAT_COLLECTOR_ICON_ENABLE] !== false;
      isActive = res[CHAT_COLLECTOR_ACTIVE] !== false;
      panelHeight = Number(res[CHAT_COLLECTOR_PANEL_HEIGHT]) || CHAT_COLLECTOR_DEFAULT_HEIGHT;

      const roles = res[CHAT_COLLECTOR_ROLES] || CHAT_COLLECTOR_DEFAULT_ROLES;
      targetRoles = new Set((roles as string[]).map(r => r.toLowerCase()));

      const users = res[CHAT_COLLECTOR_TARGET_USERS] || [];
      targetUsers = new Set((users as string[]).map(u => u.trim().toLowerCase()).filter(Boolean));

      if (isEnabled) {
        mountCollectorPanel();
        mountHeaderButton();
        startCollectorObserver();
      } else {
        unmountCollectorPanel();
        document.getElementById(COLLECTOR_BTN_ID)?.remove();
      }

      if (collectorKeepAliveTimer === null && typeof window !== 'undefined') {
        collectorKeepAliveTimer = window.setInterval(() => {
          const channel = getCurrentChannelId();
          if (channel === 'unknown' || !document.querySelector(CHAT_CONTAINER)) {
            return;
          }
          if (channel !== currentChannelId) {
            currentChannelId = channel;
            renderSavedMessages(channel);
          }
          if (isEnabled && isIconEnabled) {
            const btn = document.getElementById(COLLECTOR_BTN_ID);
            const header = findChatHeader();
            if (!btn || !document.body.contains(btn) || (header && !header.contains(btn))) {
              mountHeaderButton();
            }
          }
          if (isEnabled && isActive) {
            const panel = getCollectorPanel();
            if (!panel || !document.body.contains(panel)) {
              mountCollectorPanel();
            }
          }
        }, 1000);
      }
    },
  );

  chrome.storage.onChanged.addListener(changes => {
    let reRenderNeeded = false;

    if (CHAT_COLLECTOR_ENABLE in changes) {
      isEnabled = changes[CHAT_COLLECTOR_ENABLE].newValue !== false;
      reRenderNeeded = true;
    }
    if (CHAT_COLLECTOR_ICON_ENABLE in changes) {
      isIconEnabled = changes[CHAT_COLLECTOR_ICON_ENABLE].newValue !== false;
      mountHeaderButton();
    }
    if (CHAT_COLLECTOR_ACTIVE in changes) {
      isActive = changes[CHAT_COLLECTOR_ACTIVE].newValue !== false;
      updateHeaderButtonState();
      if (isActive) mountCollectorPanel();
      else unmountCollectorPanel();
    }
    if (CHAT_COLLECTOR_PANEL_HEIGHT in changes) {
      panelHeight = Number(changes[CHAT_COLLECTOR_PANEL_HEIGHT].newValue) || CHAT_COLLECTOR_DEFAULT_HEIGHT;
      const panel = getCollectorPanel();
      if (panel) panel.style.height = `${panelHeight}px`;
    }
    if (CHAT_COLLECTOR_ROLES in changes) {
      const roles = changes[CHAT_COLLECTOR_ROLES].newValue || CHAT_COLLECTOR_DEFAULT_ROLES;
      targetRoles = new Set((roles as string[]).map(r => r.toLowerCase()));
    }
    if (CHAT_COLLECTOR_TARGET_USERS in changes) {
      const users = changes[CHAT_COLLECTOR_TARGET_USERS].newValue || [];
      targetUsers = new Set((users as string[]).map(u => u.trim().toLowerCase()).filter(Boolean));
    }

    if (reRenderNeeded) {
      if (isEnabled) {
        mountCollectorPanel();
        mountHeaderButton();
        startCollectorObserver();
      } else {
        unmountCollectorPanel();
        document.getElementById(COLLECTOR_BTN_ID)?.remove();
        chatObserver?.disconnect();
        chatObserver = null;
      }
    }
  });
};
