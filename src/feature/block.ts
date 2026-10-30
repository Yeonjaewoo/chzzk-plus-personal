import { log, logWarning } from '../utils/log';
import { BLOCKED_STREAMER } from '../constants/storage';
import { findVideoCardList, hasBlockedMarker } from '../utils/videoList';

export const blockSetting = (cardList: Element) => {
  Array.from(cardList.children).forEach(node => {
    if (hasBlockedMarker(node)) {
      node.remove();
    }
  });

  try {
    const observer = new MutationObserver(
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      (mutationList, _observer) => {
        for (const mutation of mutationList) {
          for (const addedNode of mutation.addedNodes as NodeListOf<HTMLElement>) {
            if (hasBlockedMarker(addedNode)) {
              addedNode.remove();
            }
          }
        }
      },
    );

    observer.observe(cardList, {
      childList: true,
      subtree: true,
    });
  } catch (err) {
    logWarning(err);
  }
};

export const applyBlockedStreamerFilter = (pageLabel: string) => {
  chrome.storage.local.get([BLOCKED_STREAMER], res => {
    if (res[BLOCKED_STREAMER]) {
      const cardList = findVideoCardList();

      if (cardList && cardList.id !== 'chzzk-plus-card-list') {
        cardList.id = 'chzzk-plus-card-list';

        blockSetting(cardList);
      }
    }
  });

  log(`${pageLabel} 설정`);
};
