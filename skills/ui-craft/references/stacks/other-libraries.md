# Other libraries: Ant Design, Chakra UI, Mantine, styled-components / Emotion

For a library not listed here, answer the same four questions:
1. Where do tokens live (theme object, CSS variables)?
2. How are focus / selected / disabled states marked (classes, `data-*` or `aria-*`)?
3. Which components provide skeletons, progress and notifications?
4. How are styles injected in Next.js (Pages `_document`, App Router registry)?

Verify behavior you're unsure about with the measurement script or screenshots; don't assume the library defaults are accessible.

## Ant Design (v5)
- Tokens: `ConfigProvider theme={{ token: { colorPrimary, borderRadius, fontSize }, components: { Button: { … } } }}`. For internal tools, `theme.compactAlgorithm` fits the density rule. Changing the theme is a global setting, ask.
- The static `message` / `notification` / `Modal.confirm` calls don't read the theme context; use `<App>` + `App.useApp()`.
- States: `Skeleton` at real sizes; `Button loading` shows a spinner, so make its text "Saving…"; `Form.Item` `validateStatus` + `help` links the error message to the field.
- Destructive: `Popconfirm` / `Modal.confirm` + `okButtonProps={{ danger: true }}`; verify where focus lands on open.
- Next.js: `@ant-design/nextjs-registry` `AntdRegistry` in the root layout in the App Router; style extraction in `_document` with `@ant-design/cssinjs` in the Pages Router.

## Chakra UI
- v2: `extendTheme` + `ChakraProvider theme`. v3: `createSystem(defaultConfig, { theme: { tokens, semanticTokens } })` + `ChakraProvider value={system}`.
- Style props: `_hover`, `_focusVisible`, `_disabled`, `_selected`.
- v3 (built on Ark UI) marks states with `data-state`, `data-focus-visible`, `data-disabled`; tie custom styles to these attributes.
- Next.js: the provider lives in a `"use client"` file; with v2 + App Router, `@chakra-ui/next-js` `CacheProvider`.

## Mantine (v7+)
- Styling is CSS Modules–based (Styles API: `classNames`, `styles`); `createTheme` + `MantineProvider`. If the project has the `postcss-preset-mantine` mixins (`@mixin hover`, `@mixin smaller-than`), use them.
- Don't set `focusRing: 'never'` in the theme (focus disappears); the default is `'auto'`.
- States are marked with `data-*` attributes depending on the component (`data-disabled`, etc.); tie styles to them.
- Next.js: `ColorSchemeScript` in `<head>`; in the App Router, the provider goes in a client component.

## styled-components / Emotion (standalone)
- Theme via `ThemeProvider`; values are read from the theme (`({ theme }) => theme.colors.primary`).
- Don't leak style props to the DOM: transient props in styled-components (`$active`), `shouldForwardProp` in Emotion.
- Focus, hover and motion rules are the same as in [css-modules.md](css-modules.md#states) (`&:focus-visible`, `@media (hover: hover)`, `prefers-reduced-motion`).
- Next.js: runtime CSS-in-JS only works in client components. styled-components: a registry (`useServerInsertedHTML`) + `next.config` `compiler.styledComponents` in the App Router; `_document` + `ServerStyleSheet` in the Pages Router. Emotion: `CacheProvider` + `useServerInsertedHTML` in the App Router (with MUI, `AppRouterCacheProvider` does this for you).
