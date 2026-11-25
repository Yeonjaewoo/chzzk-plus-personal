import type { MultiviewGridSize, MultiviewSubQuality } from '../constants/storage';
import { getChannelIDByUrl } from './channel';
import type { LiveSearchChannel } from './stream';

export interface MultiviewSlotCoord {
  index: number;
  col: number;
  row: number;
  leftPct: number;
  topPct: number;
  sizePct: number;
  isBottomRow: boolean;
}

/**
 * 메인 1 + 서브 N(L자 배치) 격자의 서브 슬롯 좌표를 계산한다.
 * - gridSize=2 → 1+3 (서브 3칸)
 * - gridSize=3 → 1+5 (서브 5칸)
 * - gridSize=4 → 1+7 (서브 7칸)
 */
export const computeMultiviewSlots = (gridSize: MultiviewGridSize): MultiviewSlotCoord[] => {
  const slots: MultiviewSlotCoord[] = [];
  const sizePct = 100 / gridSize;

  // 우측 열: col = gridSize - 1, row = 0 .. gridSize - 2
  for (let row = 0; row < gridSize - 1; row += 1) {
    const col = gridSize - 1;
    slots.push({
      index: slots.length,
      col,
      row,
      leftPct: (100 * col) / gridSize,
      topPct: (100 * row) / gridSize,
      sizePct,
      isBottomRow: false,
    });
  }

  // 하단 행: row = gridSize - 1, col = 0 .. gridSize - 1
  for (let col = 0; col < gridSize; col += 1) {
    const row = gridSize - 1;
    slots.push({
      index: slots.length,
      col,
      row,
      leftPct: (100 * col) / gridSize,
      topPct: (100 * row) / gridSize,
      sizePct,
      isBottomRow: true,
    });
  }

  return slots;
};

/**
 * 서브 화면의 현재 크기 또는 사용자 지정 화질에 맞는 HLS 레벨 인덱스를 고른다.
 */
export const pickSubHlsLevel = (
  levels: ReadonlyArray<{ height?: number }>,
  mode: MultiviewSubQuality,
  renderedHeightPx: number,
): number => {
  if (!levels || levels.length === 0) return -1;

  const indexed = levels
    .map((level, index) => ({ index, height: typeof level.height === 'number' ? level.height : 0 }))
    .filter(item => item.height > 0);

  if (indexed.length === 0) return 0;

  const sortedAsc = [...indexed].sort((a, b) => a.height - b.height);

  if (mode === 'auto') {
    const target = Math.min(480, Math.max(360, Math.round(renderedHeightPx || 360)));
    const withinCap = sortedAsc.filter(item => item.height <= 480);
    const aboveTarget = withinCap.find(item => item.height >= target);
    if (aboveTarget) return aboveTarget.index;
    if (withinCap.length > 0) return withinCap[withinCap.length - 1].index;
    return sortedAsc[0].index;
  }

  const targetHeight = Number(mode);
  const exactOrBelow = sortedAsc.filter(item => item.height <= targetHeight);
  if (exactOrBelow.length > 0) return exactOrBelow[exactOrBelow.length - 1].index;
  return sortedAsc[0].index;
};

/**
 * 현재 좌측 사이드바(#sidebar)에 표시된 생방송 중 채널 목록을 중복 없이 읽는다.
 */
export const readSidebarLiveChannels = (excludeIds: ReadonlySet<string>): LiveSearchChannel[] => {
  const sidebar = document.querySelector('#sidebar');
  if (!sidebar) return [];

  const seen = new Set<string>();
  const results: LiveSearchChannel[] = [];

  for (const anchor of Array.from(sidebar.querySelectorAll<HTMLAnchorElement>('a[href^="/live/"]'))) {
    const href = anchor.getAttribute('href') ?? '';
    const channelId = getChannelIDByUrl(href).toLowerCase();
    if (!channelId || excludeIds.has(channelId) || seen.has(channelId)) continue;
    seen.add(channelId);

    const nameEl = anchor.querySelector<HTMLElement>('[class*="_name_"], [class*="_text_"], strong, span');
    const channelName = (nameEl?.textContent || anchor.textContent || '').replace(/\s+/g, ' ').trim();
    const channelImageUrl = anchor.querySelector<HTMLImageElement>('img')?.getAttribute('src') ?? '';

    if (channelName) {
      results.push({ channelId, channelName, channelImageUrl });
    }
  }

  return results;
};
