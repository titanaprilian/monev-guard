---
name: MonevGuard
description: Timecard & Ink Stamp design system for the MonevGuard web application.
colors:
  paper-timecard: '#f2eee6'
  sidebar-parchment: '#e9e3d7'
  crisp-sheet: '#ffffff'
  vellum-tint: '#faf8f4'
  stone-rule: '#dfd8ca'
  strong-rule: '#c6bba3'
  ink-stamp: '#0855e0'
  ink-stamp-fg: '#ffffff'
  brand-surface: '#ffffff'
  graphite-ink: '#675f52'
  archival-ink: '#1b1e1b'
  pressed-paper: '#ebe4d4'
  active-paper: '#e9e3d7'
  signal-success: '#146148'
  signal-warning: '#9a4a08'
  signal-error: '#b92f22'
  signal-info: '#0855e0'
  charcoal-vellum: '#141311'
  deep-ink: '#1a1815'
  dark-folio: '#1e1c18'
  smoked-slate: '#26231e'
  umber-rule: '#353028'
  strong-umber-rule: '#4a4436'
  parchment-ash: '#b3ab9c'
  warm-ivory: '#f5f2ea'
  sky-stamp: '#6ba6ff'
  sky-stamp-fg: '#141311'
  raised-ink: '#2a2722'
  dark-success: '#34d399'
  dark-warning: '#fbbf24'
  dark-error: '#f87171'
  dark-info: '#6ba6ff'
typography:
  display:
    fontFamily: 'Hanken Grotesk, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif'
    fontSize: '1.5rem'
    fontWeight: 700
    lineHeight: 1.375
    letterSpacing: '0em'
  headline:
    fontFamily: 'Hanken Grotesk, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif'
    fontSize: '1.125rem'
    fontWeight: 700
    lineHeight: 1.55
    letterSpacing: '0em'
  title:
    fontFamily: 'Hanken Grotesk, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: '0em'
  body:
    fontFamily: 'Hanken Grotesk, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: '0em'
  label:
    fontFamily: 'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    fontSize: '0.75rem'
    fontWeight: 500
    lineHeight: 1.33
    letterSpacing: '0.025em'
rounded:
  sheet: '14px'
  control: '10px'
  sm: '4px'
spacing:
  xs: '4px'
  sm: '8px'
  md: '16px'
  lg: '20px'
  xl: '24px'
components:
  button-primary:
    backgroundColor: '{colors.ink-stamp}'
    textColor: '{colors.ink-stamp-fg}'
    typography: '{typography.title}'
    rounded: '{rounded.control}'
    padding: '8px 16px'
    height: '36px'
  button-outline:
    backgroundColor: 'transparent'
    textColor: '{colors.archival-ink}'
    typography: '{typography.title}'
    rounded: '{rounded.control}'
    padding: '8px 16px'
    height: '36px'
  button-destructive:
    backgroundColor: '{colors.signal-error}'
    textColor: '{colors.ink-stamp-fg}'
    typography: '{typography.title}'
    rounded: '{rounded.control}'
    padding: '6px 12px'
    height: '32px'
  input-default:
    backgroundColor: '{colors.crisp-sheet}'
    textColor: '{colors.archival-ink}'
    typography: '{typography.body}'
    rounded: '{rounded.control}'
    padding: '4px 12px'
    height: '36px'
  card-default:
    backgroundColor: '{colors.crisp-sheet}'
    textColor: '{colors.archival-ink}'
    rounded: '{rounded.sheet}'
    padding: '16px'
  nav-item-active:
    backgroundColor: '{colors.crisp-sheet}'
    textColor: '{colors.ink-stamp}'
    typography: '{typography.body}'
    rounded: '9999px'
    padding: '6px 8px 6px 12px'
  calendar-day-default:
    backgroundColor: '{colors.vellum-tint}'
    textColor: '{colors.archival-ink}'
    typography: '{typography.body}'
    rounded: '12px'
    padding: '0px'
    height: '56px'
  calendar-day-selected:
    backgroundColor: '{colors.ink-stamp}'
    textColor: '{colors.ink-stamp-fg}'
    typography: '{typography.body}'
    rounded: '12px'
    padding: '0px'
    height: '56px'
  status-badge-success:
    backgroundColor: '{colors.vellum-tint}'
    textColor: '{colors.signal-success}'
    typography: '{typography.label}'
    rounded: '4px'
    padding: '2px 6px'
  status-badge-error:
    backgroundColor: '{colors.vellum-tint}'
    textColor: '{colors.signal-error}'
    typography: '{typography.label}'
    rounded: '4px'
    padding: '2px 6px'
  status-badge-warning:
    backgroundColor: '{colors.vellum-tint}'
    textColor: '{colors.signal-warning}'
    typography: '{typography.label}'
    rounded: '4px'
    padding: '2px 6px'
  guard-status-badge:
    backgroundColor: '{colors.vellum-tint}'
    textColor: '{colors.signal-warning}'
    typography: '{typography.label}'
    rounded: '9999px'
    padding: '4px 8px'
