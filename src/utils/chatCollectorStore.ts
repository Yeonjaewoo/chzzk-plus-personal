import { getChannelIDByUrl } from './channel';

export interface CollectedChatRecord {
  id: string;
  channelId: string;
  time: number;
  nickname: string;
  role?: string;
  isDonation?: boolean;
  payAmount?: number;
  html: string;
}

export const COLLECTOR_STORAGE_PREFIX = 'czp_collected_chats_';
export const MAX_COLLECTOR_CAPACITY = 200;

export const getCurrentChannelId = (): string => {
  if (typeof location === 'undefined') return 'unknown';

  const fromUrl = getChannelIDByUrl(location.href);
  if (fromUrl) return fromUrl;

  const match = location.pathname.match(/\/(?:live|channel)\/([a-zA-Z0-9_-]+)/i);
  if (match && match[1]) return match[1];

  return 'unknown';
};

export const getCollectedChats = (channelId: string = getCurrentChannelId()): CollectedChatRecord[] => {
  if (!channelId || channelId === 'unknown' || typeof sessionStorage === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(`${COLLECTOR_STORAGE_PREFIX}${channelId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveCollectedChat = (
  record: CollectedChatRecord,
  channelId: string = getCurrentChannelId(),
): CollectedChatRecord[] => {
  if (!channelId || channelId === 'unknown' || typeof sessionStorage === 'undefined') return [];
  try {
    const current = getCollectedChats(channelId);
    if (current.some(item => item.id === record.id)) {
      return current;
    }
    const updated = [...current, record];
    if (updated.length > MAX_COLLECTOR_CAPACITY) {
      updated.splice(0, updated.length - MAX_COLLECTOR_CAPACITY);
    }
    sessionStorage.setItem(`${COLLECTOR_STORAGE_PREFIX}${channelId}`, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
};

export const clearCollectedChats = (channelId: string = getCurrentChannelId()): void => {
  if (!channelId || channelId === 'unknown' || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(`${COLLECTOR_STORAGE_PREFIX}${channelId}`);
  } catch {
    // ignore
  }
};
