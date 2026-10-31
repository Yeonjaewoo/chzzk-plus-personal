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

export const findChatTitleElement = (container: HTMLElement): HTMLElement | null => {
  const elements = Array.from(container.querySelectorAll<HTMLElement>('*'));
  for (const el of elements) {
    if (
      el.closest(
        '[role="log"], input, textarea, form, .czp-collector-panel, .czp-collector-topbar, [class*="popup"], [class*="layer"], [class*="predict"], [class*="vote"], [class*="mission"], #popup_contents',
      )
    ) {
      continue;
    }
    const text = el.textContent?.trim() || '';
    if (el.children.length === 0 && (text === '채팅' || text.toLowerCase() === 'chat')) {
      return el;
    }
  }
  return null;
};

export const findChatHeader = (): HTMLElement | null => {
  const container =
    document.querySelector<HTMLElement>(CHAT_CONTAINER) ||
    document.querySelector<HTMLElement>('[class*="live_chatting_container"], [class*="chatting_container"]');
  if (!container) return null;

  // 1. "채팅" 타이틀 요소를 기반으로 최상단 1열 네이티브 헤더 탐색 (가장 정확하고 확실함)
  const titleEl = findChatTitleElement(container);
  if (titleEl) {
    let curr: HTMLElement | null = titleEl;
    let headerCandidate: HTMLElement | null = null;
    while (curr && curr !== container) {
      if (curr.parentElement === container) {
        headerCandidate = curr;
        break;
      }
      curr = curr.parentElement;
    }
    if (headerCandidate) {
      return headerCandidate;
    }
  }

  // 모아보기 자체 패널, 고정핀/미션/중계정보/승부예측/투표/랭킹/팝업 레이어, 메시지 가상 리스트 배제
  const isInvalidCandidate = (el: Element): boolean => {
    if (el.closest(`#${COLLECTOR_PANEL_ID}, .czp-collector-panel`)) return true;
    if (
      el.closest(
        [
          '[class*="fixed"]',
          '[class*="mission"]',
          '[class*="pin"]',
          '[class*="relay"]',
          '[class*="match"]',
          '[class*="ranking"]',
          '[class*="popup"]',
          '[class*="layer"]',
          '[class*="donation"]',
          '[class*="predict"]',
          '[class*="vote"]',
          '[class*="poll"]',
          '[class*="game"]',
          '#popup_contents',
        ].join(', '),
      )
    ) {
      return true;
    }
    if (el.closest('[role="log"]')) return true;

    // 승부예측, 투표, 미션, 후원하기, 프로필 등 팝업/레이어 텍스트 감지
    const text = el.textContent?.trim() || '';
    if (/승부예측|투표|미션|후원하기|프로필|규칙/.test(text) && !text.includes('채팅')) {
      return true;
    }
    return false;
  };

  // 2. 헤더 컨테이너 셀렉터 탐색 (승부예측 등 일반 _header_ 제외, 네이티브 채팅 헤더만 한정)
  const selectors = [
    ':is([class*="live_chatting_header_container"], [class*="_header_container_"])',
    '[class*="live_chatting_header"]',
  ];
  for (const sel of selectors) {
    const candidates = Array.from(container.querySelectorAll<HTMLElement>(sel)).filter(
      el => !isInvalidCandidate(el),
    );
    if (candidates.length > 0) {
      // 자식 요소(타이틀 wrapper 등)가 아닌 가장 상위 헤더 래퍼 선택
      const topCandidate = candidates.find(c => !candidates.some(other => other !== c && other.contains(c)));
      return topCandidate || candidates[0];
    }
  }

  // 3. 헤더 버튼 기반 탐색 (접기 또는 설정 버튼의 상위 컨테이너)
  const buttons = Array.from(
    container.querySelectorAll<HTMLButtonElement>(
      'button[class*="header"], button[aria-label*="접기"], button[aria-label*="설정"], button[title*="접기"], button[title*="설정"]',
    ),
  ).filter(b => !isInvalidCandidate(b) && !b.closest(`#${COLLECTOR_BTN_ID}`));

  if (buttons.length > 0) {
    const btn = buttons[0];
    let current: HTMLElement | null = btn.parentElement;
    let fallbackHeader: HTMLElement | null = null;
    while (current && current !== container) {
      if (current.matches('[class*="header"], [class*="_header_"], header') && !isInvalidCandidate(current)) {
        fallbackHeader = current;
      }
      if (current.parentElement === container) {
        return fallbackHeader || current;
      }
      current = current.parentElement;
    }
    if (fallbackHeader) return fallbackHeader;
  }

  return null;
};

