/**
 * FANaries のホーム画面ウィジェット（iPhone の小・中サイズ）。
 *
 * 'widget' と書いた関数は、アプリとは別の小さな実行環境（ウィジェット拡張）で動く。
 * そのため、この関数の外にある定数や関数は使えない（色や文言はすべて関数の中に置く）。
 * 中身（日付・件数・天気など）はアプリが src/lib/widget-model.ts で作って渡す。
 *
 * 時刻は、その日の 0:00 から数える SwiftUI のタイマー表示で出す。
 * ウィジェットの描き直しを待たずに OS が毎秒進めるので、古い時刻が残らない（秒まで出る）。
 */
import { HStack, Link, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  offset,
  opacity,
  padding,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetProps } from '@/lib/widget-model';

const AriesWidget = (props: WidgetProps, environment: WidgetEnvironment) => {
  'widget';
  // ブランド色（assets/brand/fanaries/01_brand/brand_colors.json）と、天気の背景（brand_tokens.json の参照値）
  const INK = '#25443D'; // Deep Pine
  const MUTED = '#52665D'; // Muted
  const CORAL = '#78372F'; // Deep Terracotta（急ぎ・ブランドの印）
  const SOFT_BLUE = '#F2B49F'; // Pink（落ち着いた印）
  const SKY: Record<string, [string, string]> = {
    clear: ['#F5FBFE', '#F9E7BD'],
    partlyCloudy: ['#F6FBFE', '#CCE6F4'],
    cloudy: ['#F5F8FA', '#D7E1EB'],
    rain: ['#EEF6FA', '#C7D9E9'],
    snow: ['#F8FCFF', '#DBEAF3'],
    thunder: ['#EEF3F9', '#C5D3E8'],
    unknown: ['#FFFFFF', '#F0F5F7'],
  };

  const ready = !!props && props.v === 1 && props.dayStartMs > 0;
  const weather = ready ? props.weather : null;
  const sky = SKY[weather?.key ?? 'unknown'] ?? SKY.unknown;
  const isMedium = environment.widgetFamily === 'systemMedium';
  const count = (n: number | null | undefined) => (typeof n === 'number' ? String(n) : '—');
  const items = ready ? props.items : [];
  const total = ready ? props.attentionCount : null;
  const urls = ready
    ? props.urls
    : {
        today: 'dartsmanager://',
        review: 'dartsmanager://review',
        manager: 'dartsmanager://manager',
      };

  const bg = containerBackground(
    {
      type: 'linearGradient',
      colors: isMedium ? [sky[0], sky[1], '#F9FCFD', '#FFFFFF'] : [sky[0], sky[1]],
      startPoint: { x: 0, y: 0 },
      endPoint: isMedium ? { x: 1, y: 0 } : { x: 1, y: 1 },
    },
    'widget',
  );

  // 大きな天気の絵（背景）。取れていないときは出さない
  const backdrop =
    weather && weather.symbol ? (
      <Text
        modifiers={[font({ size: isMedium ? 104 : 96 }), opacity(0.55), offset({ x: isMedium ? -150 : 18, y: -26 })]}>
        {weather.symbol}
      </Text>
    ) : null;

  const dateText = ready ? (
    <HStack spacing={3}>
      <Text modifiers={[font({ size: 9 }), foregroundStyle(CORAL)]}>✦</Text>
      <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(INK), lineLimit(1)]}>
        {props.dateLabel}
      </Text>
    </HStack>
  ) : (
    <Text
      date={environment.date ?? new Date()}
      dateStyle="date"
      modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(INK)]}
    />
  );

  // 時刻：その日の 0:00 から数えるタイマー（OS が進めるので、描き直しがなくても正しい）
  const base = environment.date ?? new Date();
  const dayStart = ready ? new Date(props.dayStartMs) : new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const dayEnd = ready ? new Date(props.dayEndMs) : new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1);
  const clock = (
    <Text
      timerInterval={{ lower: dayStart, upper: dayEnd }}
      countsDown={false}
      modifiers={[
        font({ size: 20, weight: 'bold' }),
        monospacedDigit(),
        foregroundStyle(INK),
        lineLimit(1),
        minimumScaleFactor(0.6),
      ]}
    />
  );

  const temp = (
    <VStack alignment="trailing" spacing={0}>
      <Text
        modifiers={[
          font({ size: 28, weight: 'bold' }),
          monospacedDigit(),
          foregroundStyle(INK),
          lineLimit(1),
          minimumScaleFactor(0.6),
        ]}>
        {weather ? weather.temp : '—'}
      </Text>
      <Text
        modifiers={[
          font({ size: 10, weight: 'semibold' }),
          foregroundStyle(MUTED),
          lineLimit(1),
          minimumScaleFactor(0.7),
        ]}>
        {weather ? weather.label : '天気未取得'}
      </Text>
      {isMedium && weather && weather.rain ? (
        <Text modifiers={[font({ size: 10 }), foregroundStyle(MUTED)]}>{weather.rain}</Text>
      ) : null}
    </VStack>
  );

  const taskCard = (index: number) => {
    const it = items[index];
    // 予定がまだ読み込めていない：0件・確認事項なしとは言わない
    if (!ready || typeof total !== 'number') {
      return (
        <VStack
          alignment="leading"
          spacing={2}
          modifiers={[
            frame({ maxWidth: 1000, alignment: 'leading' }),
            padding({ all: 7 }),
            background('#F1F8FA'),
            cornerRadius(12),
          ]}>
          <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(INK)]}>アプリを開くと表示されます</Text>
        </VStack>
      );
    }
    if (!it) {
      if (index > 0) return null;
      return (
        <VStack
          alignment="leading"
          spacing={2}
          modifiers={[
            frame({ maxWidth: 1000, alignment: 'leading' }),
            padding({ all: 7 }),
            background('#F1F8FA'),
            cornerRadius(12),
          ]}>
          <Text modifiers={[font({ size: 10, weight: 'bold' }), foregroundStyle(SOFT_BLUE)]}>● 確認事項なし</Text>
          <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(INK)]}>今日も余裕をもって</Text>
        </VStack>
      );
    }
    const urgent = index === 0;
    const more = !isMedium && typeof total === 'number' && total > 1 ? `ほか${total - 1}件` : '';
    const footer = [it.time, more].filter((s) => !!s).join(' ／ ');
    return (
      <VStack
        alignment="leading"
        spacing={2}
        modifiers={[
          frame({ maxWidth: 1000, alignment: 'leading' }),
          padding({ horizontal: 8, vertical: 6 }),
          background(urgent ? '#FFF7F4' : '#F1F8FA'),
          cornerRadius(12),
        ]}>
        <HStack spacing={4}>
          <Text modifiers={[font({ size: 10, weight: 'bold' }), foregroundStyle(urgent ? CORAL : SOFT_BLUE)]}>●</Text>
          <Text modifiers={[font({ size: 10, weight: 'bold' }), foregroundStyle(INK), lineLimit(1)]}>
            {isMedium && it.time ? `${it.label}　${it.time}` : it.label}
          </Text>
          <Spacer />
          {!isMedium && footer ? (
            <Text modifiers={[font({ size: 9 }), foregroundStyle(MUTED), lineLimit(1)]}>{footer}</Text>
          ) : null}
        </HStack>
        <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(INK), lineLimit(2)]}>{it.title}</Text>
      </VStack>
    );
  };

  if (!isMedium) {
    // 小サイズ：タップすると最優先の項目の画面（なければ「今日」）
    const target = items[0] ? items[0].url : urls.today;
    return (
      <ZStack alignment="topTrailing" modifiers={[bg, widgetURL(target)]}>
        {backdrop}
        <VStack alignment="leading" spacing={5}>
          <HStack alignment="top" spacing={4}>
            <VStack alignment="leading" spacing={1}>
              {dateText}
              {clock}
            </VStack>
            <Spacer />
            {temp}
          </HStack>
          <HStack
            spacing={6}
            modifiers={[padding({ horizontal: 6, vertical: 3 }), background('#FFFFFFE0'), cornerRadius(9)]}>
            <Text modifiers={[font({ size: 10, weight: 'semibold' }), foregroundStyle(INK), lineLimit(1)]}>
              予定 {count(ready ? props.eventCount : null)}件
            </Text>
            <Text modifiers={[font({ size: 10, weight: 'semibold' }), foregroundStyle(INK), lineLimit(1)]}>
              要確認 {count(total)}件
            </Text>
          </HStack>
          <Spacer />
          {taskCard(0)}
        </VStack>
      </ZStack>
    );
  }

  // 中サイズ：左は日時・天気・件数（タップで「今日」）、右は確認すべきこと（タップでその画面）
  const moreMedium = typeof total === 'number' && total > 2 ? `ほか${total - 2}件` : '';
  return (
    <ZStack alignment="topLeading" modifiers={[bg]}>
      {backdrop}
      <HStack alignment="top" spacing={10}>
        <Link destination={urls.today}>
          <VStack alignment="leading" spacing={4} modifiers={[frame({ width: 140, alignment: 'leading' })]}>
            <HStack alignment="top" spacing={2}>
              <VStack alignment="leading" spacing={1}>
                {dateText}
                {clock}
              </VStack>
              <Spacer />
              {temp}
            </HStack>
            <Spacer />
            <HStack>
              <Text modifiers={[font({ size: 12 }), foregroundStyle(INK)]}>今日の予定</Text>
              <Spacer />
              <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(INK)]}>
                {count(ready ? props.eventCount : null)}件
              </Text>
            </HStack>
            <HStack>
              <Text modifiers={[font({ size: 12 }), foregroundStyle(INK)]}>要確認</Text>
              <Spacer />
              <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(INK)]}>{count(total)}件</Text>
            </HStack>
            <HStack spacing={3}>
              <Text modifiers={[font({ size: 9 }), foregroundStyle(CORAL)]}>✦</Text>
              <Text modifiers={[font({ size: 9, weight: 'bold' }), foregroundStyle(INK)]}>FANaries</Text>
              {weather && weather.status === 'available' ? (
                <Text modifiers={[font({ size: 7 }), foregroundStyle(MUTED)]}>天気 Open-Meteo</Text>
              ) : null}
            </HStack>
          </VStack>
        </Link>
        <VStack alignment="leading" spacing={5}>
          <HStack>
            <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(INK)]}>確認すべきこと</Text>
            <Spacer />
            <Text modifiers={[font({ size: 10, weight: 'semibold' }), foregroundStyle(MUTED)]}>{moreMedium}</Text>
          </HStack>
          {items[0] ? <Link destination={items[0].url}>{taskCard(0) ?? <Spacer />}</Link> : taskCard(0)}
          {items[1] ? <Link destination={items[1].url}>{taskCard(1) ?? <Spacer />}</Link> : null}
          <Spacer />
        </VStack>
      </HStack>
    </ZStack>
  );
};

export default createWidget('AriesWidget', AriesWidget);
