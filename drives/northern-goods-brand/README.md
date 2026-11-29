# Northern Goods brand kit

The Northern Goods marketing team's brand guidelines and approved assets. Read this before any visual, copy, or seasonal change to the store.

| File | What's in it |
| --- | --- |
| `palette.md` | The core palette, the approved winter accents, and which pairings pass contrast |
| `palette.json` | The same colors, machine-readable |
| `design-principles.md` | Type, illustration style, layout, and motion |
| `voice.md` | How Northern Goods sounds, with holiday dos and don'ts |
| `assets/winter-hero.svg` | The approved winter hero illustration, 1600×900 |

## The short version

- Use only colors from `palette.md`. The core palette is in the store's `app/globals.css` already. Add a winter accent as a theme token before you use it, never as a one-off hex value
- Keep the illustrated-landscape style: flat shapes, layered ridges, stacked-tier pines, no outlines, no photos in the hero
- Headlines in Fraunces, everything else in Geist
- Warm, plain, a little understated. Northern Goods never shouts

## Using assets in the store

This folder is read-only. Copy an asset into the store repository before you use it, for example `assets/winter-hero.svg` to `public/seasonal/winter-hero.svg`, and reference it from there.
