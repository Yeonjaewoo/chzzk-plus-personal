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
  findChatHeader,
  mountHeaderButton,
  mountCollectorPanel,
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
});