export const mountHeaderButton = (): void => {
  if (!isEnabled || !isIconEnabled) {
    document.querySelectorAll(`#${COLLECTOR_BTN_ID}`).forEach(el => el.remove());
    return;
  }

  const header = findChatHeader();
  if (!header) {
    // 채팅 헤더가 DOM에 없거나 승부예측 등 팝업 레이어로 덮여 있는 경우,
    // 혹시 남아 있는 고아 버튼들을 모두 정리하고 삽입하지 않는다.
    document.querySelectorAll(`#${COLLECTOR_BTN_ID}`).forEach(el => el.remove());
    return;
  }

  // 모아보기 패널 또는 고정/미션/중계/승부예측/팝업 영역 내부에는 절대 버튼을 넣지 않는다.
  if (
    header.closest(
      `#${COLLECTOR_PANEL_ID}, .czp-collector-panel, [class*="fixed"], [class*="mission"], [class*="pin"], [class*="relay"], [class*="match"], [class*="predict"], [class*="vote"], [class*="popup"], [class*="layer"], #popup_contents`,
    )
  ) {
    document.querySelectorAll(`#${COLLECTOR_BTN_ID}`).forEach(el => el.remove());
    return;
  }

  const titleEl =
    findChatTitleElement(header) ?? (header.parentElement ? findChatTitleElement(header.parentElement) : null);

  // 헤더 내 버튼 목록 탐색
  const buttons = Array.from(header.querySelectorAll<HTMLButtonElement>('button')).filter(
    b =>
      !b.closest(
        `#${COLLECTOR_BTN_ID}, #${COLLECTOR_PANEL_ID}, .czp-collector-panel, [class*="fixed"], [class*="mission"], [class*="pin"], [class*="relay"], [class*="match"], [class*="predict"], [class*="vote"], [class*="popup"], [class*="layer"]`,
      ),
  );

  const isCloseOrFoldButton = (b: HTMLButtonElement): boolean => {
    const label = (b.getAttribute('aria-label') || b.getAttribute('title') || '').toLowerCase();
    if (/접기|닫기|펼치기|fold|close/.test(label)) return true;
    const html = b.innerHTML.toLowerCase();
    if (html.includes('close') || html.includes('cancel')) return true;
    return false;
  };

  // "채팅" 타이틀 뒤에 위치하는 우측 버튼 후보군 우선 선별
  const rightButtons = titleEl
    ? buttons.filter(b => (titleEl.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)
    : buttons;
  const targetCandidates = rightButtons.length > 0 ? rightButtons : buttons;

  // 세로 점 3개(설정/옵션/더보기) 버튼 탐색
  // (목표: "채팅" 타이틀 오른쪽, "세로 점 3개" 버튼 바로 왼쪽에 위치시킴)
  let dotsBtn: HTMLButtonElement | null = null;

  // 1순위: aria-label/title 에 설정/옵션/더보기/메뉴 키워드가 있는 버튼 (접기/닫기 제외)
  dotsBtn =
    targetCandidates.find(b => {
      const label = (b.getAttribute('aria-label') || b.getAttribute('title') || '').toLowerCase();
      return /설정|더보기|옵션|메뉴|setting|more|option|menu/.test(label) && !isCloseOrFoldButton(b);
    }) || null;

  // 2순위: 3개의 점(circle 3개 또는 dots svg)을 가진 버튼
  if (!dotsBtn) {
    dotsBtn =
      targetCandidates.find(b => {
        if (isCloseOrFoldButton(b)) return false;
        const circles = b.querySelectorAll('circle');
        if (circles.length === 3) return true;
        const html = b.innerHTML.toLowerCase();
        return html.includes('dots') || (html.includes('circle') && html.includes('svg'));
      }) || null;
  }

  // 3순위: 접기/닫기 버튼이 아닌 다른 버튼 중 마지막 버튼 (세로 3점 또는 설정)
  const nonFoldButtons = targetCandidates.filter(b => !isCloseOrFoldButton(b));
  if (!dotsBtn && nonFoldButtons.length > 0) {
    dotsBtn = nonFoldButtons[nonFoldButtons.length - 1];
  }

  // 4순위: 닫기(close)가 아닌 접기(fold) 버튼이 존재하는 경우 폴백 (닫기 ✕ 버튼은 절대 대상이 되지 않음)
  if (!dotsBtn && targetCandidates.length > 0) {
    const foldButtons = targetCandidates.filter(b => {
      const label = (b.getAttribute('aria-label') || b.getAttribute('title') || '').toLowerCase();
      return /접기|fold/.test(label) && !/닫기|close/.test(label);
    });
    if (foldButtons.length > 0) {
      dotsBtn = foldButtons[foldButtons.length - 1];
    }
  }

  // dotsBtn 도 없고 titleEl 도 없는 경우(비정상 레이아웃) 버튼 삽입 중단
  if (!dotsBtn && !titleEl) {
    document.querySelectorAll(`#${COLLECTOR_BTN_ID}`).forEach(el => el.remove());
    return;
  }

  // 삽입 위치 결정:
  // dotsBtn 이 있는 툴바 컨테이너 내부에서 dotsBtn(또는 dotsBtn 의 직계 wrapper) 바로 앞에 삽입
  let targetContainer: HTMLElement = header;
  let targetSibling: HTMLElement | null = dotsBtn;

  if (dotsBtn && dotsBtn.parentElement && dotsBtn.parentElement !== header) {
    const p1 = dotsBtn.parentElement;
    const p2 = p1.parentElement;

    // Pattern 1: p1 은 버튼 1개만 감싸는 wrapper 이고, p2 가 툴바 컨테이너인 경우
    if (p2 && p2 !== header && p1.children.length === 1) {
      targetContainer = p2;
      targetSibling = p1;
    }
    // Pattern 2: p1 자체가 툴바 컨테이너인 경우
    else {
      targetContainer = p1;
      targetSibling = dotsBtn;
    }
  } else if (dotsBtn) {
    // Pattern 3: dotsBtn 이 header 직계 자식인 경우
    targetContainer = header;
    targetSibling = dotsBtn;
  } else if (titleEl) {
    // dotsBtn 을 찾지 못한 경우: titleEl 뒤에 삽입
    targetContainer = titleEl.parentElement || header;
    targetSibling = titleEl.nextElementSibling as HTMLElement | null;
  }

  // 툴바 컨테이너가 축소되거나 숨겨지지 않도록 보장
  if (targetContainer !== header) {
    targetContainer.style.display = 'flex';
    targetContainer.style.alignItems = 'center';
    targetContainer.style.overflow = 'visible';
    targetContainer.style.width = 'auto';
    targetContainer.style.minWidth = 'fit-content';
  }

  // 중복 생성 방지: 전체 DOM에서 모든 기존 버튼을 검사하여 유효 위치의 1개만 유지하고 나머지 전수 제거
  const allExisting = Array.from(document.querySelectorAll<HTMLElement>(`#${COLLECTOR_BTN_ID}`));
  const validExisting = allExisting.find(
    el => targetContainer.contains(el) && (!targetSibling || el.nextElementSibling === targetSibling),
  );
  for (const el of allExisting) {
    if (el !== validExisting) {
      el.remove();
    }
  }
  if (validExisting) {
    updateHeaderButtonState();
    return;
  }

  const wrapper = document.createElement('div');
  wrapper.id = COLLECTOR_BTN_ID;
  wrapper.className = 'czp-collector-header-wrapper';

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

  if (targetSibling && targetSibling.parentElement === targetContainer) {
    targetContainer.insertBefore(wrapper, targetSibling);
  } else {
    targetContainer.appendChild(wrapper);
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
