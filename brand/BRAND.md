# adrar brand specification

This document is the single source of truth for the **adrar** visual identity, tokens, typography, motion, Tifinagh usage and assets. All colour hex values, geometry, animations and visual implementations in the application, website, documentation and repository must come from this specification and its reference boards in [reference/](./reference/).

---

## 1. Symbol

The **adrar** symbol combines two strokes on a `64 × 64` unit viewBox (`16 × 16` grid of `4`-unit modules):

- **Circle (`ⵔ`)**: `cx="32"`, `cy="32"`, `r="14"` (`3.5` modules), `fill="none"`, `stroke-width="5"` (`1.25` modules). Represents the Tifinagh letter `ⵔ`, the *r* of `adrar`.
- **Vertical stroke**: `x1="32"`, `y1="10"`, `x2="32"`, `y2="54"` (`11` modules, spanning rows `2.5` to `13.5`), `stroke-width="5"` (`1.25` modules), `stroke-linecap="round"`. Represents the mountain axis and the terminal cursor.
- **Layering**: the vertical stroke is drawn **in front of** the circle (`<circle>` followed by `<line>`).

### Clear space and minimum size

- **Clear space**: at least the radius of the circle (`14` viewBox units; `0.22 ×` the symbol bounding size, shown as `44 px` padding around a `120 px` symbol on the logo board) on all four sides. Nothing may enter this zone.
- **Minimum size**:
  - Symbol alone: **`16 px`** (`16 × 16 px`). At `16 px`, increase stroke width from `1.25` modules (`5` units) to **`2` modules (`8` units)** so the stroke and ring remain legible (and `6` units around `26–32 px` UI icons).
  - Horizontal lockup (symbol + wordmark): **`80 px`** minimum total width.

### Symbol colour variants

| Variant | File | Circle (`ⵔ`) | Vertical stroke | Background context |
| --- | --- | --- | --- | --- |
| **Light** | [symbol-light.svg](./symbol-light.svg) | Ocre `#B45309` | Tinta `#1C1712` | Light surfaces (`#FAF6F1`, `#FFFFFF`) |
| **Dark** | [symbol-dark.svg](./symbol-dark.svg) | Oro `#E0A84E` | Hueso text `#F3EDE6` | Dark surfaces (`#1C1712`, `#231D17`, `#14100C`) |
| **Monochrome** | [symbol-mono.svg](./symbol-mono.svg) | `currentColor` (`#1C1712` default) | `currentColor` (`#1C1712` default) | Single-ink print, masks, or `#FAF6F1` on `#B45309` |

### Tifinagh collision rule and misuse

- The complete symbol (circle crossed by a vertical line) matches the Tifinagh letter **`ⵀ`** (*h*). Therefore, **never place the symbol inline inside Tifinagh text**.
- **Never rotate** the symbol: the axis stroke is always vertical.
- **Never fill** the circle.
- **Never invert** circle and stroke colours (the circle carries the brand accent; the stroke carries the ink).

### Secondary motif (`ⴷ`)

- The Tifinagh letter **`ⴷ`** (shaped like a mountain peak) is the secondary brand motif.
- Use `ⴷ` for decorative bullets, section eyebrow markers, dividers and documentation chapter marks (`Adrar-logo`, `Adrar-web`, `Adrar-docs`).

---

## 2. Wordmark and lockups

- **Wordmark**: `adrar` is **always lowercase** (never `Adrar` or `ADRAR`).
- **Font**: `Space Grotesk`, weight `700` (Bold), `letter-spacing: -0.03em` (`-3%`).
- **Primary lockup (horizontal)**: symbol on the left, `adrar` wordmark on the right (`12 px` gap at `48 px` symbol / `44 px` wordmark in [Adrar-logo.png](./reference/Adrar-logo.png)). Provided in [lockup-horizontal-light.svg](./lockup-horizontal-light.svg) and [lockup-horizontal-dark.svg](./lockup-horizontal-dark.svg), alongside standalone [wordmark-light.svg](./wordmark-light.svg) and [wordmark-dark.svg](./wordmark-dark.svg).
- **Vertical lockup with Tifinagh** (for brand/README headers): symbol centered (`52 px`), `adrar` (`34 px`, `Space Grotesk 700`, `-0.03em`), and `ⴰⴷⵔⴰⵔ` below (`15 px`, `Noto Sans Tifinagh`, `letter-spacing: 0.14em`, `#B45309` in light / `#E0A84E` in dark).