---

# Design System: MonevGuard

## Overview

**Creative North Star: "Timecard & Ink Stamp"**

The web application is a focused reliability guard for MagangHub Monev interns. Its visual system pairs warm timecard paper surfaces with dark ink typography and a single shield-blue ink-stamp accent. Soft offset shadows and a restrained hover lift give cards and controls physical presence without decorative gradients.

Every visible element maps to real MonevGuard capabilities: daily attendance, the logbook rotation queue, Auto-Absen guard status, and account session management. Generic marketing hero cards, blurred blobs, and fictional KPI grids are excluded.

**Key Characteristics:**

- Warm paper neutrals in light mode paired with charcoal vellum and warm ivory in dark mode.
- Shield-blue ink-stamp reserved strictly for primary actions, the active navigation pill text, links, focus rings, carets, and text selection, anchored by the white-and-blue MonevGuard shield mark.
- 1px hairline borders plus soft offset shadows (`--shadow-sheet`) instead of flat surfaces alone. Interactive cards lift on hover.
- `Hanken Grotesk` for prose and headings, paired with `JetBrains Mono` for keys, routes, timestamps, and tabular values.
- Truthful operational copy tied to working routes and endpoints, with zero dead controls.

## Colors

The palette uses CSS custom properties defined on `:root` and overridden under `.dark` in `apps/web/src/index.css`. Never hardcode hex values inside components.

### Primary

- **Ink Stamp** (`--primary`, light `#0855e0`) / **Sky Stamp** (`--primary`, dark `#6ba6ff`): Primary buttons, active navigation text, text links, focus rings, input carets, and `::selection` highlights.
- **Ink Stamp Foreground** (`--primary-fg`): High-contrast text and icon color placed on `--primary` and `--error` backgrounds.
- **Brand Surface** (`--brand-surface`, `#ffffff`): Crisp white badge backing that preserves the white-and-blue MonevGuard shield mark's contrast in both light and dark modes.

### Neutral

- **Timecard Paper** / **Charcoal Vellum** (`--bg`, `#f2eee6` / `#141311`): Root application canvas behind the shell and auth screens.
- **Sidebar Parchment** / **Deep Ink** (`--sidebar`, `#e9e3d7` / `#1a1815`): Desktop sidebar and mobile drawer background.
- **Crisp Sheet** / **Dark Folio** (`--card`, `#ffffff` / `#1e1c18`): Elevated resting surface for cards, ledger tables, the sticky top bar, and modal dialogs.
- **Vellum Tint** / **Smoked Slate** (`--panel`, `#faf8f4` / `#26231e`): Secondary surface for the split auth aside, card action footers, success badges, and sub-panels.
- **Stone Rule** / **Umber Rule** (`--border`, `#dfd8ca` / `#353028`): 1px structural borders, table row dividers, and input strokes.
- **Strong Rule** (`--border-strong`, `#c6bba3` / `#4a4436`): Hover border on lifted sheets.
- **Graphite Ink** / **Parchment Ash** (`--muted`, `#675f52` / `#b3ab9c`): Secondary copy, uppercase mono field labels, and breadcrumbs.
- **Ink** / **Warm Ivory** (`--fg`, `#1b1e1b` / `#f5f2ea`): Primary headings, body copy, and ledger values.
- **Pressed Paper** / **Raised Ink** (`--hover` `#ebe4d4` / `#2a2722`, `--active` `#e9e3d7` / `#2a2722`): Row hover states, ghost button hover, and secondary surface interaction feedback.

### Semantic Status

- **Success** (`--success`, `#146148` / `#34d399`): Healthy readiness, connected accounts, and successful submissions.
- **Warning** (`--warning`, `#9a4a08` / `#fbbf24`): Degraded, pending, or incomplete operational states.
- **Error** (`--error`, `#b92f22` / `#f87171`): Failed submissions, inline validation alerts, and destructive action buttons.
- **Info** (`--info`, `#0855e0` / `#6ba6ff`): Informational operational indicators matching the shield-blue primary.

