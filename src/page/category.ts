import { isCategoryPage } from '../utils/page';
import { applyBlockedStreamerFilter } from '../feature/block';

export const editCategoryPage = () => {
  if (!isCategoryPage()) return;
  applyBlockedStreamerFilter('CATEGORY PAGE');
};
