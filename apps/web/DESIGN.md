---
name: Monorepo Starter
description: Archival Ledger design system for the monorepo starter web application.
colors:
  archival-paper: '#f6f4ee'
  oatmeal-ledger: '#ece8de'
  crisp-sheet: '#ffffff'
  vellum-tint: '#faf8f4'
  stone-rule: '#d5cfc1'
  graphite-ink: '#5c564a'
  archival-ink: '#1c1a17'
  cobalt-ink: '#1e40af'
  cobalt-ink-fg: '#ffffff'
  pressed-paper: '#e5e0d4'
  signal-success: '#15803d'
  signal-warning: '#b45309'
  signal-error: '#b91c1c'
  charcoal-vellum: '#151412'
  deep-ink: '#1c1a17'
  dark-folio: '#1f1d1a'
  smoked-slate: '#25221e'
  umber-rule: '#332f28'
  parchment-ash: '#b3ab9c'
  warm-ivory: '#f5f2ea'
  sky-cobalt: '#60a5fa'
  sky-cobalt-fg: '#151412'
  raised-ink: '#2a2722'
  dark-success: '#4ade80'
  dark-warning: '#fbbf24'
  dark-error: '#f87171'
typography:
  display:
    fontFamily: 'Public Sans, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif'
    fontSize: '1.5rem'
    fontWeight: 600
    lineHeight: 1.375
    letterSpacing: '0em'
  headline:
    fontFamily: 'Public Sans, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif'
    fontSize: '1.125rem'
    fontWeight: 600
    lineHeight: 1.55
    letterSpacing: '0em'
  title:
    fontFamily: 'Public Sans, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: '0em'
  body:
    fontFamily: 'Public Sans, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: '0em'
  label:
    fontFamily: 'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    fontSize: '0.75rem'
    fontWeight: 500
    lineHeight: 1.33
    letterSpacing: '0.025em'
rounded:
  sm: '4px'
spacing:
  xs: '4px'
  sm: '8px'
  md: '16px'
  lg: '20px'
  xl: '24px'
components:
  button-primary:
    backgroundColor: '{colors.cobalt-ink}'
    textColor: '{colors.cobalt-ink-fg}'
    typography: '{typography.title}'
    rounded: '{rounded.sm}'
    padding: '8px 16px'
    height: '36px'
  button-outline:
    backgroundColor: 'transparent'
    textColor: '{colors.archival-ink}'
    typography: '{typography.title}'
    rounded: '{rounded.sm}'
    padding: '8px 16px'
    height: '36px'
  button-destructive:
    backgroundColor: '{colors.signal-error}'
    textColor: '{colors.cobalt-ink-fg}'
    typography: '{typography.title}'
    rounded: '{rounded.sm}'
    padding: '6px 12px'
    height: '32px'
  input-default:
    backgroundColor: 'transparent'
    textColor: '{colors.archival-ink}'
    typography: '{typography.body}'
    rounded: '{rounded.sm}'
    padding: '4px 12px'
    height: '36px'
  card-default:
    backgroundColor: '{colors.crisp-sheet}'
    textColor: '{colors.archival-ink}'
    rounded: '{rounded.sm}'
    padding: '16px'
  nav-item-active:
    backgroundColor: '{colors.cobalt-ink}'
    textColor: '{colors.cobalt-ink-fg}'
    typography: '{typography.body}'
    rounded: '{rounded.sm}'
    padding: '6px 8px 6px 12px'
---

# Design System: Monorepo Starter

## Overview

**Creative North Star: "Archival Ledger"**

The web application is a developer-facing starter for full-stack TypeScript teams. Its visual system pairs warm archival paper surfaces with dark ink typography and a single cobalt accent. Structural 1px rules organize dense operational screens without drop shadows or decorative gradients.

Every visible element maps to real starter capabilities: authentication, live health readiness, system policy settings, validated form patterns, and account session revocation. Generic marketing hero cards, soft blurred blobs, and fictional KPI grids are excluded.

**Key Characteristics:**

- Warm stone and paper neutrals in light mode paired with charcoal vellum and warm ivory in dark mode.
- Cobalt blue reserved strictly for primary actions, active navigation, links, focus rings, carets, and text selection.
- 1px hairline borders (`1px solid`) and subtle surface stepping instead of card drop shadows.
- `Public Sans` for prose and headings, paired with `JetBrains Mono` for keys, routes, timestamps, and tabular values.
- Truthful starter copy tied to working routes and endpoints, with zero dead controls.

## Colors

The palette uses CSS custom properties defined on `:root` and overridden under `.dark` in `apps/web/src/index.css`. Never hardcode hex values inside components.

### Primary