> [!NOTE]
> Because vector outline conversion tools are not used in this repository, `wordmark-*.svg`, `lockup-horizontal-*.svg` and `social-preview-*.svg` render text with SVG `<text>` using `font-family: 'Space Grotesk', system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif` (and `Inter` fallback stack for metadata lines).

---

## 3. Colour palette

### Interface colours

| Role | Light | Dark | Notes |
| --- | --- | --- | --- |
| **Background** | Hueso `#FAF6F1` | Tinta `#1C1712` | Primary page canvas |
| **Surface** | `#FFFFFF` | `#231D17` | Cards, panels, headers |
| **Border** | `#E7DED3` | `#3A3027` | Hairlines and card borders |
| **Text** | Tinta `#1C1712` | Hueso text `#F3EDE6` | Primary headings and copy |
| **Secondary text** | `#4A3D31` / `#6B5A4A` | `#CDBFB0` / `#A8998A` | Body copy (`#4A3D31` / `#CDBFB0`), muted metadata (`#6B5A4A` / `#A8998A`) |
| **Brand** | Ocre `#B45309` | Oro `#E0A84E` | Primary accent, symbol ring |
| **Links** | Siena `#92400E` | Oro `#E0A84E` | Hyperlinks (`#78350F` / `#F0C27A` hover on boards) |

Additional supporting tokens defined on the design boards (`Adrar-color`, `Adrar-uso`, `Adrar-home`, `Adrar-docs`):

- **Soft surface**: `#F3ECE3` (light) / `#2A221A` (dark); **deep surface / terminal**: `#14100C` (dark).
- **Soft accent fill**: `#FBEFE2` (border `#E3C3A0`, light) / `#2E2215` (border `#6B4A22`, dark).
- **Subtle border / divider**: `#EFE6DB` (light) / `#2E261E` (dark); **input border**: `#D6C8B8` (light) / `#4A3B2C` (dark).

### State colours

| State | Light | Dark | Board badge tint (light / dark) |
| --- | --- | --- | --- |
| **Working** (ocre / oro) | `#B45309` | `#E0A84E` | `#FBEFE2` (text `#92400E`) / `#2E2215` |
| **Waiting for you** (añil) | `#2F5D8A` | `#8DB4DC` | `#E6EEF6` (text `#2F5D8A`, border `#B9CDE3`) / `#1E2A36` (border `#3E5A78`) |
| **Done** (oliva) | `#4D7C0F` | `#A3C76A` | `#EDF3E3` (text `#3F6212`) / `#231D17` |
| **Error** (arcilla) | `#8F1D14` | `#E5675A` | `#F7E4E1` (text `#8F1D14`) / `#231D17` |
| **Free** (piedra) | `#8A7B6C` | `#8A7B6C` *(board: `#7A6C5E`)* | Neutral text label (`#6B5A4A` / `#A8998A`) |
| **Paused / reconnecting** (arena) | `#CDBFB0` | `#CDBFB0` | See WCAG contrast warning below |

On dark backgrounds (`Adrar-estados`), the dimmed `offline` circle (`.co`) uses `#6B5A4A`, secondary dimmed strokes (`.lf`) use `#A8998A`, and empty track rings (`.dim`) use `#3A3027`.

### WCAG 2.1 contrast ratios

All ratios below were computed directly from the sRGB hex values (`>= 4.5:1` passes WCAG AA normal text; `>= 3.0:1` passes AA large text and WCAG 1.4.11 non-text UI graphics).

#### Light mode pairs

