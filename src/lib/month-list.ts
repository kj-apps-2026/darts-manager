/**
 * 予定表（月が縦につながって流れる表示）の並びと高さの計算。
 * 画面の部品から切り離した純粋な関数だけを置き、テストできるようにする。
 */

/** その月の表示に何週（何行）いるか。日曜始まりで、月の 1 日の前は空ける */
export function weeksInMonth(month: Date): number {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return Math.ceil((first.getDay() + days) / 7);
}

/**
 * その月の週ごとの日付。月に属さないマスは null（前後の月の日は出さず、次の月の行で出す）。
 */
export function monthWeeks(month: Date): (Date | null)[][] {
  const y = month.getFullYear();
  const m = month.getMonth();
  const lead = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const rows = weeksInMonth(month);
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: 7 }, (_, c) => {
      const day = r * 7 + c - lead + 1;
      return day >= 1 && day <= days ? new Date(y, m, day) : null;
    }),
  );
}

export type MonthListLayout = {
  /** 並べる月（各月の 1 日） */
  months: Date[];
  /** 各月の上端の位置（先頭からの距離） */
  offsets: number[];
  /** 各月の高さ */
  heights: number[];
  /** center の月が months の何番目か */
  centerIndex: number;
};

/**
 * center の月を中心に、前に before か月・後ろに after か月を並べたときの位置を計算する。
 * 月の高さ = 月名の行（headerHeight）+ 週の数 × 1 週の高さ（rowHeight）。
 */
export function buildMonthList(
  center: Date,
  before: number,
  after: number,
  headerHeight: number,
  rowHeight: number,
): MonthListLayout {
  const months: Date[] = [];
  const offsets: number[] = [];
  const heights: number[] = [];
  let y = 0;
  for (let i = -before; i <= after; i++) {
    const month = new Date(center.getFullYear(), center.getMonth() + i, 1);
    const h = headerHeight + weeksInMonth(month) * rowHeight;
    months.push(month);
    offsets.push(y);
    heights.push(h);
    y += h;
  }
  return { months, offsets, heights, centerIndex: before };
}

/** 位置 y にある月の番号（offsets は小さい順）。範囲の外なら端の月 */
export function monthIndexAt(offsets: number[], y: number): number {
  let lo = 0;
  let hi = offsets.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (offsets[mid] <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** layout の中で、date の月が何番目か。なければ -1 */
export function monthIndexOf(layout: MonthListLayout, date: Date): number {
  return layout.months.findIndex(
    (m) => m.getFullYear() === date.getFullYear() && m.getMonth() === date.getMonth(),
  );
}