### Browser Surface Theming

- **Color scheme**: `:root` sets `color-scheme: light` and `.dark` sets `color-scheme: dark` so native scrollbars and form controls follow the explicit theme toggle.
- **Caret and selection**: `body` sets `caret-color: var(--primary)`, and `::selection` uses `var(--primary)` with `var(--primary-fg)` text.
- **Scrollbars**: Thin 8px scrollbars use `--border` thumbs over a transparent track with an 8px thumb radius.

**The Single Brand Accent Rule.** Shield blue (`--primary`) is the only interactive chromatic accent in the workspace. Reserve semantic success (emerald `#146148` / `#34d399`), warning, and error tokens strictly for live status, verified attendance stamps, validation errors, and destructive confirmations. Never use raw Tailwind palette classes such as `red-500` or `green-100` in components.

## Typography

**Display & Body Font:** `Hanken Grotesk` (weights 500, 600, 700, 800, with system sans-serif fallback).
**Label & Data Font:** `JetBrains Mono` (weights 400, 500, 600, with system monospace fallback), applied via `.mono` and `.tabular-nums`.

**Character:** `Hanken Grotesk` provides warm, legible UI prose and headings, while `JetBrains Mono` gives configuration keys, versions, timestamps, and breadcrumbs clear mechanical alignment.

### Hierarchy

- **Display** (`700`, `24px`, `1.375` line-height): Split-screen authentication value statement on desktop.
- **Headline** (`700`, `18px` on dashboard / `20px` on auth, `1.55` line-height): Route page titles.
- **Title** (`600`, `14px`, `1.4` line-height): Card headers, section titles, and button labels.
- **Body** (`500`, `14px`, `1.5` line-height): Form inputs, descriptions, and navigation links.
- **Label** (`500`, `12px`, `0.025em` tracking, uppercase mono): Breadcrumbs, form field labels, table keys, and metadata captions.

**The Tabular Data Rule.** Apply `.mono` and `.tabular-nums` to every system setting key, version string, timestamp, URL path, and status badge so columns align without jitter.

## Layout

The authenticated shell uses a fixed-height viewport layout (`100vh`) with independent scroll inside `<main>`.

- **Desktop Sidebar**: `240px` (`w-60`) expanded, `80px` (`w-20`) collapsed, transitioning width over `200ms`. Contains the brand header with the white-and-blue MonevGuard shield mark, primary navigation links, and user footer.
- **Top Bar**: `56px` (`h-14`) sticky header with a bottom `1px` border and `shadow-sheet`, mobile menu button (`md:hidden`), `MonevGuard / <route>` mono breadcrumb, and explicit light/dark theme toggle.
- **Content Area**: Independently scrollable main region padded `16px` on mobile and `20px` on desktop (`p-4 md:p-5`). Route headers sit above a `2px` bottom rule (`border-b-2 border-c`) with `20px` vertical rhythm (`space-y-5`).
- **Mobile Navigation**: Below `768px`, the desktop sidebar hides and a left-side slide-over drawer (`w-64`) opens over a `bg-black/40` backdrop with `shadow-dialog`. The hamburger button enforces a `44x44px` minimum touch target.
- **Authentication Layout**: Split 50/50 screen on desktop with a `--panel` brand aside on the left and a centered `max-w-sm` form column on the right, plus a fixed top-right theme toggle.

## Elevation & Depth

Surfaces rest on soft offset shadows defined once as CSS variables, plus 1px borders and subtle background stepping.

- **Page to Card Step**: `--bg` (`#f2eee6` / `#141311`) steps up to the `.sheet` surface (`--card` `#ffffff` / `#1e1c18`), bounded by `1px solid var(--border)` and `var(--shadow-sheet)`.
- **Sheet Hover Lift**: `.sheet-lift` transitions transform, shadow, and border over `200ms`. On hover-capable devices with reduced motion off, the card translates up `2px`, deepens to `var(--shadow-sheet-hover)`, and strengthens its border to `var(--border-strong)`.
- **Primary Buttons**: `var(--shadow-primary)` at rest, deepening on hover with a `1px` upward press-free lift. Buttons also press down `1px` on active.
- **Page Header Rule**: Route `<header>` elements use a `2px solid var(--border)` bottom rule to anchor the page title above content cards.
- **Modal Overlay**: Centered dialogs (`DialogContent`) use `rounded-sheet` with `var(--shadow-dialog)` above a `bg-black/50` scrim. Inputs use a subtle `shadow-sm`.

