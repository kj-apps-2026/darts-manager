/** 下のタブの並び（左から）。横にはらうと、この順に隣のタブへ移る */
export const TAB_ORDER = ['index', 'calendar', 'review', 'manager'] as const;

export type TabName = (typeof TAB_ORDER)[number];

/** 画面の場所（expo-router のパス） */
export const TAB_PATHS: Record<TabName, '/' | '/calendar' | '/review' | '/manager'> = {
  index: '/',
  calendar: '/calendar',
  review: '/review',
  manager: '/manager',
};

/** tab から step（+1 = 右隣、-1 = 左隣）だけ動いたタブ。端より先は null */
export function neighborTab(tab: TabName, step: 1 | -1): TabName | null {
  const i = TAB_ORDER.indexOf(tab) + step;
  return i >= 0 && i < TAB_ORDER.length ? TAB_ORDER[i] : null;
}