| Foreground | On Hueso `#FAF6F1` | On Surface `#FFFFFF` | On Soft `#F3ECE3` | On Accent Soft `#FBEFE2` | Result |
| --- | --- | --- | --- | --- | --- |
| `#1C1712` (tinta) | `16.53:1` | `17.79:1` | `15.18:1` | `15.71:1` | AA |
| `#4A3D31` (secondary 1) | `9.74:1` | `10.48:1` | `8.95:1` | `9.26:1` | AA |
| `#6B5A4A` (secondary 2) | `6.12:1` | `6.59:1` | `5.62:1` | `5.82:1` | AA |
| `#B45309` (ocre) | `4.67:1` | `5.02:1` | `4.28:1` | `4.43:1` | AA on `#FAF6F1`/`#FFFFFF`; AA-large/UI only on soft fills |
| `#92400E` (siena, links) | `6.59:1` | `7.09:1` | `6.05:1` | `6.26:1` | AA |
| `#2F5D8A` (añil) | `6.39:1` | `6.88:1` | `5.87:1` | `6.07:1` | AA (also `5.87:1` on `#E6EEF6`) |
| `#4D7C0F` (oliva) | `4.64:1` | `4.99:1` | `4.26:1` | `4.41:1` | AA on `#FAF6F1`/`#FFFFFF`; use `#3F6212` on `#EDF3E3` (`6.25:1` on `#F3ECE3`) |
| `#8F1D14` (arcilla) | `8.29:1` | `8.92:1` | `7.61:1` | `7.88:1` | AA (also `7.28:1` on `#F7E4E1`) |
| `#8A7B6C` (piedra) | `3.80:1` | `4.09:1` | `3.49:1` | `3.62:1` | **Below AA normal text**; passes `3.0:1` UI/icon graphics only |
| `#CDBFB0` (arena) | `1.67:1` | `1.80:1` | `1.53:1` | `1.59:1` | **FAIL** (`< 3.0:1`) on all light surfaces |

#### Dark mode pairs

| Foreground | On Bg `#1C1712` | On Surface `#231D17` | On Deep `#14100C` | On Accent Soft `#2E2215` | Result |
| --- | --- | --- | --- | --- | --- |
| `#F3EDE6` (hueso text) | `15.30:1` | `14.34:1` | `16.29:1` | `13.33:1` | AA |
| `#CDBFB0` (secondary 1 / arena) | `9.89:1` | `9.27:1` | `10.53:1` | `8.61:1` | AA |
| `#A8998A` (secondary 2) | `6.43:1` | `6.02:1` | `6.84:1` | `5.60:1` | AA |
| `#E0A84E` (oro) | `8.37:1` | `7.84:1` | `8.91:1` | `7.29:1` | AA |
| `#8DB4DC` (añil dark) | `8.21:1` | `7.70:1` | `8.74:1` | `7.15:1` | AA (also `6.73:1` on `#1E2A36`) |
| `#A3C76A` (oliva dark) | `9.26:1` | `8.68:1` | `9.86:1` | `8.07:1` | AA |
| `#E5675A` (arcilla dark) | `5.44:1` | `5.10:1` | `5.79:1` | `4.73:1` | AA |
| `#8A7B6C` (piedra) | `4.35:1` | `4.07:1` | `4.63:1` | `3.78:1` | AA on `#14100C`; **below `4.5:1`** on `#1C1712`/`#231D17` (passes `3.0:1` UI) |
| `#7A6C5E` (piedra board) | `3.50:1` | `3.28:1` | `3.73:1` | `3.05:1` | **Below `4.5:1`**; passes `3.0:1` UI graphics only |
| `#6B5A4A` (offline `.co`) | `2.70:1` | `2.53:1` | `2.87:1` | `2.35:1` | **FAIL** (`< 3.0:1`) — decorative dimmed ring only; axis uses `#A8998A` (`6.02–6.84:1`) |

#### High-contrast button and monochrome pairs

- `#FAF6F1` on `#1C1712`: `16.53:1` (AA)
- `#FAF6F1` on `#B45309` (monochrome lockup on ocre): `4.67:1` (AA; note `#FBEFE2` caption on `#B45309` in `Adrar-logo` is `4.43:1`, just below `4.5:1`)
- `#1C1712` on `#E0A84E` (primary dark button): `8.37:1` (AA)
- `#14100C` on `#8DB4DC` (waiting reply button dark): `8.74:1` (AA)
- `#FFFFFF` on `#2F5D8A` (waiting reply button light): `6.88:1` (AA)

