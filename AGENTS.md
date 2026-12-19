This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## This project

- FANaries (app name; the AI manager inside it is FAN; repo name darts-manager): a calendar app for pro darts players (all plans: darts activities and daily life). UI text is Japanese.
- Events are stored on the device via AsyncStorage (`src/lib/event-store.tsx`). Keep the store interface when adding sync.
- Pure logic lives in `src/lib/` and is tested with `npm test` (node:test + tsx). Run `npm run typecheck`, `npm run lint` and `npm test` before finishing.
- Home Screen widget (iOS, `expo-widgets`): layout in `src/widgets/aries-widget.tsx` (runs in the widget runtime: no imports or outer constants inside the `'widget'` function), data from `src/lib/widget-model.ts`, synced by `src/hooks/use-home-widget.ts`. Not available in Expo Go; the hook does nothing there. See `docs/home-widget.md`.
- Text inputs and the keyboard (app-wide rule): a scrolling screen with text inputs uses `KeyboardScrollView` (`src/components/keyboard-scroll-view.tsx`) instead of `ScrollView`. When the keyboard appears or changes, it scrolls once so the focused field's bottom sits `KeyboardClearance` (about 2.5 lines, `src/constants/theme.ts`) above the keyboard. Don't use `automaticallyAdjustKeyboardInsets` with it (that adds a second, separate scroll).
- Brand assets: FANaries originals in `assets/brand/fanaries/` (do not redraw or recolor). Colors: `assets/brand/fanaries/01_brand/brand_colors.json`.
- Ad slots (広告枠): rules and house ads in `src/lib/ads.ts`, UI in `src/components/ad-slot.tsx` (`<AdSlot slot=… />`), images/videos in `src/components/ad-images.ts` + `assets/ads/`. Slots use AdMob standard sizes so real ads can drop in (KJ, 2026-12-19): `calendar-top` = banner 320×50 under the 予定表 month header (× closes it until relaunch), `today-bottom` and `review-bottom` = medium rectangle 300×250 at the end of 今日 and 確認 (plays muted promo videos; the two show different house ads). A 320×100 large-banner shape is also available. `manager-top` = banner 320×50 at the top of FAN (replaces the old title). No ads in the middle of event lists, inside the chat, on input screens or the widget. Ads are always labeled "PR". Until real ads, slots show prodartsmap.jp and dartrip.app. To switch to AdMob or direct ads, change only `AdSlot`'s contents.
- FAN chat input mirrors the Claude app composer (`src/components/chat-composer.tsx`): rounded box, attachment chips and text on top, ＋ bottom-left (sheet: カメラ / 写真 / ファイル, plus 予定を追加), mic and round ↑ send bottom-right. Attachments (photos, PDF, text; rules in `src/lib/attachments.ts`) are sent as Base64 with the message to `POST /chat` and passed to the AI; only their name/type/uri are kept in chat history. Voice input works in Expo Go: `expo-audio` records (16 kHz mono WAV on iOS), `POST /transcribe` turns it into text with Gemini (always Gemini, even when LLM_PROVIDER=claude), and the text goes into the input for the user to check before sending. Under-18 users get no mic button and the server refuses /transcribe for them (Gemini's terms).
- AI provider (`server/llm.ts`): every app request sends `audience` ('adult' | 'minor', from `fanaries.ageGroup`; missing = minor). Minors always use Claude with `MINOR_SAFETY_PROMPT` appended, never Gemini. Claude models: `light` tier (parse, check-in, assist, lookup) = Claude Haiku 5.5, `smart` tier (FAN chat, documents) = Claude Sonnet 5.5; override with `LLM_MODEL_LIGHT` / `LLM_MODEL_SMART`.
- Interest analysis / personalized ads: check `personalizationAllowed()` (`src/lib/privacy-settings.ts`) before adding any of it; the switch is on the account screen and minors are always off.
- Account deletion request page for Google Play: `docs/account-deletion/index.html` (GitHub Pages, URL in `ACCOUNT_DELETION_URL`).
