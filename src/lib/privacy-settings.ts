/**
 * 年齢の区分と、プライバシーの設定（関心の分析・関心に合わせた広告）の決まり。
 * 外部ライブラリを使わないので、node:test でそのまま試せる。端末への保存は src/hooks/use-privacy-settings.ts。
 */

/**
 * 同意画面で選んだ年齢の区分。18歳未満は Gemini API の規約で使えないため、
 * サーバーはこれを見て AI を切り替える（18歳未満は必ず Claude と子ども向けの決まり）。
 */
export const AGE_GROUP_KEY = 'fanaries.ageGroup';
export type AgeGroup = 'adult' | 'minor';

/** 「関心の分析と、関心に合わせた広告」の設定。'off' のときは使わない */
export const PERSONALIZATION_KEY = 'fanaries.personalization';
export type PersonalizationPref = 'on' | 'off';

/**
 * サーバーに伝える年齢の区分。保存がない・読めないときは、安全のため 18歳未満として扱う。
 */
export function toAudience(saved: string | null | undefined): AgeGroup {
  return saved === 'adult' ? 'adult' : 'minor';
}

/**
 * 関心の分析と、関心に合わせた広告をしてよいか。
 * プライバシーポリシー 8. のとおり、18歳未満にはしない。大人は、設定でオフにしていなければする。
 * 広告や分析の仕組みを足すときは、必ずこれを見てから動かす。
 */
export function personalizationAllowed(ageGroup: string | null | undefined, pref: string | null | undefined): boolean {
  return toAudience(ageGroup) === 'adult' && pref !== 'off';
}
