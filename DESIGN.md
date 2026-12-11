# SocialPilot AI: Design Direction

## Aesthetic Name
**Editorial Studio Precision** — high-craft publishing workbench combining Linear-grade structural hairlines, Buffer-style editorial previews, and transparent operational telemetry.

## Visual Thesis & Differentiation Anchor
If the SocialPilot AI wordmark were removed, a user would still recognize this workspace by:
1. **Crisp two-surface architectural framing**: a quiet neutral workspace canvas (`#F7F8FA` light / `#0B0D14` dark) anchoring pure white / deep obsidian cards (`#FFFFFF` / `#121521`) separated by 1px precision hairlines (`#E4E6EE` / `#1F2435`) with minimal elevation shadow used only for overlays/popovers.
2. **Paired human + telemetry typography**: `Plus Jakarta Sans` for crisp UI headings and editorial controls, paired with `IBM Plex Mono` for UTC/local timestamps, post/job IDs, character limits, and idempotency keys.
3. **Truth-first status & simulation honesty**: every mock publishing surface, demo AI mode, and simulated engagement chart carries an explicit pill/callout (`Mock Publishing Simulation`, `Demo AI Mode`, `Simulated Preview`) distinct from real PostgreSQL & BullMQ operational badges (`APPROVED`, `SCHEDULED`, `QUEUED`, `PROCESSING`, `PUBLISHED`, `FAILED`).

## Palette System
- **Light Theme (Default)**:
  - Canvas: `#F7F8FA`
  - Surface / Card: `#FFFFFF`
  - Subtle Surface / Muted: `#F1F2F6`
  - Hairline Border: `#E4E6EE`
  - Primary Text: `#111827` (contrast > 15:1)
  - Secondary Text: `#4B5563` (contrast > 7:1)
  - Primary Brand Accent: Royal Indigo `#4F46E5` (hover `#4338CA`)
  - Accent Soft Tint: `#EEF2FF`
- **Dark Theme**:
  - Canvas: `#0B0D14`
  - Surface / Card: `#121521`
  - Subtle Surface / Muted: `#191D2C`
  - Hairline Border: `#23283B`
  - Primary Text: `#F3F4F6`
  - Secondary Text: `#9CA3AF`
  - Primary Brand Accent: Indigo `#6366F1` (hover `#818CF8`)
  - Accent Soft Tint: `rgba(99, 102, 241, 0.14)`
- **Semantic Status Tokens**:
  - Draft: Neutral Slate
  - Pending Approval: Amber (`#D97706` / `#FEF3C7`)
  - Approved: Emerald (`#059669` / `#D1FAE5`)
  - Scheduled / Queued: Indigo / Sky (`#4F46E5` / `#E0E7FF`)
  - Processing: Violet (`#7C3AED` / `#EDE9FE`)
  - Published (Mock): Teal/Emerald (`#0D9488` / `#CCFBF1`)
  - Rejected / Failed: Rose/Crimson (`#DC2626` / `#FEE2E2`)

## Spatial & Responsive Rhythm
- Persistent 248px collapsible left sidebar on desktop, responsive slide-over drawer on mobile (`< 1024px`).
- Fixed 60px top utility bar with global search (`Ctrl+K` / instant filter), workspace switcher, notifications popover, theme toggle, and user profile menu.
- Minimum 44px touch targets on mobile controls, zero horizontal page overflow, accessible keyboard focus rings (`ring-2 ring-indigo-500 ring-offset-2`), Escape-closable dialogs, and explicit loading skeletons, empty states, and retryable error states on every data view.