> [!WARNING]
> **Pairs below WCAG AA (`4.5:1`)**:
> 1. **`arena #CDBFB0` on light surfaces (`1.53–1.80:1`)** fails both text (`4.5:1`) and UI graphics (`3.0:1`) contrast. Never use `#CDBFB0` for text or foreground strokes in light mode; use `#6B5A4A` for text and `#8A7B6C` (or `#6B5A4A`) for light-mode paused/reconnecting icons.
> 2. **`piedra #8A7B6C` (`3.49–4.35:1` on most surfaces)** and **`#7A6C5E` (`3.05–3.73:1`)** pass non-text UI contrast (`>= 3.0:1`) but fail `4.5:1` for small text. Always render state labels in `#6B5A4A`/`#4A3D31` (light) or `#A8998A`/`#CDBFB0` (dark), never `#8A7B6C`.
> 3. **Ocre `#B45309` and oliva `#4D7C0F` on soft tinted backgrounds (`#F3ECE3`, `#FBEFE2`)** sit at `4.26–4.43:1`; use `siena #92400E` (`6.05–6.26:1`) and `#3F6212` (`6.25:1`) for small text and links on tinted surfaces.

---

## 4. Typography

| Role | Family | Fallback stack | Purpose |
| --- | --- | --- | --- |
| **Display & headings** | `Space Grotesk` | `system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif` | Wordmark (`700`), hero titles, section headings |
| **UI & body** | `Inter` | `system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif` | Controls, labels, prose, navigation |
| **Code & terminal** | `JetBrains Mono` | `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` | CLI commands, branch names, counters, hex values |
| **Tifinagh** | `Noto Sans Tifinagh` | `sans-serif` | Brand wordmark `ⴰⴷⵔⴰⵔ`, chapter marks (`ⴰ`–`ⴽ`), the three confirmed greetings, secondary motif `ⴷ` |

### Type scale from the boards

#### Core specification scale ([Adrar-color.png](./reference/Adrar-color.png))

| Token / Level | Font & weight | Size | Line height | Letter spacing | Example usage |
| --- | --- | --- | --- | --- | --- |
| **Hero / Display** | `Space Grotesk 700` | `64 px` | `1.0` | `-0.03em` | Display headlines |
| **Section title** | `Space Grotesk 600` | `32 px` | `1.1–1.2` | `-0.02em` | Section headers |
| **Subtitle** | `Inter 600` | `18 px` | `1.4–1.5` | `normal` | Card/session subheadings |
| **Body** | `Inter 400` | `15 px` | `1.5` | `normal` | Standard UI copy |
| **Code** | `JetBrains Mono 400` | `14 px` | `1.7–1.9` | `normal` | Inline code and commands |
| **Tifinagh mark** | `Noto Sans Tifinagh 400` | `26 px` | `1.0` | `0.12em` | Decorative brand mark (`ⴰⴷⵔⴰⵔ`) |

#### Responsive & surface sizes observed across boards

- **Landing hero (`Adrar-web`)**: `76 px` desktop (`line-height: 0.98`, `-0.04em`), `42 px` mobile (`line-height: 1.02`), lead `21 px` desktop / `18 px` mobile.
- **App Home greeting (`Adrar-home`)**: `56 px` desktop (`line-height: 1.05`, `-0.03em`), `38 px` mobile; greeting Tifinagh `22 px` (`letter-spacing: 0.12em`).
- **Docs & Board H1 (`Adrar-docs`, `Adrar-logo`, `Adrar-estados`)**: `56 px` (boards) / `52 px` (docs, `line-height: 1.0`, `-0.03em`); docs H2 `28 px` (`Space Grotesk 600`, `-0.02em`).
- **Feature / card titles**: `24 px` (`Adrar-web` feature cards), `22 px` (`Adrar-movimiento` / `Adrar-uso`), `21 px` (`Adrar-estados` state titles / app wordmark), `16–17 px` (`Inter 600`, Home cards).
- **Eyebrow / section labels**: `14 px` (`0.14em` uppercase on spec boards), `13 px` (`0.12em` uppercase on Home), `12 px` (`0.14em` uppercase in docs sidebar).
- **UI & captions**: `14 px` (buttons, nav metadata), `13 px` (badges, secondary labels), `12 px` (compact tags, Tifinagh greeting above small headings).

