/**
 * マネージャーの声かけを、ボタンを押さなくても自動で用意する。
 *
 * 1. 予定が保存されたら（直されたら）、サーバーの AI に「前もって決めることがあるか」を聞き、答えを予定に付ける
 * 2. 声かけのお知らせを、予定の 7 日前の 10:00 に予約する（締切のお知らせは消さない）
 *
 * AI の無料枠を使い切らないよう、1件ずつ間をあけて聞く。サーバーにつながらなければ、次に予定が変わったときにまた試す。
 */
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { replaceScheduled } from '@/hooks/local-notifications';
import { CHECK_IN_PREFIX, needsCheckInJudgement, planCheckInNotifications, toCheckIn } from '@/lib/check-in';
import { requestCheckIn } from '@/lib/nl-client';
import type { CalendarEvent, EventInput } from '@/lib/types';

const GAP_MS = 1500;
/** 失敗した予定は、この時間がたつまで聞き直さない */
const RETRY_AFTER_MS = 5 * 60 * 1000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function useCheckIns(
  events: CalendarEvent[],
  loaded: boolean,
  updateEvent: (id: string, input: Partial<EventInput>) => void,
) {
  const latest = useRef(events);
  useEffect(() => {
    latest.current = events;
  }, [events]);
  const running = useRef(false);
  const failedAt = useRef(new Map<string, number>());

  // 1. 声かけの判断
  useEffect(() => {
    if (!loaded || running.current) return;
    const todo = () =>
      latest.current.filter(
        (e) => needsCheckInJudgement(e, new Date()) && Date.now() - (failedAt.current.get(e.id) ?? 0) > RETRY_AFTER_MS,
      );
    if (todo().length === 0) return;
    running.current = true;
    (async () => {
      // 近い予定から聞く
      for (let list = todo(); list.length > 0; list = todo()) {
        const event = [...list].sort((a, b) => a.start.localeCompare(b.start))[0];
        try {
          const judgement = await requestCheckIn(event);
          // 聞いている間に予定が直されていたら、その答えは使わない（次の回で聞き直す）
          const current = latest.current.find((e) => e.id === event.id);
          if (current && current.title === event.title && current.start === event.start &&
              current.location === event.location && current.memo === event.memo) {
            updateEvent(event.id, { checkIn: toCheckIn(event, judgement, new Date()) });
          }
        } catch (e) {
          console.warn('声かけの判断ができませんでした', e instanceof Error ? e.message : e);
          failedAt.current.set(event.id, Date.now());
          // サーバーが止まっているときは、ほかの予定も同じなので今回はやめる
          if (e instanceof Error && e.message.includes('つながりません')) break;
        }
        await sleep(GAP_MS);
      }
    })().finally(() => {
      running.current = false;
    });
  }, [events, loaded, updateEvent]);

  // 2. 声かけのお知らせ
  useEffect(() => {
    if (!loaded || Platform.OS === 'web') return;
    const timer = setTimeout(() => {
      const items = planCheckInNotifications(events, new Date()).map((n) => ({
        key: n.key,
        at: n.at,
        title: n.title,
        body: n.body,
        data: { eventId: n.eventId, kind: 'check-in' },
      }));
      replaceScheduled((id) => id.startsWith(CHECK_IN_PREFIX), items, { id: 'check-ins', name: 'マネージャーの声かけ' }).catch(
        (e) => console.warn('声かけのお知らせを予約できませんでした', e),
      );
    }, 1000);
    return () => clearTimeout(timer);
  }, [events, loaded]);
}
