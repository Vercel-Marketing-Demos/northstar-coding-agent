# Palette

## Core palette

Earth tones taken from the product illustrations. These are the store's theme tokens in `app/globals.css`, so use the token names (`bg-forest`, `text-sand`), not the hex values.

| Token | Hex | Use |
| --- | --- | --- |
| `forest` | `#263022` | Primary text, primary buttons, the announcement bar |
| `pine` | `#3f4a2e` | Body text on light backgrounds, button hover |
| `moss` | `#6b7a4b` | Eyebrows and small labels on large type only, the near ridge in illustrations |
| `sage` | `#c4cab7` | Dividers, quiet backgrounds |
| `sand` | `#f3ebdf` | The default light background, text on dark |
| `clay` | `#b8673a` | Warm accents and illustration details. Not for text |

## Approved winter accents

For the holiday season only, and always next to the core palette, never instead of it. Add each one as a theme token (`--color-berry: #9b3b33;`) before you use it.

| Token | Hex | Use |
| --- | --- | --- |
| `berry` | `#9b3b33` | The one holiday accent: a call to action, an eyebrow, a ribbon. At most one berry element per screen |
| `frost` | `#eef2f1` | Winter hero and section backgrounds, in place of `sand` |
| `ice` | `#c8d5d8` | Distant ridges and sky in winter illustrations |
| `candlelight` | `#e9b85c` | Warm light in illustrations: windows, string lights, a low sun. Not for text or buttons |

## Pairings that pass contrast (WCAG AA)

| Text | Background | Ratio |
| --- | --- | --- |
| `sand` | `berry` | 5.8 |
| `berry` | `frost` | 6.1 |
| `forest` | `frost` | 12.2 |
| `pine` | `frost` | 8.3 |
| `sand` | `forest` | 11.6 |
| `forest` | `candlelight` | 7.5 |

`moss` on `frost` (4.1) and `clay` on `frost` (3.7) are for large type or decoration only. White text on `frost` or `ice` never passes.

## Never

- Saturated "Christmas" red and green, such as `#ff0000`, `#c41e3a` or `#00a650`
- Gold or metallic gradients, glitter, or neon
- New colors that aren't on this page. Ask the marketing team first
