import { CHZZK_NOTICE_ITEM_LIMIT, CHZZK_NOTICE_PAGE_URL } from '../constants/layout';

export interface ChzzkNotice {
  id: number;
  title: string;
  url: string;
  date: string;
  pinned: boolean;
  isNew: boolean;
}

const NOTICE_HOST = 'notice.naver.com';
const NOTICE_PATH_PREFIX = '/notices/CHZZK/';

/** 공지 API가 돌려준 주소는 신뢰하지 않고, 치지직 공지 호스트의 HTTPS 주소만 허용한다. */
const toSafeNoticeUrl = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== NOTICE_HOST) return null;
    if (!url.pathname.startsWith(NOTICE_PATH_PREFIX)) return null;
    return url.toString();
  } catch {
    return null;
  }
};

export const formatNoticeDate = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}.${match[2]}.${match[3]}` : '';
};

const toNotice = (value: unknown): ChzzkNotice | null => {
  if (!value || typeof value !== 'object') return null;

  const record = value as Record<string, unknown>;
  const id = typeof record.id === 'number' && Number.isFinite(record.id) ? record.id : null;
  const title = typeof record.title === 'string' ? record.title.trim() : '';
  if (id === null || !title) return null;

  const url = toSafeNoticeUrl(record.viewUrl) ?? `${CHZZK_NOTICE_PAGE_URL}/${id}`;

  return {
    id,
    title: title.slice(0, 200),
    url,
    date: formatNoticeDate(record.regDate),
    pinned: record.isPinned === true,
    isNew: record.isNew === true,
  };
};

/** `{ item: [...] }` 응답을 화면에 그릴 수 있는 형태로 정리한다. 형식이 다르면 null. */
export const parseNoticeResponse = (value: unknown): ChzzkNotice[] | null => {
  if (!value || typeof value !== 'object') return null;

  const item = (value as Record<string, unknown>).item;
  if (!Array.isArray(item)) return null;

  return item
    .map(toNotice)
    .filter((notice): notice is ChzzkNotice => notice !== null)
    .slice(0, CHZZK_NOTICE_ITEM_LIMIT);
};
