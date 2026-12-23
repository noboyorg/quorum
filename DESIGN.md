# QUORUM Design System (`DESIGN.md`)

Canonical UI tokens and anti-slop rules for **QUORUM v3.4** (*Autonomous Kalshi 15m Quant Terminal*).
Source of truth: [`src/index.css`](./src/index.css) and [`index.html`](./index.html).

> **North Star:** *"A ledger, not a nightclub."*
> Calm, opaque, high-contrast financial telemetry where signal edge, fill state, and risk limits read in under a second — never neon decoration.

---

## 1. Color Tokens

### Dark Mode (Default — `:root`, `[data-theme="dark"]`, `html.dark`)

| Token | Value | Usage |
|---|---|---|
| `--bg-canvas` | `#0D0D0C` | Primary app viewport and input wells |
| `--bg-surface` / `--bg-card` | `#141413` | Opaque ledger cards, panels, tables |
| `--bg-elevated` | `#1C1C1A` | Popovers, nested surfaces, hover rows |
| `--border-hairline` / `--border-subtle` | `#242422` | 1px structural dividers & card borders |
| `--text-primary` | `#F5F5F3` | Primary copy, prices, headings |
| `--text-secondary` | `#A1A09A` | Labels, metadata, table headers |
| `--text-muted` | `#8E8D86` | Disabled/tertiary metadata (contrast-checked) |
| `--accent-money` / `--accent-positive` | `#10B981` | Positive edge, YES / win states, primary CTAs |
| `--accent-loss` / `--accent-negative` | `#EF4444` | Losses, NO / stop / destructive actions |
| Shell / Splash Obsidian | `#050807` | PWA `theme-color`, `manifest.json`, Capacitor splash & status bar |

### Light Mode (`[data-theme="light"]`, `html.light`)

| Token | Value | Usage |
|---|---|---|
| `--bg-canvas` | `#FAF9F5` | Warm paper canvas |
| `--bg-surface` / `--bg-card` | `#FFFFFF` | Solid cards and tables |
| `--bg-input` | `#F3F3F0` | Input wells |
| `--bg-elevated` | `#F3F2EE` | Subtle elevated strips & skeletons |
| `--border-hairline` / `--border-subtle` | `#E5E4DF` | Crisp hairline borders |
| `--text-primary` | `#141413` | Primary ink |
| `--text-secondary` / `--text-muted` | `#575652` | Secondary/muted ink (≥ 4.5:1 on white & `#FAF9F5`) |
| `--accent-money` / `--accent-positive` | `#047857` | Darkened emerald (AA on light surfaces) |
| `--accent-loss` / `--accent-negative` | `#B91C1C` | Darkened crimson (AA on light surfaces) |

### Additive 2026 Luxury Palette (`:root`)

Restrained brand accents for hero framing, premium highlights, and active preset states:
- `--quorum-luxury-gold`: `#c8a24b` (Burnished Gold)
- `--quorum-luxury-ivory`: `#f5f1e8` (Warm Ivory)
- `--quorum-luxury-forest`: `#0f2e26` (Deep Forest)
- `--quorum-luxury-oxblood`: `#4a1723` (Oxblood)
- `--quorum-luxury-obsidian`: `#090a0b` (Obsidian)

---

## 2. WCAG AA Contrast Rules (Dark & Light)

- **Minimum contrast:** `≥ 4.5:1` for normal body/label text, `≥ 3:1` for large text (≥ 18px bold / 24px) and interactive borders/icons.
- **Filled button ink:**
  - On bright emerald (`#10B981`), use dark ink (`#04120a`), **not** white.
  - Note: Light mode CSS remaps `.text-white` to `--text-primary` except inside whitelisted solid fills (`.bg-emerald-600..800`, `.bg-red-600..800`, etc.); prefer semantic tokens (`text-[var(--text-primary)]`) or explicit high-contrast fills (`*-700` with `#FFFFFF`).
