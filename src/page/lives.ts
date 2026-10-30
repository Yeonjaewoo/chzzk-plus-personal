import { isLiveListPage } from '../utils/page';
import { applyBlockedStreamerFilter } from '../feature/block';

export const editLiveListPage = () => {
  if (!isLiveListPage()) return;
  applyBlockedStreamerFilter('LIVE LIST PAGE');
};
