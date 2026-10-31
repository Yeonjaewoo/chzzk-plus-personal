import { describe, it, expect, beforeEach } from 'vitest';
import {
  getCollectedChats,
  saveCollectedChat,
  clearCollectedChats,
  MAX_COLLECTOR_CAPACITY,
  CollectedChatRecord,
} from '../src/utils/chatCollectorStore';
import {
  matchesCollectorFilter,
  createCollectorPanel,
  getCollectorPanel,
  updateBadgeCount,
  findChatTitleElement,
  findChatHeader,
  mountHeaderButton,
  mountCollectorPanel,
  unmountCollectorPanel,
  renderSavedMessages,
  processChatItemForCollector,
} from '../src/feature/chatCollector';

describe('Chat Collector Store', () => {
  const channelA = 'channel_alpha_123';
  const channelB = 'channel_beta_456';

  beforeEach(() => {
    sessionStorage.clear();
  });

  it('channel-isolates collected messages in sessionStorage', () => {
    const msgA: CollectedChatRecord = {
      id: 'msg_1',
      channelId: channelA,
      time: 1000,
      nickname: '스트리머A',
      role: 'streamer',
      html: '<div>스트리머A 채팅</div>',
    };
    const msgB: CollectedChatRecord = {
      id: 'msg_2',
      channelId: channelB,
      time: 2000,
      nickname: '스트리머B',
      role: 'streamer',
      html: '<div>스트리머B 채팅</div>',
    };

    saveCollectedChat(msgA, channelA);
    saveCollectedChat(msgB, channelB);

    const chatsA = getCollectedChats(channelA);
    const chatsB = getCollectedChats(channelB);

    expect(chatsA).toHaveLength(1);
    expect(chatsA[0].nickname).toBe('스트리머A');

    expect(chatsB).toHaveLength(1);
    expect(chatsB[0].nickname).toBe('스트리머B');
  });

  it('deduplicates messages with the same id', () => {
    const msg: CollectedChatRecord = {
      id: 'dup_1',
      channelId: channelA,
      time: 1000,
      nickname: '유저',
      html: '<div>메시지</div>',
    };

    saveCollectedChat(msg, channelA);
    saveCollectedChat(msg, channelA);

    const chats = getCollectedChats(channelA);
    expect(chats).toHaveLength(1);
  });

  it('enforces FIFO limit of 200 messages per channel', () => {
    for (let i = 0; i < MAX_COLLECTOR_CAPACITY + 10; i++) {
      saveCollectedChat(
        {
          id: `msg_${i}`,
          channelId: channelA,
          time: 1000 + i,
          nickname: `유저_${i}`,
          html: `<div>메시지 ${i}</div>`,
        },
        channelA,
      );
    }

    const chats = getCollectedChats(channelA);
    expect(chats).toHaveLength(MAX_COLLECTOR_CAPACITY);
    expect(chats[0].id).toBe('msg_10');
    expect(chats[chats.length - 1].id).toBe(`msg_${MAX_COLLECTOR_CAPACITY + 9}`);
  });

  it('clears channel records on clearCollectedChats', () => {
    saveCollectedChat(
      {
        id: 'msg_1',
        channelId: channelA,
        time: 1000,
        nickname: '유저',
        html: '<div>메시지</div>',
      },
      channelA,
    );

    clearCollectedChats(channelA);
    expect(getCollectedChats(channelA)).toHaveLength(0);
  });
});

