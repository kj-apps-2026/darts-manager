export type CategoryId =
  | 'tournament'
  | 'appearance'
  | 'practice'
  | 'travel'
  | 'work'
  | 'private'
  | 'play'
  | 'event';

/**
 * 予定の確かさ。企画書の「予定・候補・本人確認済み」を、カレンダーとして扱いやすい形にしたもの。
 * - candidate: 候補。日程調整中、出演交渉中、取り込んだが本人がまだ見ていない予定など
 * - planned:   予定。本人が入れた、または決まった予定
 * - done:      確認済み。終わった後に本人が「この通りだった」と確かめた予定
 */
export type EventStatus = 'candidate' | 'planned' | 'done';

export type CalendarEvent = {
  id: string;
  title: string;
  categoryId: CategoryId;
  status: EventStatus;
  allDay: boolean;
  /** ローカル時刻の ISO 形式 (YYYY-MM-DDTHH:mm) */
  start: string;
  /** ローカル時刻の ISO 形式 (YYYY-MM-DDTHH:mm)。start 以降 */
  end: string;
  location?: string;
  memo?: string;
  createdAt: string;
  updatedAt: string;
};

export type EventInput = Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>;