- **Cobalt Ink** (`--primary`, light) / **Sky Cobalt** (`--primary`, dark): Primary buttons, active sidebar navigation items, text links, focus rings, input carets, and `::selection` highlights.
- **Cobalt Ink Foreground** (`--primary-fg`): High-contrast text and icon color placed on `--primary` and `--error` backgrounds.

### Neutral

- **Archival Paper** / **Charcoal Vellum** (`--bg`): Root application canvas behind the shell and auth screens.
- **Oatmeal Ledger** / **Deep Ink** (`--sidebar`): Desktop sidebar and mobile drawer background.
- **Crisp Sheet** / **Dark Folio** (`--card`): Elevated resting surface for cards, ledger tables, the sticky top bar, and modal dialogs.
- **Vellum Tint** / **Smoked Slate** (`--panel`): Secondary surface for the split auth aside, card action footers, and sub-panels.
- **Stone Rule** / **Umber Rule** (`--border`): 1px structural borders, table row dividers, and input strokes.
- **Graphite Ink** / **Parchment Ash** (`--muted`): Secondary copy, uppercase mono field labels, and breadcrumbs.
- **Archival Ink** / **Warm Ivory** (`--fg`): Primary headings, body copy, and ledger values.
- **Pressed Paper** / **Raised Ink** (`--hover`, `--active`): Row hover states, ghost button hover, and secondary surface interaction feedback.

### Semantic Status

- **Success** (`--success`): Healthy readiness probes and active session indicators.
- **Warning** (`--warning`): Degraded or pending operational states.
- **Error** (`--error`): Failed health probes, inline validation alerts, and destructive action buttons.
- **Info** (`--info`): Informational operational indicators matching the primary cobalt accent.

### Browser Surface Theming

- **Color scheme**: `:root` sets `color-scheme: light` and `.dark` sets `color-scheme: dark` so native scrollbars and form controls follow the explicit theme toggle.
- **Caret and selection**: `body` sets `caret-color: var(--primary)`, and `::selection` uses `var(--primary)` with `var(--primary-fg)` text.
- **Scrollbars**: Thin 8px scrollbars use `--border` thumbs over a transparent track with a 4px thumb radius.

**The Single Cobalt Accent Rule.** Cobalt is the only chromatic accent in the workspace. Use semantic green, amber, and red only for live system status, validation errors, and destructive confirmations.

## Typography

**Display & Body Font:** `Public Sans` (weights 400, 500, 600, 700, with system sans-serif fallback).
**Label & Data Font:** `JetBrains Mono` (weights 400, 500, with system monospace fallback), applied via `.mono` and `.tabular-nums`.

**Character:** `Public Sans` provides neutral, legible UI prose and headings, while `JetBrains Mono` gives configuration keys, versions, timestamps, and breadcrumbs clear mechanical alignment.

### Hierarchy

- **Display** (`600`, `24px`, `1.375` line-height): Split-screen authentication value statement on desktop.
- **Headline** (`600`, `18px` on dashboard / `20px` on auth, `1.55` line-height): Route page titles (`System Overview`, `Form Pattern`, `Account & Sessions`, `Sign in`).
- **Title** (`500`, `14px`, `1.4` line-height): Card headers, section titles, and button labels.
- **Body** (`400`, `14px`, `1.5` line-height): Form inputs, descriptions, and navigation links.
- **Label** (`500`, `12px`, `0.025em` tracking, uppercase mono): Breadcrumbs, form field labels, table keys, and metadata captions.

**The Tabular Data Rule.** Apply `.mono` and `.tabular-nums` to every system setting key, version string, timestamp, URL path, and status badge so columns align without jitter.

## Layout

The authenticated shell uses a fixed-height viewport layout (`100vh`) with independent scroll inside `<main>`.

- **Desktop Sidebar**: `240px` (`w-60`) expanded, `64px` (`w-16`) collapsed, transitioning width over `200ms`. Contains the `56px` brand header, workspace context row, primary navigation links, and user footer.
- **Top Bar**: `56px` (`h-14`) sticky header with a bottom `1px` border, mobile menu button (`md:hidden`), `workspace / <route>` mono breadcrumb, and explicit light/dark theme toggle.
- **Content Area**: Independently scrollable main region padded `16px` on mobile and `20px` on desktop (`p-4 md:p-5`). Route headers sit above a `2px` bottom rule (`border-b-2 border-c`) with `20px` vertical rhythm (`space-y-5`).
- **Mobile Navigation**: Below `768px`, the desktop sidebar hides and a left-side slide-over drawer (`w-64`) opens over a `bg-black/40` backdrop. The hamburger button enforces a `44x44px` minimum touch target.
- **Authentication Layout**: Split 50/50 screen on desktop with a `--panel` brand aside on the left and a centered `max-w-sm` form column on the right, plus a fixed top-right theme toggle.

## Elevation & Depth

