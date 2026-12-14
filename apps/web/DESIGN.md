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
  ink-stamp: '#146148'
  ink-stamp-fg: '#ffffff'
  graphite-ink: '#675f52'
  archival-ink: '#1b1e1b'
  pressed-paper: '#ebe4d4'
  active-paper: '#e9e3d7'
  signal-success: '#146148'
  signal-warning: '#b45309'
  signal-error: '#c93b2b'
  signal-info: '#146148'
  charcoal-vellum: '#141311'
  deep-ink: '#1a1815'
  dark-folio: '#1e1c18'
  smoked-slate: '#26231e'
  umber-rule: '#353028'
  strong-umber-rule: '#4a4436'
  parchment-ash: '#b3ab9c'
  warm-ivory: '#f5f2ea'
  sky-stamp: '#34d399'
  sky-stamp-fg: '#141311'
  raised-ink: '#2a2722'
  dark-success: '#34d399'
  dark-warning: '#fbbf24'
  dark-error: '#f87171'
  dark-info: '#34d399'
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
---

# Design System: MonevGuard

## Overview

**Creative North Star: "Timecard & Ink Stamp"**

The web application is a focused reliability guard for MagangHub Monev interns. Its visual system pairs warm timecard paper surfaces with dark ink typography and a single emerald ink-stamp accent. Soft offset shadows and a restrained hover lift give cards and controls physical presence without decorative gradients.

Every visible element maps to real MonevGuard capabilities: daily attendance, the logbook rotation queue, Auto-Absen guard status, and account session management. Generic marketing hero cards, blurred blobs, and fictional KPI grids are excluded.

**Key Characteristics:**

- Warm paper neutrals in light mode paired with charcoal vellum and warm ivory in dark mode.
- Emerald ink-stamp reserved strictly for primary actions, the active navigation pill text, links, focus rings, carets, text selection, and the circular MG brand stamp.
- 1px hairline borders plus soft offset shadows (`--shadow-sheet`) instead of flat surfaces alone. Interactive cards lift on hover.
- `Hanken Grotesk` for prose and headings, paired with `JetBrains Mono` for keys, routes, timestamps, and tabular values.
- Truthful operational copy tied to working routes and endpoints, with zero dead controls.

## Colors

The palette uses CSS custom properties defined on `:root` and overridden under `.dark` in `apps/web/src/index.css`. Never hardcode hex values inside components.

### Primary

- **Ink Stamp** (`--primary`, light `#146148`) / **Bright Stamp** (`--primary`, dark `#34d399`): Primary buttons, active navigation text, text links, focus rings, input carets, and `::selection` highlights.
- **Ink Stamp Foreground** (`--primary-fg`): High-contrast text and icon color placed on `--primary` and `--error` backgrounds.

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
- **Warning** (`--warning`, `#b45309` / `#fbbf24`): Degraded, pending, or incomplete operational states.
- **Error** (`--error`, `#c93b2b` / `#f87171`): Failed submissions, inline validation alerts, and destructive action buttons.
- **Info** (`--info`, `#146148` / `#34d399`): Informational operational indicators matching the emerald primary.

### Browser Surface Theming

- **Color scheme**: `:root` sets `color-scheme: light` and `.dark` sets `color-scheme: dark` so native scrollbars and form controls follow the explicit theme toggle.
- **Caret and selection**: `body` sets `caret-color: var(--primary)`, and `::selection` uses `var(--primary)` with `var(--primary-fg)` text.
- **Scrollbars**: Thin 8px scrollbars use `--border` thumbs over a transparent track with an 8px thumb radius.

**The Single Emerald Accent Rule.** Emerald is the only chromatic accent in the workspace. Use semantic success, warning, and error tokens only for live status, validation errors, and destructive confirmations. Never use raw Tailwind palette classes such as `red-500` or `green-100` in components.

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

- **Desktop Sidebar**: `240px` (`w-60`) expanded, `64px` (`w-16`) collapsed, transitioning width over `200ms`. Contains the brand header with the circular MG stamp, primary navigation links, and user footer.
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

### Brand Stamp

`BrandLogo` renders a circular emerald disc with `MG` in mono, `bg-primary text-primary-fg shadow-primary rounded-full`. The wordmark variant adds the `MonevGuard` name beside a `36px` disc. The mark variant is a `28px` disc. No raster logo image is used, and the stamp does not depend on the current theme.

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

Stacked vertical form layout using `Input`, `Label`, and `Checkbox` primitives.

- **Label:** `text-xs mono text-muted uppercase tracking-wide` placed above the field with `mb-1.5`.
- **Input:** `h-9 w-full rounded-control border border-c bg-card px-3 py-1 text-sm text-fg`, with `--primary` 2px focus ring.
- **Checkbox:** `rounded-[4px]` with `accent-[var(--primary)]` and the same focus ring.
- **Validation:** Sets `aria-invalid` and `aria-describedby`, rendering an inline `role="alert"` message in `text-xs text-[var(--error)]` directly below the input.

### Navigation

Single-level left sidebar (`SidebarNav`) and mobile slide-over (`MobileDrawer`).

- **Default Item:** Pill (`rounded-full`) with `pl-3 pr-2 py-1.5 text-sm text-muted hover:text-fg hover-bg`, shifting `2px` right on hover.
- **Active Item:** Elevated sheet pill, `bg-card text-primary font-semibold shadow-sheet border-[var(--border)]`, with `aria-current="page"`.

### Dialogs & Feedback

- **Dialogs:** Radix `Dialog` centered over `bg-black/50`, `rounded-sheet shadow-dialog`, reserved strictly for destructive confirmations such as revoking all sessions. The close button is a pill with a press state.
- **Toasts:** `Sonner` toast notifications styled as sheets (`rounded-sheet shadow-sheet`) with semantic token borders, matched to `--card`, `--border`, and `--fg`. Toast actions use `rounded-control`.

## Do's and Don'ts

### Do:

- **Do** use CSS custom properties (`var(--bg)`, `var(--card)`, `var(--border)`, `var(--primary)`) for all surface, border, and text colors.
- **Do** use `.sheet` / `.sheet-lift` for cards, `rounded-control` for controls, and `rounded-full` for pills, avatars, and icon buttons.
- **Do** pair `.mono` and `.tabular-nums` on configuration keys, timestamps, versions, and breadcrumbs.
- **Do** keep navigation and screens grounded in real, working routes (`Overview`, `Account & Sessions`, `Sign in`, log rotation, guard).

### Don't:

- **Don't** reintroduce indigo-on-zinc or cobalt tokens, raw palette classes, gradient backgrounds, or per-file shadow utilities on cards.
- **Don't** render fake KPI cards, fictional user counts, placeholder customer/order tables, or dead `#` navigation links.
- **Don't** rely on `prefers-color-scheme` alone; preserve the explicit `.dark` class toggle and `color-scheme` declarations.
- **Don't** lift sheets on touch devices or when the user prefers reduced motion; the lift is gated in one media query.
- **Don't** import another feature module's `/internal/` directory when building new UI; import only from `src/modules/<feature>/index.ts`.