---

## 5. Motion

### Brand animation (`ⴰ → ⵔ`)

From [Adrar-movimiento.png](./reference/Adrar-movimiento.png) and [logo-animated.svg](./logo-animated.svg):

1. The small circle **`ⴰ`** (`transform: scale(0.4)`, `stroke-width: 12.5px`) holds briefly (`0%–15%`), then grows smoothly into **`ⵔ`** (`transform: scale(1)`, `stroke-width: 5px`) by `45%`.
2. The vertical axis stroke appears at the centre (`48%–52%`, `opacity: 0 → 1`, `stroke-dasharray: 0 100`, `stroke-dashoffset: -22`) and draws outward across the full height (`y: 10 → 54`, `stroke-dasharray: 44 100`, `stroke-dashoffset: 0`) by `90%–100%`.
3. **Timing & easing**: `5s cubic-bezier(0.6, 0, 0.2, 1) infinite alternate`.

Other motion patterns on `Adrar-movimiento`:

- **Startup draw** (`dr` / `gr`): `4s ease-in-out infinite` on the board (play once in `< 1.5 s` on app launch).
- **Wordmark morph** (`ⴰⴷⵔⴰⵔ → adrar`, `tf` / `la`): `5s ease-in-out infinite both` (`0.12s` per-letter stagger; `6s` / `0.15s` stagger on `Adrar-web`).
- **Loading arc** (`sp`): `1.1s linear infinite` (`stroke-dasharray: 26 62`).
- **Working breath** (`br`): `2.4s ease-in-out infinite` (`opacity: 0.35 ↔ 1`).
- **Waiting cursor** (`bl`): `1.1s steps(1) infinite` (`opacity: 1 ↔ 0.12`).

### State symbol model

Every agent status indicator uses the `adrar` symbol instead of static status dots (`#173`).

- **Base → State → Base**: every icon starts in the static rest symbol (dark: `#E0A84E` ring, `#F3EDE6` axis; light: `#B45309` ring, `#1C1712` axis). On entering a state (`.on`), it transitions smoothly over **`0.7s`–`1.0s`** (`stroke/fill/opacity .7s ease`, `transform/stroke-width .9s cubic-bezier(.4,0,.2,1)`, `stroke-dasharray/dashoffset 1s cubic-bezier(.6,0,.2,1)`), runs its state animation while active, and transitions back to the base symbol when the state ends.
- Source CSS and SVGs live unchanged in [states/states.css](./states/states.css) and [states/states.html](./states/states.html).

### State → animation mapping (`#173` / `Adrar-estados`)