describe('Chat Collector Filtering & DOM', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('identifies streamer and manager role items', () => {
    const streamerItem = document.createElement('div');
    streamerItem.setAttribute('data-czp-role', 'streamer');
    streamerItem.setAttribute('data-czp-nick', '방장');

    const managerItem = document.createElement('div');
    managerItem.setAttribute('data-czp-role', 'manager');
    managerItem.setAttribute('data-czp-nick', '매니저1');

    const commonItem = document.createElement('div');
    commonItem.setAttribute('data-czp-role', 'common_user');
    commonItem.setAttribute('data-czp-nick', '일반인');

    expect(matchesCollectorFilter(streamerItem)).toBe(true);
    expect(matchesCollectorFilter(managerItem)).toBe(true);
    expect(matchesCollectorFilter(commonItem)).toBe(false);
  });

  it('identifies channel_manager and DOM badge fallbacks for manager and streamer', () => {
    // 1. Chzzk role code 'channel_manager'
    const chManagerItem = document.createElement('div');
    chManagerItem.setAttribute('data-czp-role', 'channel_manager');
    chManagerItem.setAttribute('data-czp-nick', '채널매니저');
    expect(matchesCollectorFilter(chManagerItem)).toBe(true);

    // 2. DOM fallback: manager image badge (alt="채널 관리자")
    const badgeImgItem = document.createElement('div');
    badgeImgItem.innerHTML = '<span class="badge"><img src="/manager_icon.png" alt="채널 관리자" /></span>';
    expect(matchesCollectorFilter(badgeImgItem)).toBe(true);

    // 3. DOM fallback: manager title attribute
    const titleBadgeItem = document.createElement('div');
    titleBadgeItem.innerHTML = '<span class="badge" title="매니저">M</span>';
    expect(matchesCollectorFilter(titleBadgeItem)).toBe(true);

    // 4. DOM fallback: streamer badge
    const streamerBadgeItem = document.createElement('div');
    streamerBadgeItem.innerHTML = '<span class="badge"><img alt="스트리머" /></span>';
    expect(matchesCollectorFilter(streamerBadgeItem)).toBe(true);
  });

  it('mounts header collector button properly as sibling in header tools container', () => {
    // 치지직 실제 헤더 DOM 구조 모사
    const chatContainer = document.createElement('aside');
    chatContainer.id = 'aside-chatting';

    const header = document.createElement('div');
    header.className = 'live_chatting_header_container__abc';

    const toolsContainer = document.createElement('div');
    toolsContainer.className = 'live_chatting_header_tools__xyz';

    const btnWrapper = document.createElement('div');
    btnWrapper.className = 'live_chatting_header_wrapper__123';

    const nativeBtn = document.createElement('button');
    nativeBtn.className = 'live_chatting_header_button__456';
    nativeBtn.setAttribute('aria-label', '채팅 접기');
    btnWrapper.appendChild(nativeBtn);
    toolsContainer.appendChild(btnWrapper);
    header.appendChild(toolsContainer);
    chatContainer.appendChild(header);
    document.body.appendChild(chatContainer);

    expect(findChatHeader()).toBe(header);

    mountHeaderButton();

    const wrapper = document.getElementById('czp-collector-header-btn-wrap');
    expect(wrapper).not.toBeNull();
    expect(wrapper?.parentElement).toBe(toolsContainer);
    expect(wrapper?.nextElementSibling).toBe(btnWrapper);
    expect(wrapper?.querySelector('button.czp-collector-header-btn')).not.toBeNull();
  });

  it('identifies donation / cheese messages', () => {
    const donationItem = document.createElement('div');
    donationItem.setAttribute('data-czp-donation', 'true');
    donationItem.setAttribute('data-czp-nick', '큰손');

    expect(matchesCollectorFilter(donationItem)).toBe(true);
  });

  it('creates collector panel with resize handle, clear button, and list', () => {
    const panel = createCollectorPanel();
    document.body.appendChild(panel);

    expect(getCollectorPanel()).not.toBeNull();
    expect(panel.querySelector('.czp-collector-count')?.textContent).toBe('0개');
    expect(panel.querySelector('.czp-collector-clear-btn')).not.toBeNull();
    // 닫기 ✕ 버튼은 제거되고 지우기 버튼만 맨 우측에 남아야 함
    expect(panel.querySelector('.czp-collector-topbar button:not(.czp-collector-clear-btn)')).toBeNull();
    expect(panel.querySelector('.czp-collector-resize-handle')).not.toBeNull();
    expect(panel.querySelector('.czp-collector-list')).not.toBeNull();

    updateBadgeCount(5);
    expect(panel.querySelector('.czp-collector-count')?.textContent).toBe('5개');
  });

  it('never mounts panel into player layout and removes orphan panel inside player', () => {
    // 1. 플레이어 레이아웃 내부에 실수로 들어간 패널이 있으면 제거
    const playerLayout = document.createElement('div');
    playerLayout.id = 'live_player_layout';
    const orphanPanel = createCollectorPanel();
    playerLayout.appendChild(orphanPanel);
    document.body.appendChild(playerLayout);

    mountCollectorPanel();
    expect(document.getElementById('czp-collector-panel')).toBeNull();

    // 2. #aside-chatting 은 있지만 내부 role="log" 가 아직 없으면 마운트 유보 (플레이어 오마운트 방지)
    const chatAside = document.createElement('aside');
    chatAside.id = 'aside-chatting';
    document.body.appendChild(chatAside);

    mountCollectorPanel();
    expect(getCollectorPanel()).toBeNull();

    // 3. role="log" 가 생성되면 그 앞에 정상 마운트
    const chatLog = document.createElement('div');
    chatLog.setAttribute('role', 'log');
    chatAside.appendChild(chatLog);

    mountCollectorPanel();
    const panel = getCollectorPanel();
    expect(panel).not.toBeNull();
    expect(panel?.parentElement).toBe(chatAside);
    expect(panel?.nextElementSibling).toBe(chatLog);
  });

  it('keeps header button intact when collector panel is toggled off (unmounted)', () => {
    const chatContainer = document.createElement('aside');
    chatContainer.id = 'aside-chatting';

    const header = document.createElement('div');
    header.className = 'live_chatting_header_container__abc';

    const nativeBtn = document.createElement('button');
    header.appendChild(nativeBtn);
    chatContainer.appendChild(header);
    document.body.appendChild(chatContainer);

    mountHeaderButton();
    const btnWrap = document.getElementById('czp-collector-header-btn-wrap');
    expect(btnWrap).not.toBeNull();
    expect(header.contains(btnWrap)).toBe(true);

    // 패널 마운트 후 언마운트(닫기)
    mountCollectorPanel();
    const panel = getCollectorPanel();
    expect(panel).not.toBeNull();

    unmountCollectorPanel();
    expect(panel?.style.display).toBe('none');

    // 패널이 닫혀도 헤더 버튼은 사라지지 않고 그대로 DOM에 유지되어야 함
    expect(document.getElementById('czp-collector-header-btn-wrap')).toBe(btnWrap);
    expect(header.contains(btnWrap)).toBe(true);
  });

  it('saves matching chats into sessionStorage even if collector panel is not mounted', () => {
    sessionStorage.clear();
    // 가상 채널 URL 세팅
    window.history.pushState({}, '', '/live/channel_test_closed_panel');

    const chatItem = document.createElement('div');
    chatItem.setAttribute('data-czp-role', 'streamer');
    chatItem.setAttribute('data-czp-nick', '테스트스트리머');
    chatItem.setAttribute('data-czp-msg-id', 'test_msg_offline_1');
    chatItem.textContent = '패널이 꺼져있을 때 온 스트리머 채팅';

    // 패널이 DOM에 없는 상태에서 수집 처리 실행
    expect(getCollectorPanel()).toBeNull();
    processChatItemForCollector(chatItem);

    // 세션 스토리지에 정상 저장되어야 함
    const saved = getCollectedChats('channel_test_closed_panel');
    expect(saved).toHaveLength(1);
    expect(saved[0].id).toBe('test_msg_offline_1');
    expect(saved[0].nickname).toBe('테스트스트리머');
  });

  it('restores collected chats when navigating A -> B -> A', () => {
    sessionStorage.clear();

    const channelA = 'channel_alpha';
    const channelB = 'channel_beta';

    // 1. Channel A 에서 메시지 2개 수집
    saveCollectedChat(
      {
        id: 'msg_a_1',
        channelId: channelA,
        time: 1000,
        nickname: '알파방장',
        role: 'streamer',
        html: '<div class="czp-collected-item" data-czp-collected-id="msg_a_1">알파 1</div>',
      },
      channelA,
    );
    saveCollectedChat(
      {
        id: 'msg_a_2',
        channelId: channelA,
        time: 2000,
        nickname: '알파매니저',
        role: 'manager',
        html: '<div class="czp-collected-item" data-czp-collected-id="msg_a_2">알파 2</div>',
      },
      channelA,
    );

    // 2. Channel B 에서 메시지 1개 수집
    saveCollectedChat(
      {
        id: 'msg_b_1',
        channelId: channelB,
        time: 3000,
        nickname: '베타방장',
        role: 'streamer',
        html: '<div class="czp-collected-item" data-czp-collected-id="msg_b_1">베타 1</div>',
      },
      channelB,
    );

    // 패널 생성 및 body 부착
    const panel = createCollectorPanel();
    document.body.appendChild(panel);

    // Channel B 진입 시뮬레이션
    renderSavedMessages(channelB);
    let items = panel.querySelectorAll('.czp-collected-item');
    expect(items).toHaveLength(1);
    expect(items[0].getAttribute('data-czp-collected-id')).toBe('msg_b_1');
    expect(panel.querySelector('.czp-collector-count')?.textContent).toBe('1개');

    // Channel A 로 복귀 시뮬레이션
    renderSavedMessages(channelA);
    items = panel.querySelectorAll('.czp-collected-item');
    expect(items).toHaveLength(2);
    expect(items[0].getAttribute('data-czp-collected-id')).toBe('msg_a_1');
    expect(items[1].getAttribute('data-czp-collected-id')).toBe('msg_a_2');
    expect(panel.querySelector('.czp-collector-count')?.textContent).toBe('2개');
  });

  it('places collector button to the right of "채팅" title and to the left of the 3-dots button, ignoring pinned/mission headers', () => {
    const chatAside = document.createElement('aside');
    chatAside.id = 'aside-chatting';

    // 1. 네이티브 헤더 (접기 버튼, "채팅" 타이틀, 세로 3점 버튼)
    const nativeHeader = document.createElement('div');
    nativeHeader.className = 'live_chatting_header_container__123';

    const foldBtnWrapper = document.createElement('div');
    const foldBtn = document.createElement('button');
    foldBtn.setAttribute('aria-label', '채팅 접기');
    foldBtnWrapper.appendChild(foldBtn);

    const titleEl = document.createElement('h2');
    titleEl.className = 'live_chatting_header_title__456';
    titleEl.textContent = '채팅';

    const toolsContainer = document.createElement('div');
    toolsContainer.className = 'live_chatting_header_tools__789';

    const dotsBtnWrapper = document.createElement('div');
    dotsBtnWrapper.className = 'live_chatting_header_wrapper__dots';
    const dotsBtn = document.createElement('button');
    dotsBtn.setAttribute('aria-label', '채팅 설정');
    dotsBtn.innerHTML = '<svg><circle cx="5" cy="2" r="1"/><circle cx="5" cy="6" r="1"/><circle cx="5" cy="10" r="1"/></svg>';
    dotsBtnWrapper.appendChild(dotsBtn);
    toolsContainer.appendChild(dotsBtnWrapper);

    nativeHeader.appendChild(foldBtnWrapper);
    nativeHeader.appendChild(titleEl);
    nativeHeader.appendChild(toolsContainer);
    chatAside.appendChild(nativeHeader);

    // 2. 고정 핀 / 미션 헤더 (헤더 아래에 위치, 버튼 포함)
    const fixedMissionHeader = document.createElement('div');
    fixedMissionHeader.className = 'live_chatting_fixed_mission_header__EvP2K';
    const missionBtn = document.createElement('button');
    missionBtn.textContent = '10마디 도전';
    fixedMissionHeader.appendChild(missionBtn);
    chatAside.appendChild(fixedMissionHeader);

    document.body.appendChild(chatAside);

    // findChatHeader() 는 고정 미션 헤더가 아닌 네이티브 헤더를 찾아야 함
    expect(findChatHeader()).toBe(nativeHeader);

    // 버튼 마운트 실행
    mountHeaderButton();

    const btnWrap = document.getElementById('czp-collector-header-btn-wrap');
    expect(btnWrap).not.toBeNull();

    // 고정 미션 헤더 안에는 절대 마운트되지 않아야 함
    expect(fixedMissionHeader.contains(btnWrap)).toBe(false);

    // 네이티브 헤더 툴바 내부에서 세로 3점 버튼(dotsBtnWrapper) 바로 앞에 위치해야 함
    expect(btnWrap?.parentElement).toBe(toolsContainer);
    expect(btnWrap?.nextElementSibling).toBe(dotsBtnWrapper);

    // DOM 순서상 "채팅" 타이틀 뒤에 위치해야 함
    const pos = titleEl.compareDocumentPosition(btnWrap!);
    expect((pos & Node.DOCUMENT_POSITION_FOLLOWING) !== 0).toBe(true);
  });

  it('correctly handles match relay headers ("중계 정보 승리확률") and mounts button into Row 1 tools container', () => {
    const chatAside = document.createElement('aside');
    chatAside.id = 'aside-chatting';

    // 1열: 네이티브 헤더 (접기, 채팅 타이틀, 우측 툴바 내 설정 버튼)
    const row1Header = document.createElement('div');
    row1Header.className = 'live_chatting_header__row1';

    const foldBtn = document.createElement('button');
    foldBtn.setAttribute('aria-label', '채팅창 접기');
    row1Header.appendChild(foldBtn);

    const titleH2 = document.createElement('h2');
    titleH2.textContent = '채팅';
    row1Header.appendChild(titleH2);

    const tools = document.createElement('div');
    tools.className = 'live_chatting_header_tools__right';
    const settingsBtn = document.createElement('button');
    settingsBtn.setAttribute('aria-label', '채팅 설정');
    settingsBtn.innerHTML = '<svg><path d="dots"/></svg>';
    tools.appendChild(settingsBtn);
    row1Header.appendChild(tools);
    chatAside.appendChild(row1Header);

    // 2열: e스포츠/중계 정보 헤더 (버튼 포함)
    const row2Relay = document.createElement('div');
    row2Relay.className = 'live_chatting_header_relay__match';
    const relayBtn = document.createElement('button');
    relayBtn.textContent = '중계 정보 승리확률';
    row2Relay.appendChild(relayBtn);
    chatAside.appendChild(row2Relay);

    // 3열: 가상 채팅 리스트
    const chatLog = document.createElement('div');
    chatLog.setAttribute('role', 'log');
    chatAside.appendChild(chatLog);

    document.body.appendChild(chatAside);

    // 타이틀 탐색 확인
    expect(findChatTitleElement(chatAside)).toBe(titleH2);

    // findChatHeader() 는 2열(중계 정보)이 아닌 1열 헤더를 반환해야 함
    expect(findChatHeader()).toBe(row1Header);

    mountHeaderButton();

    const btnWrap = document.getElementById('czp-collector-header-btn-wrap');
    expect(btnWrap).not.toBeNull();
    // 2열 중계 정보 헤더 내부에는 들어가지 않음
    expect(row2Relay.contains(btnWrap)).toBe(false);
    // 1열 tools 컨테이너 내부에서 설정 버튼 바로 앞에 위치함
    expect(btnWrap?.parentElement).toBe(tools);
    expect(btnWrap?.nextElementSibling).toBe(settingsBtn);
  });

  it('mounts collector button before dotsBtn when dotsBtn is a direct child of tools container (Pattern 2)', () => {
    const chatAside = document.createElement('aside');
    chatAside.id = 'aside-chatting';

    const header = document.createElement('div');
    header.className = 'live_chatting_header';

    const titleSpan = document.createElement('span');
    titleSpan.textContent = '채팅';
    header.appendChild(titleSpan);

    const toolbar = document.createElement('div');
    toolbar.className = 'toolbar';

    const dotsButton = document.createElement('button');
    dotsButton.setAttribute('title', '더보기');
    dotsButton.innerHTML = '<svg><circle cx="1" cy="1" r="1"/><circle cx="1" cy="5" r="1"/><circle cx="1" cy="9" r="1"/></svg>';
    toolbar.appendChild(dotsButton);
    header.appendChild(toolbar);
    chatAside.appendChild(header);
    document.body.appendChild(chatAside);

    mountHeaderButton();

    const btnWrap = document.getElementById('czp-collector-header-btn-wrap');
    expect(btnWrap).not.toBeNull();
    // toolbar 직계 자식으로 dotsButton 바로 앞에 삽입되어야 함
    expect(btnWrap?.parentElement).toBe(toolbar);
    expect(btnWrap?.nextElementSibling).toBe(dotsButton);
    // toolbar flex 스타일이 적용되어 숨겨지지 않아야 함
    expect(toolbar.style.display).toBe('flex');
    expect(toolbar.style.overflow).toBe('visible');
  });

  it('strictly ignores prediction/betting modal ("승부예측") and prevents infinite button proliferation', () => {
    const chatAside = document.createElement('aside');
    chatAside.id = 'aside-chatting';

    // 승부예측 레이어 팝업 모사 (채팅이 가려지고 승부예측 화면이 열린 상태)
    const predictionLayer = document.createElement('div');
    predictionLayer.className = 'live_chatting_popup_prediction__layer';

    const predHeader = document.createElement('div');
    predHeader.className = 'prediction_header__123';
    const predTitle = document.createElement('h2');
    predTitle.textContent = '승부예측';
    const closeBtn = document.createElement('button');
    closeBtn.setAttribute('aria-label', '닫기');
    closeBtn.textContent = '✕';
    predHeader.appendChild(predTitle);
    predHeader.appendChild(closeBtn);
    predictionLayer.appendChild(predHeader);

    const predBody = document.createElement('div');
    predBody.className = 'prediction_body';
    predBody.textContent = '승부예측 투표 컨텐츠';
    predictionLayer.appendChild(predBody);

    chatAside.appendChild(predictionLayer);
    document.body.appendChild(chatAside);

    // 승부예측 화면일 때는 findChatHeader() 가 null 을 반환해야 함
    expect(findChatHeader()).toBeNull();

    // 100회 연속 호출(타이머 및 reconcile 폭주 시뮬레이션) 시에도 버튼이 전혀 증식하지 않아야 함
    for (let i = 0; i < 100; i++) {
      mountHeaderButton();
    }

    const buttons = document.querySelectorAll('#czp-collector-header-btn-wrap');
    expect(buttons.length).toBe(0);
    expect(predictionLayer.querySelector('#czp-collector-header-btn-wrap')).toBeNull();

    // 이전 버그로 인해 잘못 삽입된 고아 버튼이 존재했더라도 mountHeaderButton() 실행 시 전수 소거되어야 함
    const orphan1 = document.createElement('div');
    orphan1.id = 'czp-collector-header-btn-wrap';
    predictionLayer.appendChild(orphan1);
    const orphan2 = document.createElement('div');
    orphan2.id = 'czp-collector-header-btn-wrap';
    predictionLayer.appendChild(orphan2);

    expect(document.querySelectorAll('#czp-collector-header-btn-wrap').length).toBe(2);
    mountHeaderButton();
    expect(document.querySelectorAll('#czp-collector-header-btn-wrap').length).toBe(0);
  });

  it('collects streamer chats even when stream is offline (no video player element)', () => {
    // 비디오 플레이어(#live_player_layout)가 없는 방종/오프라인 상태 모사
    expect(document.getElementById('live_player_layout')).toBeNull();

    const offlineAside = document.createElement('aside');
    offlineAside.id = 'aside-chatting';

    const header = document.createElement('div');
    header.className = 'live_chatting_header';
    const title = document.createElement('h2');
    title.textContent = '채팅';
    header.appendChild(title);
    offlineAside.appendChild(header);

    const log = document.createElement('div');
    log.setAttribute('role', 'log');
    offlineAside.appendChild(log);
    document.body.appendChild(offlineAside);

    // 오프라인 채팅방에서도 패널 마운트 및 수집 감시자 정상 작동
    mountCollectorPanel();
    expect(getCollectorPanel()).not.toBeNull();

    // 스트리머가 오프라인 채팅창에 남긴 메시지 수집 확인
    const offlineMsg = document.createElement('div');
    offlineMsg.setAttribute('data-czp-chat-item', 'true');
    offlineMsg.setAttribute('data-czp-msg-id', 'offline_streamer_1');
    offlineMsg.setAttribute('data-czp-role', 'streamer');
    offlineMsg.setAttribute('data-czp-nick', '침착맨');
    offlineMsg.innerHTML = '<span class="text">오늘 방송은 8시에 켭니다</span>';

    expect(matchesCollectorFilter(offlineMsg)).toBe(true);

    processChatItemForCollector(offlineMsg);

    const panel = getCollectorPanel();
    const collectedItem = panel?.querySelector('[data-czp-collected-id="offline_streamer_1"]');
    expect(collectedItem).not.toBeNull();
    expect(collectedItem?.textContent).toContain('오늘 방송은 8시에 켭니다');
  });
});