**The Sheet Elevation Rule.** Encode elevation once in `--shadow-sheet`, `--shadow-sheet-hover`, `--shadow-primary`, and `--shadow-dialog`. Never add per-file shadow classes to cards, and never lift on touch or reduced-motion setups.

## Shapes

Cards and dialogs use the sheet radius (`14px`, `rounded-sheet` / `--radius-sheet`). Controls use the control radius (`10px`, `rounded-control` / `--radius-control`). Navigation items, icon buttons, avatars, status badges, and the brand stamp are pills or circles (`rounded-full`). Checkboxes keep a small `4px` radius (`rounded-[4px]`). Borders are `1px solid var(--border)` (`border-c`), except the `2px` page header underline.

## Components

### Brand Mark

`BrandLogo` renders the white-and-blue MonevGuard shield emblem (`/monev-guard-mobile.png`) inside a crisp white `rounded-control` badge (`bg-[var(--brand-surface)] border border-c shadow-sheet`) so the mark preserves its white-and-blue identity across both light and dark themes. The wordmark variant pairs a `36px` shield tile with live `Monev` (bold) + `Guard` (medium) typography. The mark variant scales cleanly for the collapsed sidebar and mobile drawer, and `/monev-guard-mobile.png` also serves as the document favicon.

### Buttons

Encouraged controls in `apps/web/src/components/ui/button.tsx`.

- **Shape:** `10px` control corners (`rounded-control`), `36px` default height (`h-9 px-4 py-2`), `32px` compact height (`h-8 px-3 text-xs`), with `150ms` transitions and a `1px` press on active.
- **Primary:** `--primary` fill with `--primary-fg` text, `shadow-primary`, a `1px` lift and deepened shadow on hover.
- **Outline / Secondary:** Transparent fill with `1px solid var(--border)` and `--fg` text, shifting to `--hover` on hover.
- **Destructive:** `--error` fill with `--primary-fg` text, reserved for irreversible actions.
- **Focus:** `2px` `--primary` focus ring with `2px` offset against `--bg` on `:focus-visible`.

### Cards & Ledger Panels

Sheet containers using the `.sheet` and `.sheet-lift` utilities.

- **Header:** `px-4 py-3 border-b border-c` with a `text-sm font-medium` title and optional right-aligned mono metadata or status badge.
- **Ledger Rows:** `divide-y divide-[var(--border)]` with `px-4 py-2.5` or `py-3` padding, `.hover-bg` on hover, and mono keys paired with right-aligned tabular values.
- **Footer:** Optional action bar in `bg-panel border-t border-c px-4 py-3`.
- **Panels:** Secondary panels use `bg-panel border border-c rounded-sheet shadow-sm`.

### Inputs & Forms

Stacked vertical form layout using `Input`, `Label`, `Checkbox`, `Switch`, `Select`, and `Textarea` primitives.

- **Label:** `text-xs mono text-muted uppercase tracking-wide` placed above the field with `mb-1.5`.
- **Input:** `h-9 w-full rounded-control border border-c bg-card px-3 py-1 text-sm text-fg`, with `--primary` 2px focus ring.
- **Checkbox:** Radix checkbox with `rounded-[4px]`, `--primary` fill when checked, and the same focus ring.
- **Switch:** Radix switch, pill track with `--primary` fill when checked and the same focus ring.
- **Select:** Radix select with `h-9 rounded-control border-c bg-card` trigger and a `shadow-dialog` content panel.
- **Textarea:** `rounded-control border-c bg-card px-3 py-2 text-sm text-fg`, with `--primary` 2px focus ring.
- **Validation:** Sets `aria-invalid` and `aria-describedby`, rendering an inline `role="alert"` message in `text-xs text-[var(--error)]` directly below the input.

### Navigation

Single-level left sidebar (`SidebarNav`) and mobile slide-over (`MobileDrawer`).

- **Default Item:** Pill (`rounded-full`) with `pl-3 pr-2 py-1.5 text-sm text-muted hover:text-fg hover-bg`, shifting `2px` right on hover.
- **Active Item:** Elevated sheet pill, `bg-card text-primary font-semibold shadow-sheet border-[var(--border)]`, with `aria-current="page"`.

