# React Native / Expo adapter

For apps built with `react-native` (bare or Expo, including Expo Router). The core rules are written for the web; this file maps them to native. Units are **dp** (Android) / **pt** (iOS), not px. Measure with [`scripts/rn-gates.mjs`](../gates.md#react-native-android) and screenshots instead of the headless-Chrome script.

## Tokens
- Source: the project's theme module (colors, spacing, radius, type scale) used through `StyleSheet.create`, a theme hook, or the styling library in use (NativeWind/Tamagui/Unistyles; follow it). Look up values there before writing a literal.
- Keep the 4-based scale (4, 8, 12, 16, 20, 24, 32, 48). Derived colors (tints, borders, scrims) come from a function of the base palette (`alpha(primary, 0.12)`), so every theme, including a light one, stays consistent.
- Dark/light: `useColorScheme()` or the app's own theme setting; set `StatusBar` style per theme and give the root view a background (no white flash on navigation).
- Shadows differ by platform: `elevation` on Android, `shadowColor/Offset/Opacity/Radius` on iOS (or `boxShadow` on New Architecture). Keep one elevation scale for both.

## Layout
- Flexbox defaults to `column` and `alignItems: 'stretch'`. A `Text` in a row needs `flexShrink: 1` (and the row child `minWidth: 0`) or it overflows instead of wrapping.
- Measure, don't guess: size large elements (counters, hero images) from the space actually available (`onLayout` of the container minus its siblings), not from fixed screen ratios. Check 320 dp wide, a short screen (≈ 533 dp tall), a standard phone and a tablet.
- Safe areas: `react-native-safe-area-context` (`SafeAreaView edges` / `useSafeAreaInsets`) for notches, the home indicator and Android edge-to-edge; never hard-code status bar heights.
- Keyboards: `KeyboardAvoidingView behavior="padding"` on iOS, the window's `adjustResize` on Android; `keyboardShouldPersistTaps="handled"` on scroll views with inputs.
- Lists: `FlatList`/`FlashList` with a stable `keyExtractor` (never the index), `ListEmptyComponent` for the empty state, and the search field inside `ListHeaderComponent` as an element (not a component) so it keeps focus while results change.

## Text and font scaling
- Text follows the system font size. Cap it per role instead of turning it off: `maxFontSizeMultiplier` ≈ 1.35 for text, ≈ 1.2 for compact controls (tabs, segmented buttons, chips). Use `allowFontScaling={false}` only for numbers sized from the layout (a counter that already fills its box).
- Check at font scale 1.0, 1.3 and 2.0 (`adb shell settings put system font_scale 2.0`; iOS: Larger Text). Nothing may overlap or be cut; text may wrap, controls may grow.
- `numberOfLines` + ellipsis for names; keep a number and its unit together with a no-break space (`33\u00A0times`).
- `adjustsFontSizeToFit` is a last resort: Android ignores it in some layouts and mis-measures shaped scripts (Arabic showed only its first word). Prefer a length-based size plus two lines.

### Android measurement pitfalls (seen in production)
| Symptom | Cause | Fix |
|---|---|---|
| Bold digits wrap or overlap the next text ("%10 / 0", "0 day115") | `fontVariant: ['tabular-nums']` makes Android measure bold Roboto too narrow; Roboto's digits are already tabular | Apply `tabular-nums` on iOS only (`Platform.OS === 'ios'`) |
| A short name wraps for no reason ("يا / رحمن"), or a long phrase loses its second line | A shrink-to-fit `Text` (parent `alignItems: 'center'` or `maxWidth: '38%'`) is measured a little narrower than it is drawn, especially bold or fallback-font text | Give the text a definite width: `alignSelf: 'stretch'` + `textAlign: 'center'`, or a fixed `width` column |
| Arabic letters disconnect or lines wrap early | `letterSpacing` on cursive scripts | `letterSpacing: 0` whenever the text (or the UI language) is Arabic, Persian, Urdu… |
| Different Arabic glyphs per device | system fallback fonts | Bundle a font (e.g. Noto Naskh Arabic via `expo-font`) |

## Right-to-left
- Use logical properties: `marginStart/End`, `paddingStart/End`, `start/end`, `borderStartWidth`. `left/right` stay physical when the direction is set with the `direction` style.
- Two ways to flip: `I18nManager.forceRTL` (needs an app restart) or `direction: 'rtl'` on the root view (instant). With the style approach, apply it to every `Modal` root too (modals render outside the root view), and set the native side to LTR so the two don't stack (`expo-localization` plugin `supportsRTL: false`).
- Mirror what reads in a direction: chevrons (`ChevronLeft` in RTL), sliding indicators computed with `translateX` (use `count − 1 − index`), swipe directions, step arrows (← in RTL). Don't mirror media controls, clocks or digits.
- Digit rows built from separate views (LCD digits, rolling counters) need `direction: 'ltr'`.
- Bidi: "33 / 100", "+5", "8 / 22" get reordered inside RTL paragraphs; wrap them in LTR isolates (U+2066 … U+2069), or phrase them with words ("33 of 100").

## States
| State | React Native equivalent | Note |
|---|---|---|
| Pressed | `Pressable` `style={({ pressed }) => …}`, `android_ripple` | Feedback within 100 ms: a tint or `scale(0.97)` on the UI thread |
| Focus | Hardware keyboard / switch access / Android TV: `focusable`, default focus ring | Touch-first apps still need a visible focus when a keyboard is attached; check if the app supports it |
| Disabled | `disabled` + `accessibilityState={{ disabled: true }}` + 40% opacity | Say why when it isn't obvious |
| Loading | Skeleton at real size; `ActivityIndicator` only for short waits | `accessibilityState={{ busy: true }}`; avoid layout jumps when data arrives |
| Error | Message below the field + `accessibilityLiveRegion="polite"` (Android) / `AccessibilityInfo.announceForAccessibility` | Keep the user's input |
| Selected | `accessibilityState={{ selected }}` (tabs, chips) or `{ checked }` (radio, switch) | Color + a marker |
| Empty | `ListEmptyComponent`: icon + one sentence + one action | "Nothing yet" ≠ "nothing matches" |
| Success | Short toast/banner announced with a live region; haptic `success` | |

## Accessibility
- Every control: `accessibilityRole` (`button`, `switch`, `radio`, `tab`, `header`, `link`, `adjustable`), an `accessibilityLabel` when there's no visible text, `accessibilityHint` for non-obvious results, `accessibilityState`, `accessibilityValue` for counters and sliders.
- Targets: 48×48 dp on Android, 44×44 pt on iOS. `hitSlop` widens the touch area of a small icon but not its layout; prefer real padding for primary controls.
- Group a row into one stop (`accessible` on the container) and hide duplicated children (`importantForAccessibility="no-hide-descendants"` / `accessibilityElementsHidden`), e.g. a settings row whose `Switch` repeats the row's label.
- Drag-to-reorder needs an alternative: `accessibilityActions` (move up / move down / remove) with `onAccessibilityAction`.
- Decorative views (patterns, glows, illustrations): `pointerEvents="none"` and hidden from accessibility.
- Contrast rules are the same as the web (4.5:1, 3:1 for large text and control borders); check every theme, including the light one.

## Motion
- Reanimated on the UI thread for anything that follows a gesture or runs while the user taps; animate `transform` and `opacity`. Durations and easing follow [rules.md](../rules.md#motion).
- `useReducedMotion()` (Reanimated) or `AccessibilityInfo.isReduceMotionEnabled`: skip slides/scales, keep short fades; layout animations (`entering`/`exiting`) become `undefined`.
- Don't remount to replay an animation unless that's the intent (re-keying a view resets its state).
- Haptics: one strength per kind of event (selection on change, success on completion, warning on reset); respect the app's off switch. Sounds respect the silent switch (`expo-audio` `playsInSilentMode: false`, mix with others).

## Modals and sheets
- `Modal` needs `onRequestClose` (Android back). Dismiss on scrim tap except during a running action (e.g. a payment).
- iOS can't present a modal while another one is closing: open the second in the first one's `onDismiss`.
- Bottom sheets: a grabber, a header with a close button (accessible name), content in a `ScrollView` capped at ~80–85% of the screen height.
- Confirm destructive actions with `Alert.alert` (cancel first, destructive style on the action).

## Evidence
- Screenshots: `adb exec-out screencap -p > shot.png` (Android), `xcrun simctl io booted screenshot shot.png` (iOS simulator). Cover the configurations above: small and large screens, font scale 2.0, the light theme, an RTL language when the app is localized.
- Store-sized captures: `adb shell wm size 1080x1920` (reset with `wm size reset`).
- [`scripts/rn-gates.mjs`](../gates.md#react-native-android) measures the current Android screen; run it per screen and state, and with `--font-scales 1,2`.
- Fast refresh only works while the bundler watches files; when a change doesn't show up, restart the bundler before debugging the code.
