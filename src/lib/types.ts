import type { CheckIn } from './check-in';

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

/**
 * 予定に付いている締切（申込締切・エントリー締切・支払い期限など）。
 * 締切そのものは予定ではないので、カレンダーには載せず、お知らせと「確認」画面で使う。
 */
export type Deadline = {
  id: string;
  /** 何の締切か。例「申込締切」「分担金の支払い」 */
  label: string;
  /** 締切日 "YYYY-MM-DD" */
  date: string;
  /** 締切の時刻 "HH:mm"。書かれていなければなし（その日いっぱい） */
  time?: string;
  /** 申込などを済ませた日時（ISO）。済んだらお知らせを止める */
  doneAt?: string;
};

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
  /** 締切。なければ空か undefined */
  deadlines?: Deadline[];
  /** マネージャーからの声かけ（AI が「前もって決めることがある」と判断した予定だけ） */
  checkIn?: CheckIn;
  createdAt: string;
  updatedAt: string;
};

export type EventInput = Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>;