### Dialogs & Feedback

- **Dialogs:** Radix `Dialog` centered over `bg-black/50`, `rounded-sheet shadow-dialog`, reserved strictly for destructive confirmations such as revoking all sessions. The close button is a pill with a press state.
- **Toasts:** `Sonner` toast notifications styled as sheets (`rounded-sheet shadow-sheet`) with semantic token borders, matched to `--card`, `--border`, and `--fg`. Toast actions use `rounded-control`.

### Attendance Calendar

Dashboard month calendar (`AttendanceHistory`) rendered as a `table-fixed` table of native day `<button>` tiles inside the `.sheet` panel, with a `1fr / 340px` detail split collapsing to one column below `lg`.

- **Tile:** `h-14 w-full rounded-[12px] border bg-[var(--panel)]` with the day number and a status marker. Hover (motion-safe only) lifts `2px`, deepens to `shadow-sheet-hover`, and strengthens the border. Focus shows a `2px` primary ring.
- **Status ring:** Inset `2px` ring plus matching border in the semantic token — success for Present, error for Absent, warning for On Leave / Permit / Sick, `--border-strong` for any other recorded status.
- **Today & selected:** Today carries `ring-2 ring-inset ring-[var(--primary)]`, semibold weight, and `aria-current="date"`. The selected day fills with `--primary` / `--primary-fg` and sets `aria-pressed`. Quiet out-of-month days use `--muted` text.
- **Markers:** Present is a `6px` success dot, Absent a rotated `6px` error square, leave states a `10x4px` warning pill, unknown statuses a hollow primary dot. Markers are `aria-hidden`; the button's `aria-label` carries date plus status text. Month prev/next are labelled icon buttons, and the legend is a labelled section.

### Status Badges & Markers

Attendance status badges sit on the card surface as tinted pills: `border` at 30% semantic, `bg` at 10% semantic, semantic text, `4px` radius, `text-xs font-medium`, marker plus label. Unknown statuses fall back to the primary tint. Guard and log-rotation status badges are pills on `--panel` (`bg-panel`) with a semantic border, semantic text, and a `6px` status dot; retry counts render as bordered pills in mono tabular numerals. The vermilion `--error` is reserved for Absent, failed submissions, and retry states; emerald `--success` marks healthy or present attendance states only, while shield-blue `--primary` marks interactive selection and controls.

### Guard, Log Rotation, Profile & Users Anatomy

- **Guard (`/guard`):** Overview sheet with semantic status badge, schedule ledger rows, and retry-count badge. Errors render as `role="alert"` text plus a bordered `--panel` alert box with an error icon.
- **Guard map:** Lazy-loaded Leaflet picker above the latitude/longitude inputs, `h-64` `--panel` surface with a `--primary` pin, dark-mode dimmed tiles, and a manual-entry fallback when the map cannot load.
- **Log Rotation (`/log-rotations`):** Queue and Used sheets (`sheet-lift`) with runway badges. Entry rows are `px-4 py-3 hover-bg` with a `32px` circular drag handle (`touch-none`, grab cursor, primary focus ring); reordering supports keyboard via dnd-kit `sortableKeyboardCoordinates`. Character counters flag `--error` below the `100`-character minimum per field.
- **Profile & SiapKerja (`/profile`):** Ledger rows on `sm:grid-cols-3` with `hover-bg`. SiapKerja alerts are bordered `--panel` boxes with a semantic icon and `--fg` text; loading skeletons use `animate-pulse` panels (stilled under reduced motion).
- **Login (`/login`):** Split auth sheet layout (see Layout). Inline errors sit in a bordered `--panel` alert; field errors are `text-xs text-[var(--error)]` with `aria-describedby`.
- **Users (`/users`):** Directory table inside `overflow-x-auto` so the sheet scrolls horizontally on mobile instead of overflowing the page. Header row is `bg-panel` mono uppercase `--muted`; rows `divide-y hover-bg`. Role badge: admin is `bg-primary text-primary-fg`, user is `bg-panel text-muted` bordered, both pills in mono. Loading uses `role="status"` with `aria-busy`, errors `role="alert"` with Retry, empty state is centered muted copy.

## Accessibility & Motion