| App state | Board state | Chosen variant | Colour (light / dark) | Key classes in `states/states.css` |
| --- | --- | --- | --- | --- |
| `working` | Trabajando | **Respiración** | `#B45309` / `#E0A84E` | `.a-bre` (`bre` 3s) |
| `waiting for you` | Te espera | **Trazo en tres** | `#2F5D8A` / `#8DB4DC` | `.cw`, `.h`, `.x.a-stk` (`stk` 1.4s, `0 / .18s / .36s`) |
| `permission menu` | Pide permiso | **Cerradura** | `#2F5D8A` / `#8DB4DC` | `.cw`, `.x`, `.kh` |
| `unread / new message` | Nuevo mensaje | **Insignia** | `#2F5D8A` / `#8DB4DC` badge | `.bd` (`scale(0 → 1)` `.6s cubic-bezier(.34,1.56,.64,1)`) |
| `free` | Libre | **Vuelta a la ⴰ** | `#8A7B6C` / `#8A7B6C` | `.cf.sa`, `.lf.ta` |
| `paused / skipped` | En pausa | **Pausa** | `#6B5A4A` / `#CDBFB0` *(note light WCAG)* | `.cs`, `.z1`, `.z2` |
| `scheduled` | Programado | **Manecilla** | `#B45309` / `#E0A84E` | `.a-tick`, `.hd` (`rot` 6s `steps(12)` 1s) |
| `uploading` | Subiendo | **Ascenso** | `#B45309` / `#E0A84E` | `.dl`, `.x.a-clm` (`clm` 1.6s) |
| `open on the PC` | Abierto en el PC | **Reflejo** | `#1C1712` / `#F3EDE6` | `.a-mir` (`mir` 3.6s) |
| `reconnecting` | Reconectando | **Señal** | `#6B5A4A` / `#CDBFB0` *(note light WCAG)* | `.h`, `.x.a-rot2` (`rot` 2.2s linear) |
| `offline` | Sin conexión | **Corte** | `#6B5A4A` ring / `#A8998A` axis | `.dg`, `.co`, `.lf.u1`, `.lf.u2` |
| `done / completed` | Terminado | **Cumbre** | `#4D7C0F` / `#A3C76A` | `.cd`, `.fl`, `.a-flg` (`flg` 1.6s, 1.2s delay) |
| `failed / error` | Error | **Sacudida** | `#8F1D14` / `#E5675A` | `.a-shk`, `.ce` (`shk` 2.4s) |
| `session closed` | Sesión cerrada | **Cierre** | `#8A7B6C` / `#8A7B6C` | `.cl`, `.cf.sa`, `.lf.ta` |
| `loading` | Cargando | **Arco elástico** | `#B45309` / `#E0A84E` | `.h`, `.x.a-md` (`rot` 1.6s + `mdd` 1.6s) |

### Reduced motion (`prefers-reduced-motion`)

- Under `@media (prefers-reduced-motion: reduce)`, all CSS `@keyframes` animations stop (`animation: none !important` in `logo-animated.svg` and `states.css`, plus `transition: none !important` in `states.css`).
- In the UI, animated state symbols show their static target state colour only (no continuous loops) when `prefers-reduced-motion` is active or the performance tier is low.

---

## 6. Tifinagh

### Chapter letters (`Adrar-docs`)

Documentation chapters are marked in strict Tifinagh alphabetical order:

```
ⴰ  ⴱ  ⴳ  ⴷ  ⴻ  ⴼ  ⴽ
```

Mapped to the seven documentation chapters:

1. `ⴰ` — Quick start
2. `ⴱ` — Installation
3. `ⴳ` — Configuration
4. `ⴷ` — Automations
5. `ⴻ` — Extensions
6. `ⴼ` — Security
7. `ⴽ` — FAQ

### Confirmed greetings (`Adrar-saludos`)

Only three verified Amazigh words are permitted in product copy, paired with the primary English or Spanish phrase:

| Tifinagh | Transliteration | Meaning | Permitted placement |
| --- | --- | --- | --- |
| **`ⴰⵣⵓⵍ`** | `azul` | "hello" | App Home, above time-of-day greetings ("Good morning", "Good afternoon", "Buenos días", etc.) |
| **`ⴰⵏⵙⵓⴼ`** | `ansuf` | "welcome" | First-access token welcome screen, above "Welcome" / "Te damos la bienvenida" |
| **`ⵜⴰⵏⵎⵎⵉⵔⵜ`** | `tanmmirt` | "thank you" | README *Thanks* heading and website/documentation footer |

### Greeting and copy rules

- **At most one greeting per screen**, placed only above a short greeting heading (`6 px` gap).
- **Never** inside a sentence, and **never** in buttons, alerts, error banners or agent states.
- **Scale & colour**: `40%` of the greeting phrase font size (e.g. `22 px` above `56 px`, `16 px` above `34 px`, `12 px` above `24–28 px`), in ocre (`#B45309`, light) or oro (`#E0A84E`, dark), with `letter-spacing: 0.12em`.
- **Accessibility**: always set `aria-hidden="true"` on the Tifinagh greeting so assistive technologies read only the primary English or Spanish heading.
- **Unverified phrases**: do not add other greetings (such as "good morning" or "see you soon") without native-speaker review.
- **Naming**: always write `adrar` in lowercase. Copy must never mention any previous project name or any mountain-range name.

