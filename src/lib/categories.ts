import type { CategoryId, EventStatus } from './types';

export type Category = {
  id: CategoryId;
  label: string;
  color: string;
};

/** 並び順は追加画面での表示順。ダーツの活動を先に、日常の予定を後に置く。 */
export const Categories: Category[] = [
  { id: 'tournament', label: '大会', color: '#E5484D' },
  { id: 'appearance', label: '店舗出演', color: '#F76B15' },
  { id: 'practice', label: '練習', color: '#30A46C' },
  { id: 'travel', label: '移動・宿泊', color: '#0090FF' },
  { id: 'work', label: '仕事', color: '#16213E' },
  { id: 'private', label: 'プライベート', color: '#8E4EC6' },
  { id: 'play', label: '遊び', color: '#E93D82' },
  { id: 'event', label: '催事', color: '#AD7F58' },
];

const byId = new Map(Categories.map((c) => [c.id, c]));

export function getCategory(id: CategoryId): Category {
  return byId.get(id) ?? Categories[0];
}

export const StatusLabels: Record<EventStatus, string> = {
  candidate: '候補',
  planned: '予定',
  done: '確認済み',
};