**The Contrast Rule.** Every text token meets WCAG AA for body text (`>= 4.5:1`) on every cardstock surface it can land on — `--bg`, `--card`, `--panel`, `--sidebar`, `--hover`, and the 10% semantic badge tints — in both light and dark modes. Large text and UI icons meet `>= 3:1`. Light-mode `--warning` (`#9a4a08`) and `--error` (`#b92f22`) are darkened specifically so warning/error text and tinted badges pass on paper tints; `--primary-fg` passes on both `--primary` and `--error` fills in each mode. The `timecardTheme` tests compute these ratios from the shipped CSS tokens, so a token edit that breaks contrast fails the suite.

- **Keyboard:** Interactive elements are native buttons, links, inputs, and Radix dialogs — never clickable `div`s. Calendar tiles announce date and status via `aria-label`, expose `aria-pressed` / `aria-current`, and are reached in tab order. Icon-only controls (menu, drawer close, theme toggle, month steppers, password visibility, collapse) all carry `aria-label`s. Dialogs trap and restore focus via Radix.
- **Focus:** Global `:focus-visible` draws a `2px` `--primary` outline with `2px` offset; inputs, buttons, tiles, and handles use the same ring token offset against `--bg` or `--card` so the ring stays visible on every surface.
- **Reduced motion:** Transforms are gated with `motion-safe:` utilities and `.sheet-lift` only lifts under `(hover: hover) and (prefers-reduced-motion: no-preference)`. A single global `@media (prefers-reduced-motion: reduce)` block in `index.css` collapses animation and transition durations, stilling spinners, pulses, dialog zoom/slide entrances, and the sidebar width transition for reduced-motion users while loading text remains.
- **Touch targets:** Mobile chrome (menu button, drawer close, password toggle, dialog close) is `44px` minimum (`min-h-[44px]` / `h-11 w-11`) below `sm`, relaxing to compact sizes on pointer-fine desktop.

## Responsive QA

Verified bases are desktop `1440px` and mobile `390px` across `/`, `/guard`, `/log-rotations`, `/profile`, `/login`, and `/users` in light and `.dark` modes, including hover, focus, empty, loading, and error states.

- **Shell:** Fixed `h-screen` flex with independent `<main>` scroll (`p-4 md:p-5`). Below `md` the sidebar hides behind the `w-64` drawer; breadcrumbs and sidebar identity truncate inside `min-w-0` flex children.
- **Grids:** Two-column layouts (calendar details, log rotation, guard, profile) collapse to one column below `lg`; grid children carry `min-w-0` so long logbook text cannot force horizontal overflow.
- **Tables & text:** The calendar uses `table-fixed`; the users table scrolls inside its sheet. Logbook detail text wraps with `whitespace-pre-wrap break-words`; no route relies on horizontal page scroll at `390px`.

## Do's and Don'ts

### Do:

- **Do** use CSS custom properties (`var(--bg)`, `var(--card)`, `var(--border)`, `var(--primary)`) for all surface, border, and text colors.
- **Do** use `.sheet` / `.sheet-lift` for cards, `rounded-control` for controls, and `rounded-full` for pills, avatars, and icon buttons.
- **Do** pair `.mono` and `.tabular-nums` on configuration keys, timestamps, versions, and breadcrumbs.
- **Do** keep navigation and screens grounded in real, working routes (`Overview`, `Account & Sessions`, `Sign in`, log rotation, guard).
- **Do** check every new text/background pairing against the Contrast Rule (`>= 4.5:1` body, `>= 3:1` large/UI) in both modes before shipping.
- **Do** gate transforms with `motion-safe:` and keep the global reduced-motion block intact so spinners, pulses, and dialog entrances still respects `prefers-reduced-motion`.

### Don't:

- **Don't** reintroduce legacy indigo-on-zinc starter tokens, raw palette classes, gradient backgrounds, or per-file shadow utilities on cards.
- **Don't** render fake KPI cards, fictional user counts, placeholder customer/order tables, or dead `#` navigation links.
- **Don't** rely on `prefers-color-scheme` alone; preserve the explicit `.dark` class toggle and `color-scheme` declarations.
- **Don't** lift sheets on touch devices or when the user prefers reduced motion; the lift is gated in one media query.
- **Don't** add animation or transition effects outside the global reduced-motion guard, and don't ship semantic text colors that only pass on white.
- **Don't** reintroduce legacy starter-theme tokens or copy into `DESIGN.md` or the `.impeccable/design.json` sidecar; the sidecar must stay derived from the tokens above.
- **Don't** import another feature module's `/internal/` directory when building new UI; import only from `src/modules/<feature>/index.ts`.