---

## 7. Repository assets and discrepancies

### Asset inventory

- Symbols: [symbol-light.svg](./symbol-light.svg), [symbol-dark.svg](./symbol-dark.svg), [symbol-mono.svg](./symbol-mono.svg)
- Wordmark & horizontal lockups: [wordmark-light.svg](./wordmark-light.svg), [wordmark-dark.svg](./wordmark-dark.svg), [lockup-horizontal-light.svg](./lockup-horizontal-light.svg), [lockup-horizontal-dark.svg](./lockup-horizontal-dark.svg)
- App icon: [app-icon.svg](./app-icon.svg) (rounded tile on soft surface `#F3ECE3`) and [app-icon-maskable.svg](./app-icon-maskable.svg) (full bleed; the symbol stays inside the maskable safe circle). The app serves them as PNG (`ui/icons/`: 180 Apple touch, 192, 512, maskable 512) and uses `ui/icons/icon.svg`, the 16 px optical symbol (`r 15`, stroke `8`) that follows the light or dark scheme, as the tab icon.
- Animated brand logo: [logo-animated.svg](./logo-animated.svg) (pure CSS, `prefers-color-scheme: dark` and `prefers-reduced-motion: reduce`)
- GitHub App logo (`1024 × 1024`, GitHub does not accept SVG): [github-app-logo.png](./github-app-logo.png), rendered from `app-icon.svg` with `rsvg-convert -w 1024 -h 1024`
- Social previews (`1280 × 640`): [social-preview-light.svg](./social-preview-light.svg), [social-preview-light.png](./social-preview-light.png), [social-preview-dark.svg](./social-preview-dark.svg), [social-preview-dark.png](./social-preview-dark.png)
- State animations: [states/states.css](./states/states.css), [states/states.html](./states/states.html)
- Design boards: 31 screenshots and issue mapping in [reference/README.md](./reference/README.md)

### Issue vs. board discrepancies

Where issue `#169` and an individual board differ, **issue `#169` governs**:

1. **Free (`piedra`) in dark mode**: issue `#169` sets `#8A7B6C` for both light and dark; `Adrar-color` lists `#7A6C5E` in dark mode while `Adrar-estados` uses `#8A7B6C` (`.cf`).
2. **Paused / reconnecting (`arena` `#CDBFB0`)**: listed in `#169` for both light and dark, omitted from `Adrar-color`, and used in `Adrar-estados` (dark-only). In light mode `#CDBFB0` fails WCAG contrast (`1.67:1` on `#FAF6F1`), so light UI must substitute `#6B5A4A` / `#8A7B6C`.
3. **Links in light mode**: `#169` and most boards specify `siena #92400E`; `Adrar-home-claro` sets `a { color: #B45309 }`. Use `#92400E` for text links.
4. **Symbol stroke & radius variations**: canonical assets use `r="14"`, `stroke-width="5"`, `y1="10"`–`y2="54"` per `#169` and `Adrar-logo`/`Adrar-estados`; optical sizes on boards adjust stroke (`5.5`–`9`) and `r` (`14.5`–`15`) at `16–32 px`. `Adrar-web` and `Adrar-repo` also add a bottom overlap `<path>` arc in front of the line, whereas `Adrar-logo` and `Adrar-movimiento` keep the line in front.
5. **State count copy**: `Adrar-estados` intro text reads "Catorce estados" (fourteen), while the grid actually defines **15** states matching `#173`.
6. **Social preview footer & watermark**: `Adrar-uso` shows the faint symbol watermark (`opacity: 0.12`) whereas `Adrar-repo` shows a faint `ⵔ` glyph; `social-preview-*.svg` uses the vector symbol watermark from `Adrar-uso` with English metadata copy (`Claude Code · Codex · Gemini · local, nothing to install`).
