import { afterEach, describe, expect, it, vi } from 'vitest';

import { FOLLOWING_OFFLINE_ATTR, applyFollowingListOptions } from '../src/feature/followingList';
import { isFollowingItemLive } from '../src/utils/sidebar';

const liveId = 'a'.repeat(32);
const offlineId = 'b'.repeat(32);
const offlineId2 = 'c'.repeat(32);

const addSidebar = () => {
  const sidebar = document.createElement('aside');
  sidebar.id = 'sidebar';
  sidebar.innerHTML = `
    <nav>
      <h2>팔로잉</h2>
      <ul>
        <li data-test="live"><a href="/live/${liveId}"><span>LIVE</span></a></li>
        <li data-test="offline"><a href="/channel/${offlineId}">offline</a></li>
        <li data-test="offline2"><a href="/${offlineId2}">offline2</a></li>
      </ul>
      <button aria-label="더보기" aria-expanded="false"></button>
    </nav>`;
  document.body.append(sidebar);

  const more = sidebar.querySelector<HTMLButtonElement>('button')!;
  const click = vi.fn(() => more.setAttribute('aria-expanded', 'true'));
  more.addEventListener('click', click);

  return { sidebar, more, click };
};

const item = (sidebar: HTMLElement, name: string) => sidebar.querySelector<HTMLElement>(`[data-test="${name}"]`);

afterEach(() => {
  document.body.replaceChildren();
  document.getElementById('czp-following-style')?.remove();
});

describe('팔로잉 목록 자동 펼치기', () => {
  it('clicks 더보기 once and does not click it again', () => {
    const { click, more } = addSidebar();

    applyFollowingListOptions({ autoExpand: true, hideOffline: false });
    expect(click).toHaveBeenCalledTimes(1);
    expect(more.getAttribute('aria-expanded')).toBe('true');

    applyFollowingListOptions({ autoExpand: true, hideOffline: false });
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('does not expand when the option is off', () => {
    const { click } = addSidebar();

    applyFollowingListOptions({ autoExpand: false, hideOffline: false });
    expect(click).not.toHaveBeenCalled();
  });

  it('expands again after the sidebar is rebuilt', () => {
    const first = addSidebar();
    applyFollowingListOptions({ autoExpand: true, hideOffline: false });
    expect(first.click).toHaveBeenCalledTimes(1);

    first.sidebar.remove();
    const second = addSidebar();
    applyFollowingListOptions({ autoExpand: true, hideOffline: false });
    expect(second.click).toHaveBeenCalledTimes(1);
  });
});

describe('오프라인 채널 숨기기', () => {
  it('marks only offline channel items and injects the hide style', () => {
    const { sidebar } = addSidebar();

    applyFollowingListOptions({ autoExpand: false, hideOffline: true });

    expect(item(sidebar, 'live')!.hasAttribute(FOLLOWING_OFFLINE_ATTR)).toBe(false);
    expect(item(sidebar, 'offline')!.getAttribute(FOLLOWING_OFFLINE_ATTR)).toBe('true');
    expect(item(sidebar, 'offline2')!.getAttribute(FOLLOWING_OFFLINE_ATTR)).toBe('true');
    expect(document.getElementById('czp-following-style')?.textContent).toContain(FOLLOWING_OFFLINE_ATTR);
  });

  it('removes the markers when hiding is turned off', () => {
    const { sidebar } = addSidebar();
    applyFollowingListOptions({ autoExpand: false, hideOffline: true });
    expect(item(sidebar, 'offline')!.hasAttribute(FOLLOWING_OFFLINE_ATTR)).toBe(true);

    applyFollowingListOptions({ autoExpand: false, hideOffline: false });
    expect(item(sidebar, 'offline')!.hasAttribute(FOLLOWING_OFFLINE_ATTR)).toBe(false);
    expect(item(sidebar, 'offline2')!.hasAttribute(FOLLOWING_OFFLINE_ATTR)).toBe(false);
  });

  it('leaves non-channel list items alone', () => {
    const { sidebar } = addSidebar();
    const extra = document.createElement('li');
    extra.innerHTML = '<button>설정</button>';
    sidebar.querySelector('ul')!.append(extra);

    applyFollowingListOptions({ autoExpand: false, hideOffline: true });
    expect(extra.hasAttribute(FOLLOWING_OFFLINE_ATTR)).toBe(false);
  });
});

describe('isFollowingItemLive', () => {
  const makeItem = (html: string) => {
    const li = document.createElement('li');
    li.innerHTML = html;
    return li;
  };

  it('treats live links as live', () => {
    expect(isFollowingItemLive(makeItem(`<a href="/live/${liveId}"></a>`))).toBe(true);
  });

  it('treats channel links without live markers as offline', () => {
    expect(isFollowingItemLive(makeItem(`<a href="/channel/${offlineId}"></a>`))).toBe(false);
    expect(isFollowingItemLive(makeItem(`<a href="/${offlineId}"></a>`))).toBe(false);
  });

  it('detects the live class and LIVE text fallbacks', () => {
    expect(isFollowingItemLive(makeItem(`<a href="/channel/${offlineId}"></a><i class="_is_live_x"></i>`))).toBe(true);
    expect(isFollowingItemLive(makeItem(`<a href="/channel/${offlineId}"></a><span>LIVE</span>`))).toBe(true);
  });
});
