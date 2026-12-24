# @ws/tokens

One JSON file defines every design value. Everything visual on web, iOS and Android
derives from it, so a color or type size is never chosen inside a component.

- Edit `tokens.json`, then run `pnpm tokens build`.
- Web consumes `@ws/tokens/css` (Tailwind 4 `@theme` plus light and dark variables).
- iOS consumes the Swift package at `packages/tokens/swift` as a local dependency.
- Android compiles `packages/tokens/kotlin` as a source folder of the app: the generated
  `Tokens.kt` (the values as `WSTokens`) beside `Primitives.kt`, written by hand, which turns a
  tone into the appearance's color and a role into a text style.
- Every output is generated. Commit them, never hand-edit them.
- The build refuses a manifest the outputs would get wrong, and names the key: a role whose face
  does not exist, a role below its face's `floor`, a `phone` role that points at nothing, a value
  a generator needs that is missing.
- A type role may carry `phone` (the role it takes below the narrow breakpoint, so a title grows
  with the screen; on iOS, in a compact width) and `wrap` (`balance` for headings; everything else
  wraps `pretty`). On iOS a role is the manifest's size scaled with Dynamic Type from its
  `textStyle`, its tracking in points at 16 as the web's em is. On Android a role is the
  manifest's size in sp, which the system's font size scales, and it takes its `phone` role
  below the `md` breakpoint's width.
- `breakpoint` sets Tailwind's `md` and `lg`; `screen` is container widths, not breakpoints.
- `layer` is the web's stacking order, named by surface: Tailwind's `z-<name>`, and
  `var(--z-index-<name>)` in a stylesheet.
- Web only, since iOS has its own: `section-y` (a section's
  padding, which grows with the viewport's width), `focus` (the keyboard ring), the faces' font
  stacks, `wrap`, `breakpoint` (iOS has size classes), and `layer` (SwiftUI stacks views in the
  order it draws them).
- `study` is Quran Study's own palette, serif roles and radius (`docs/Features/quran-study.md`),
  written to Swift alone as `WSTokens.Study`: no site or Android app draws them. Its roles are
  held to their face's floor as every role is.
- Retiring a name: remove it and move every caller, the iOS app's included, in the same change.
  The app lives in this repository, so no deprecated alias is kept for it.

## Building the Swift package

The package needs Xcode's Swift toolchain. The open source toolchain cannot read the SwiftUI
interface in the current macOS SDK, so a plain `swift build` from a swiftly toolchain fails on
every SwiftUI type while the code is fine. Use `xcrun`, or `swiftly use xcode`:

```bash
xcrun swift build --package-path packages/tokens/swift
```
