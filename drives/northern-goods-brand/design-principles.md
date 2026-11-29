# Design principles

## Type

- **Fraunces** (`font-display`) for headlines only. Large, tight leading, tracking slightly tight
- **Geist** (`font-sans`) for everything else: body, buttons, labels, navigation
- Eyebrows are small Geist caps with wide tracking (`text-xs tracking-[0.25em] uppercase`)
- One headline per section. No all-caps headlines

## Illustration

The store's illustrations are flat landscapes drawn as inline SVG, in the same palette as the product art.

- Layered ridges, lightest at the back, darkest at the front
- Pines are three stacked triangular tiers on a short trunk
- Flat fills, no outlines, no textures, no drop shadows. A soft gradient in the sky is fine
- Winter versions add snow caps on ridges and pines, an `ice` sky, and `candlelight` for any light source
- No photography in the hero. Product photos stay in product cards

## Layout

- Generous whitespace. A section is one idea
- Text sits in open sky on the left of the hero. Illustrations never sit behind body text
- One primary call to action per screen

## Motion

- Motion is ambient and slow, like falling snow or drifting light. Nothing bounces, flashes or loops fast
- Every animation stops under `prefers-reduced-motion`
- Decorative elements are `aria-hidden`
