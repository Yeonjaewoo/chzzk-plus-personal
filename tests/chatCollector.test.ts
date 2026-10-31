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
});