Surfaces are flat at rest and communicate hierarchy through 1px borders and subtle background stepping rather than drop shadows.

- **Page to Card Step**: `--bg` (`#f6f4ee` / `#151412`) steps up to `--card` (`#ffffff` / `#1f1d1a`), bounded by `1px solid var(--border)`.
- **Page Header Rule**: Route `<header>` elements use a `2px solid var(--border)` bottom rule to anchor the page title above content cards.
- **Modal Overlay**: Centered confirmation dialogs (`DialogContent`) are the only surface permitted to cast a shadow (`shadow-lg`) above a `bg-black/50` scrim. Inputs use a subtle `shadow-sm`.

**The 1px Rule Elevation Rule.** Never add `shadow-md`, `shadow-xl`, or blurred ambient glows to cards, panels, or navigation bars. Use `border border-c` and `--panel` / `--card` stepping instead.

## Shapes

All interactive controls, cards, badges, and dialogs share a uniform `4px` (`rounded`) corner radius. Pill buttons (`rounded-full`) and large rounded cards (`rounded-xl`, `rounded-2xl`) are not used. Borders are `1px solid var(--border)` (`border-c`), except the `2px` page header underline.

## Components

### Buttons

Minimal, flat controls in `apps/web/src/components/ui/button.tsx`.

- **Shape:** Sharp 4px corners (`rounded`), `36px` default height (`h-9 px-4 py-2`), `32px` compact height (`h-8 px-3 text-xs`).
- **Primary:** `--primary` fill with `--primary-fg` text, fading to `90%` opacity on hover.
- **Outline / Secondary:** Transparent fill with `1px solid var(--border)` and `--fg` text, shifting to `--hover` on hover.
- **Destructive:** `--error` fill with `--primary-fg` text, reserved for irreversible actions like revoking all sessions.
- **Focus:** `2px` `--primary` focus ring with `2px` offset against `--bg` on `:focus-visible`.

### Cards & Ledger Panels

Flat containers in `bg-card border border-c rounded`.

- **Header:** `px-4 py-3 border-b border-c` with a `text-sm font-medium` title and optional right-aligned mono metadata or status badge.
- **Ledger Rows:** `divide-y divide-[var(--border)]` with `px-4 py-2.5` or `py-3` padding, `.hover-bg` on hover, and mono keys paired with right-aligned tabular values.
- **Footer:** Optional action bar in `bg-panel border-t border-c px-4 py-3`.

### Inputs & Forms

Stacked vertical form layout using `Input`, `Label`, and `Checkbox` primitives.

- **Label:** `text-xs mono text-muted uppercase tracking-wide` placed above the field with `mb-1.5`.
- **Input:** `h-9 w-full rounded border border-c bg-transparent px-3 py-1 text-sm text-fg`, with `--primary` 2px focus ring.
- **Validation:** Sets `aria-invalid` and `aria-describedby`, rendering an inline `role="alert"` message in `text-xs text-red-600 dark:text-red-400` directly below the input.

### Navigation

Single-level left sidebar (`SidebarNav`) and mobile slide-over (`MobileDrawer`).

- **Default Item:** `pl-3 pr-2 py-1.5 text-sm rounded text-muted hover:text-fg hover-bg`.
- **Active Item:** Solid `bg-primary text-primary-fg font-medium` fill with `aria-current="page"`.

### Dialogs & Feedback

- **Dialogs:** Radix `Dialog` centered over `bg-black/50`, `bg-card border border-c rounded p-6`, reserved strictly for destructive confirmations such as revoking all sessions.
- **Toasts:** `Sonner` toast notifications styled to match `--card`, `--border`, and `--fg`.

## Do's and Don'ts

### Do:

- **Do** use CSS custom properties (`var(--bg)`, `var(--card)`, `var(--border)`, `var(--primary)`) for all surface, border, and text colors.
- **Do** keep starter navigation and screens grounded in real, working routes (`Overview`, `Form Pattern`, `Account & Sessions`, `Sign in`, `Create account`).
- **Do** pair `.mono` and `.tabular-nums` on configuration keys, timestamps, versions, and breadcrumbs.
- **Do** enforce `4px` (`rounded`) corners and `1px solid var(--border)` structural rules across cards and inputs.

### Don't:

- **Don't** reintroduce Indigo-on-Zinc tokens, large radii (`rounded-2xl`), drop shadows on cards, or gradient backgrounds.
- **Don't** render fake KPI cards, fictional user counts, placeholder customer/order tables, or dead `#` navigation links.
- **Don't** rely on `prefers-color-scheme` alone; preserve the explicit `.dark` class toggle and `color-scheme` declarations.
- **Don't** import another feature module's `/internal/` directory when building new UI; import only from `src/modules/<feature>/index.ts`.