- **Focus visibility:** Never ship bare `outline-none`. Global `:focus-visible` renders a 2px offset emerald ring (`#34D399` on `#0D0D0C` in Dark Mode; `#047857` on `#FAF9F5` in Light Mode).
- **Form labels:** Every `<input>`, `<textarea>`, and `<select>` must have a paired `<label htmlFor>` (visible or `sr-only`) and/or `aria-label`. Never rely on placeholder text alone.
- **Keyboard parity:** Pure modal backdrop click-outs carry `role="presentation"`; interactive non-button containers carry `role="button" tabIndex={0}` + Enter/Space `onKeyDown` (prefer native `<button type="button">`).

---

## 3. Typography

Loaded in `index.html`:
- **`Space Grotesk`** (`500`, `600`, `700`) — Primary UI & display headings (`html, body, #root`).
- **`Plus Jakarta Sans`** (`400`, `500`, `600`, `700`) — Long-form UI/prose supporting copy.
- **`JetBrains Mono`** (`400`, `500`, `600`, `700`) — All prices, cents, probabilities, timers, P&L, and IDs via `.font-mono-num` (`font-variant-numeric: tabular-nums`).
- **Mobile iOS zoom guard:** Inputs, textareas, and selects enforce `font-size: 16px` below `768px`.

---

## 4. Surface, Glass & Responsive Ergonomics

- **Content cards are solid:** `.krypt-card` and `.krypt-card-hi` use opaque backgrounds, `1px` hairline borders, `8px` radius, `box-shadow: none`, and `backdrop-filter: none !important`.
- **Liquid Glass is scoped strictly to floating chrome:** `.liquid-glass` may only be applied to floating bars, buttons, and menus. Never nest glass on glass (`.liquid-glass button` resets `backdrop-filter: none`).
- **Viewport & safe areas:** Use `100dvh` (not `100vh`) and `env(safe-area-inset-*)` so mobile browser chrome, notches, and gesture bars never clip docks or modals.
- **Touch targets:** Minimum `44px` height on narrow mobile (`< 640px`) and `48px` on coarse pointers (`pointer: coarse`).

---

## 5. Perceived-Speed, Skeleton & Pressable UX

- **Skeleton, not spinner:** Reserve exact layout space (`min-h`) with `SkeletonBlock`, `SkeletonRow`, and `SkeletonCard` (`src/components/UiPrimitives.tsx`) or `.quorum-skeleton` shimmer (`src/index.css`) to prevent Cumulative Layout Shift (CLS).
- **Instant tactile response:** Primary buttons use `.quorum-pressable` (`transition: transform 80ms ease; :active { transform: scale(0.98) }`) or `active:scale-[0.98] transition-transform duration-75` (with `disabled:active:scale-100`).
- **Reduced motion:** Honor `@media (prefers-reduced-motion: reduce)` by disabling shimmer, press scale, and PnL glow animations.

---

## 6. Anti-Slop Rules

1. **No neon "AI slop" gradients:** Avoid cyan/magenta/bright-purple gradient fills on cards or buttons; use solid obsidian/ivory surfaces and restrained forest/emerald/slate accents.
2. **No gradient text:** Keep headings in solid `--text-primary` or solid semantic accent ink.
3. **No nested card borders:** Flatten redundant bordered boxes inside cards; separate groups with whitespace or hairline `border-t`/`border-b` rules.
4. **No unlabelled inputs or invisible focus rings:** Always pair accessible labels and `focus-visible:ring-2`.
5. **No fake telemetry or hidden states:** Clearly badge `PAPER` vs `LIVE`, `OFFLINE` vs `CONNECTED`, and never invent metrics or fallback prices as live.
6. **No external leaks in UI helpers:** Never call third-party QR image APIs or leak session URLs to external endpoints; keep assets local.
7. **Zero horizontal overflow:** Every card, form, and button group must reflow cleanly from `320px` to `1440px` (`min-w-0`, `flex-wrap`, `break-words`).
