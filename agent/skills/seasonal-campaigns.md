---
description: Load before any seasonal, holiday, or time-limited change to the Northern Goods store, such as a winter theme, a holiday banner, or a campaign that ends on a date.
---

# Seasonal campaigns

Seasonal changes end. Build them so the marketing team can switch them on and off in Vercel Flags, without another pull request or deploy.

1. **Add a flag.** In `lib/flags.ts`, add a boolean flag named for the campaign, such as `holiday-theme`. Copy the shape of the existing flags: the Vercel adapter, `defaultValue: false`, Off and On options, and a description of what it switches.
2. **Keep the evergreen page.** Never edit evergreen copy, art or colors in place. Read the flag where the page renders, next to the flags it already reads, and render the seasonal version only when the flag is on.
3. **Keep the campaign separate.** Put seasonal copy, art and components in their own constants and files, such as `components/home/winter.tsx`, so removing it for good later is a clean deletion.
4. **Reuse existing flags.** The `announcement-bar` flag already shows a message above the header. Add a seasonal variant to it rather than building a new banner.
5. **Tell the marketer how to switch it on.** In your reply and the pull request body, say:
   - on the preview deployment, open Flags Explorer in the Vercel Toolbar and turn the flag on to see the seasonal look
   - after the change ships, turn the flag on in Vercel Flags (the store project's Flags tab) when the campaign starts, and off when it ends

## When a campaign ends

When someone asks to take a live campaign down, don't change code or open a pull request. Tell them to turn its flag off in Vercel Flags, which takes effect without a deploy. Offer to remove the campaign's code and flag later, as a separate cleanup, and do that only if they ask.

Permanent changes, such as a typo, a new product or copy that isn't seasonal, don't need a flag. Edit them directly.
