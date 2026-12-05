# LaserSlicer — Implementation Plan

**Status:** Draft v1 · **Target machine:** Creality Ender 3 / Ender 3 Pro (220 × 220 mm) with a diode laser on the part-cooling fan port
**Product:** A browser-only web app that converts a raster image into laser G-code (engrave + cut), with live preview, time estimate and `.gcode` export.
**Progress:** Phase 0 ✅ scaffold · Phase 1 ✅ raster preview · Phase 2 ✅ G-code engine · Phase 3 ✅ cut tracing · Phase 4 playback implemented; machine timing pending · Phase 5 workspace polish implemented

---

## 1. Product summary

Drop an image → position it on the bed → choose engraving mode and cut paths → preview the burn → download a `.gcode` file you can print from the Ender 3 SD card.

Everything runs client-side: no uploads, no accounts, no server. The output targets Marlin-flavored G-code, defaulting to fan-port PWM (`M106 S0-255` / `M107`) so it works on a stock Ender 3 with a laser module wired to the part-cooling fan connector.

### Why fan-port PWM is the default

- Stock Ender 3 firmware has no laser feature compiled in.
- The part-cooling fan port is a MOSFET-driven PWM output; `M106 S<0-255>` gives 256 power levels.
- It can be switched fully off (`M107`), which matters for safety and for travel moves.
- Alternative flavors (`M3`/`M4`/`M5` laser mode, GRBL) remain selectable for users who flashed custom firmware.

---

## 2. Confirmed decisions

| Area | Decision |
| --- | --- |
| Stack | React + Vite + TypeScript, Tailwind CSS v4, Zustand, Vitest |
| Processing | 100% in-browser; image decode + slicing in a Web Worker |
| Output flavors | `fan` (default, M106/M107), `laser` (M3/M4/M5), `grbl` (M3/M4/M5) |
| Raster modes | Floyd–Steinberg, Atkinson, Ordered (Bayer), Threshold, Continuous grayscale |
| Cut paths | Threshold-based contour tracing (marching squares) + RDP simplification, multi-pass |
| Bed | 220 × 220 mm, front-left origin, configurable |
| Deployment | Static build (GitHub Pages / Netlify / any static host) |
| State persistence | `localStorage` for settings, last-used image stays in memory only |

---

## 3. Non-goals for v1

- No cloud storage, accounts, or job queue.
- No firmware flashing or machine control over USB/serial.
- No SVG / DXF / PDF import (backlog).
- No camera alignment, auto-focus, or fiducial detection.
- No multi-layer 3D padding or rotary attachment support.

---

## 4. Primary user flow

1. **Import** — drag/drop or pick a PNG/JPG/WebP/BMP.
2. **Place** — width in mm, X/Y offset, center or front-left anchor, rotation (90° steps).
3. **Engrave** — pick a dither mode, line spacing, dot pitch, power, feed, brightness/contrast/gamma, invert, serpentine.
4. **Cut** — enable, pick threshold, passes, power, speed, simplification.
5. **Machine** — flavor, S-max, travel feed, power scale, home X/Y, Z focus height, optional lift between passes.
6. **Preview** — bed grid, raster burn preview, cut paths, simulated head, stats (paths, length, time, file size).
7. **Export** — download `.gcode`, copy to clipboard, or inspect the first/last lines.

A persistent **safety banner** appears on first use: eye protection, ventilation, fire watch, and "test with low power on scrap".

---

## 5. Architecture

```
┌──────────────────────────── Main thread (React) ────────────────────────────┐
│  AppShell                                                                   │
│   ├─ LeftPanel      settings (import / raster / cut / machine)              │
│   ├─ PreviewStage   <canvas> bed + raster + vectors + head + ruler          │
│   └─ RightPanel     stats, warnings, G-code preview, export                 │
│                                                                             │
│  Zustand store ──(settings + source bitmap)──► Worker bridge                │
│         ▲                                          │                        │
│         └──────────── result: preview, paths, ─────┘                        │
│                       gcode, stats                                           │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                     ┌────────────────▼─────────────────┐
                     │  slicer.worker.ts                │
                     │  decode → resample → adjust →    │
                     │  dither → trace → toolpath →     │
                     │  serialize → stats               │
                     └──────────────────────────────────┘
```

**Rules**

- `src/lib/**` is pure TypeScript: no DOM, no React, deterministic, unit-tested.
- The worker owns all heavy work. The main thread never iterates millions of pixels.
- Transfer `ImageData`/`Uint8ClampedArray` buffers, never structured-clone megabyte arrays.
- The worker is the single source of truth for generated G-code; the UI only displays it.

---

## 6. Data model

```ts
// src/lib/types.ts
export type Flavor = 'fan' | 'laser' | 'grbl';
export type RasterMode = 'floyd' | 'atkinson' | 'ordered' | 'threshold' | 'grayscale';
export type Anchor = 'front-left' | 'center';

export interface BedSettings {
  widthMm: number;        // default 220
  heightMm: number;       // default 220
}

export interface Placement {
  anchor: Anchor;
  widthMm: number;        // rendered image width on the bed
  offsetXMm: number;
  offsetYMm: number;
  rotationDeg: 0 | 90 | 180 | 270;
}

export interface RasterSettings {
  enabled: boolean;
  mode: RasterMode;
  lineSpacingMm: number;  // Y advance per scan line, default 0.15
  dotPitchMm: number;     // X sample pitch, default 0.15
  powerPct: number;       // 0..100
  feedMmMin: number;      // default 3000
  brightness: number;     // -100..100
  contrast: number;       // -100..100
  gamma: number;          // 0.2..3
  invert: boolean;
  serpentine: boolean;
  minPowerPct: number;    // values below this are treated as off
  quantizeLevels: number; // grayscale mode only, 2..64
}

export interface CutSettings {
  enabled: boolean;
  threshold: number;      // 0..255 luminance cutoff for "cut here"
  invert: boolean;
  passes: number;         // 1..20
  powerPct: number;       // 0..100
  feedMmMin: number;      // default 600
  simplifyMm: number;     // RDP tolerance, default 0.08
  liftZMm: number;        // hop between contours, 0 = no hop
}

export interface MachineSettings {
  flavor: Flavor;
  sMax: number;           // 255 (fan/laser) or 1000 (grbl)
  powerScale: number;     // 0..100 global trim
  travelFeedMmMin: number;
  maxFeedMmMin: number;   // clamp to avoid losing steps
  homeXY: boolean;
  homeZ: boolean;         // default false — laser is fixed-focus
  focusZMm: number;       // Z height at which the laser is focused
  laserMode: 'M3' | 'M4'; // laser/grbl only
}

export interface SliceSettings {
  bed: BedSettings;
  placement: Placement;
  raster: RasterSettings;
  cut: CutSettings;
  machine: MachineSettings;
}

export interface SliceStats {
  rasterCells: number;
  burnCells: number;
  rasterSegments: number;
  cutContours: number;
  cutPoints: number;
  burnLengthMm: number;
  travelLengthMm: number;
  estimatedSeconds: number;
  gcodeBytes: number;
  warnings: string[];
}
```

Worker protocol:

```ts
type WorkerRequest =
  | { type: 'slice'; jobId: number; image: ImageBitmap; settings: SliceSettings }
  | { type: 'cancel'; jobId: number };

type WorkerResponse =
  | { type: 'preview'; jobId: number; raster: ImageData | null;
      contours: Float32Array[]; boundsMm: Bounds; stats: SliceStats }
  | { type: 'gcode'; jobId: number; gcode: string; stats: SliceStats }
  | { type: 'error'; jobId: number; message: string };
```

Preview and G-code are emitted in one pass but posted as two messages so the UI can paint the preview before serializing a multi-MB string.

---

## 7. Slicing pipeline

### 7.1 Decode & orient
`createImageBitmap(file)` in the worker → `OffscreenCanvas` → `getImageData`. Apply placement rotation (90° steps, exact, no resampling artifacts).

### 7.2 Physical placement

```
imageWmm  = placement.widthMm
imageHmm  = imageWmm * (srcH / srcW)
x0 = anchor === 'center' ? (bedW - imageWmm) / 2 + offsetX : offsetX
y0 = anchor === 'center' ? (bedH - imageHmm) / 2 + offsetY : offsetY
```

Reject (with a clear warning) placements that fall outside the bed; clip is **not** silent — we show the overflow amount in mm.

### 7.3 Raster grid

```
cols = max(1, ceil(imageWmm / dotPitchMm))
rows = max(1, ceil(imageHmm / lineSpacingMm))
```

For each cell `(col, row)`:
- sample at the cell center (`u = (col + .5)/cols`, `v = (row + .5)/rows`),
- note `v` is bottom-up on the bed, so `srcY = (1 - v) * srcH`,
- bilinear sample → linear luminance `0.2126R + 0.7152G + 0.0722B`,
- apply brightness → contrast → gamma → invert.

> **Implementation note (Phase 1):** the worker paints the rotated source into an `OffscreenCanvas` sized `cols × rows` with high-quality smoothing, then reads the pixels. This is equivalent to a box/bilinear resample for these downscale factors and lets the browser do the heavy filtering. Luminance is extracted from that RGBA buffer instead of sampling source pixels in a JS loop.

Memory guard: reject grids above 16 M cells with a message telling the user to increase spacing.

### 7.4 Dithering / quantization

All modes output either binary (`0 | 1`) or a quantized level map.

| Mode | Algorithm |
| --- | --- |
| `threshold` | `lum > 128` (after adjust) |
| `ordered` | 8×8 Bayer matrix, normalized offsets |
| `floyd` | Floyd–Steinberg error diffusion, serpentine scan |
| `atkinson` | Atkinson error diffusion (6/8 error distributed) |
| `grayscale` | quantize luminance into `quantizeLevels` buckets |

Serpentine traversal is used for error diffusion so seams do not stack on one side.

### 7.5 Raster toolpath (run-length)

Row by row, bottom → top. For binary maps, collapse consecutive burning cells into horizontal runs:

```
xStart = x0 + colStart * dotPitch - dotPitch / 2
xEnd   = x0 + (colEnd + 1) * dotPitch - dotPitch / 2
y      = y0 + (row + 0.5) * lineSpacing
```

`xStart`/`xEnd` are clamped to the image box so half-dots do not bleed outside the placement. Even rows run right→left when `serpentine` is on; runs are emitted in reverse order for those rows.

For `grayscale`, group runs by quantized power; each group emits `M106 S<n>` once, then its moves.

**Why run-length:** a 150 × 150 mm engraving at 0.15 mm pitch is ~1 M cells; naive 4 commands per cell ≈ 4 M lines. Runs collapse typical dithered art by 5–15×.

### 7.6 Vector tracing

1. Build a binary mask from luminance < `cutThreshold` (or > when inverted) on the **same adjusted grid used for dithering**, so the cut layer and burn preview cannot disagree.
2. Pad the mask with one ring of outside samples and run **marching squares** over every 2×2 cell. Crossings are keyed at half-cell resolution so vertices land on pixel boundaries in bed mm; saddle cases (5 and 10) are joined through the cell centre.
3. Follow degree-2 crossings into closed loops; branching or degenerate loops are discarded.
4. Split each loop at its farthest vertex, simplify both open chains with **RDP** at `simplifyMm`, then drop duplicate consecutive points, zero-area loops and contours shorter than 0.5 mm.
5. Normalize every contour to **clockwise** (negative signed area, Y up) so the serializer and preview agree.
6. Emit cut passes **after** the raster block. Per pass, each contour gets: laser off → travel → `M<on> S<power>` → `G1` through every point → closing `G1` back to the first point → laser off. An optional Z hop of `liftZMm` is emitted only when `focusZMm > 0`.
7. A cut power that maps to `S0` skips cut moves for safety and adds a warning.

Guard rails: at most 20,000 contours, 250,000 simplified points and 1,000,000 traced segments; exceeding a cap warns instead of exhausting memory. v1 does not do offsetting (kerf compensation); it is listed in the backlog.

### 7.7 Statistics

- `burnLengthMm` = Σ ON-move lengths, including every cut pass.
- `cutLengthMm` = cut perimeter × passes (the subset of `burnLengthMm` that came from cutting).
- `travelLengthMm` = Σ G0 lengths, including travel between contours/passes and the final park.
- `estimatedSeconds` = per phase (raster, cut): burn/phase feed + phase travel/travel feed, plus 0.15 s per laser on/off toggle. The raster and cut phases use their own burn feeds; travel is shared.
- `gcodeBytes` = UTF-8 byte length.

---

## 8. G-code specification

### 8.1 Common header

```gcode
; LaserSlicer v0.4.0 - Ender 3 laser
; source: photo.png (800x600 px)
; bed: 220.0 x 220.0 mm
; flavor: fan PWM (M106/M107)
; raster: floyd | pitch 0.15 mm | spacing 0.15 mm | 3000 mm/min | 60%
; cut: 2 passes @ 40% 600 mm/min | 78 contours / 2139 points
; segments: 31492 | contours: 78 | burn 21788.0 mm | travel 86170.0 mm
; estimated: 3h 08m
; verify this file on scrap before running it on hardware
G21            ; millimetres
G90            ; absolute positioning
G94            ; feed rate per minute
M107           ; laser off
```

Optional homing block:

```gcode
G28 X Y        ; home X/Y (laser fixed-focus: Z is NOT homed by default)
G1 Z2.00 F600  ; move to focus height
```

> **Safety note:** homing Z with a carriage-mounted laser can drive the bed into the module. Z homing is opt-in and marked in the UI.

### 8.2 `fan` flavor (default)

```gcode
M107
G0 X12.30 Y8.40 F6000
M106 S153          ; 60% of 255
G1 X42.10 Y8.40 F3000
M107
```

Power mapping: `S = round(powerPct / 100 * sMax * powerScale / 100)`; values below `minPowerPct` are treated as 0.

### 8.3 `laser` flavor (Marlin LASER_FEATURE)

```gcode
M5
G0 X12.30 Y8.40 F6000
M3 S153            ; or M4 for dynamic power
G1 X42.10 Y8.40 F3000
M5
```

### 8.4 `grbl` flavor

Same shape as `laser` with `S` scaled to `sMax` (default 1000) and `G21 G90 G17` preamble; `M5` to stop.

### 8.5 Footer

```gcode
M107
M5
G0 X0 Y0 F6000     ; park
M84                ; optional: disable steppers
; end
```

Only one stop command is emitted per flavor; the footer above shows the union for clarity.

---

## 9. UI design

**Theme:** dark workshop UI, amber `#ffb020` laser accent, neutral zinc surfaces, monospace for G-code.

**Desktop layout (≥ 1100 px):** 3 columns.

```
┌──────────────────────────────────────────────────────────────┐
│ Logo · flavor badge · safety chip · [Export .gcode]           │
├──────────────┬─────────────────────────────┬─────────────────┤
│ 1 Image      │                             │ Stats           │
│ 2 Engrave    │        Bed preview          │ Time / length   │
│ 3 Cut        │        (zoom, pan)          │ Warnings        │
│ 4 Machine    │                             │ G-code preview  │
│              │                             │ Export / Copy   │
└──────────────┴─────────────────────────────┴─────────────────┘
```

Mobile: stacked tabs (Settings / Preview / Output) with a sticky export bar.

**Components**

- `AppShell`, `TopBar`, `SafetyBanner`
- `ImportPanel` (dropzone, image info, replace/remove)
- `PlacementPanel` (width, offsets, anchor, rotation)
- `RasterPanel` (mode cards, spacing/pitch, power/feed, tone sliders, advanced)
- `CutPanel` (enable, threshold with live mask preview, passes, power/feed)
- `MachinePanel` (flavor, S-max, Z/focus, homing, feed clamp)
- `PreviewStage` (canvas renderer, zoom/pan, layers toggle, simulated head, scale ruler)
- `StatsPanel`, `GcodeViewer` (virtualized, first/last N lines), `ExportButton`
- `Field`, `Slider`, `NumberInput`, `Toggle`, `Segmented`, `Tooltip` primitives

**Preview renderer**

- Draw bed, grid (10 mm minor / 50 mm major), origin marker, placement box.
- Raster layer: `ImageData` at grid resolution, `imageSmoothingEnabled = false`, black with opacity based on engraving level.
- Vector layer: stroked contours in cyan.
- Simulated head: optional animation slider over normalized progress, capped at 60 fps.
- Zoom/pan via pointer events; fit-to-bed on load.

**Live update:** debounce settings 120 ms → cancel in-flight job → slice. Show a subtle "slicing" progress chip. Never block typing in number fields.

---

## 10. Milestones

| # | Milestone | Deliverables | Acceptance criteria |
| --- | --- | --- | --- |
| 0 | Docs + scaffold | This plan, `AGENTS.md`, Vite/TS/Tailwind, ESLint+Prettier, Vitest, folder layout, app shell, theme tokens | `npm run dev` shows shell; `npm run test` passes a smoke test; `npm run build` clean |
| 1 | Image + raster preview | Import, placement, resample, 5 dither modes, worker pipeline, preview canvas with bed | Photo renders as dither preview; changing spacing/mode updates in < 1.5 s for 1 M cells; 0 TS errors |
| 2 | G-code engine | 3 flavors, run-length toolpaths, stats, header/footer, export/copy | Golden-file tests for each flavor; downloaded file parses and matches preview; size/time displayed |
| 3 | Vector cutting | Marching squares, RDP, multi-pass, mask preview, cut layer toggle | Cut of a circle traces a closed contour within 0.2 mm; passes and power applied; no duplicate points |
| 4 | Machine controls + simulation | Z/focus, homing options, power scale, feed clamp, head simulation, warnings | Out-of-bed placement warns; time estimate within ±10% of a measured dry run; simulation plays smoothly |
| 5 | Polish | Persistence, presets, responsive tabs, a11y (labels, focus rings), empty/error states, PWA manifest | Lighthouse a11y ≥ 95; settings survive reload; works at 360 px wide |
| 6 | QA + deploy | README (wiring, safety, firmware notes), GitHub Pages workflow, manual test checklist | Hosted build slices and exports correctly; checklist signed off |

**Status:** Milestones 0–3 are complete. Phase 4 has toolpath playback and warnings. A measured machine dry run is pending. Phase 5 adds presets, undo, mobile views and offline installation. Phase 6 has a 0.4.0 release candidate, Pages workflow, and release checklist. Public deployment and machine verification are pending.

---

## 11. Testing strategy

**Unit (Vitest)**

- `dither.test.ts` — error diffusion conserves average luminance; Bayer tiles repeat; threshold edges.
- `trace.test.ts` — circle/square contour point counts, closure, clockwise orientation, RDP tolerance.
- `gcode.test.ts` — power rounding, clamping, flavor headers, on/off ordering, no burn during travel.
- `estimate.test.ts` — time math against hand-computed fixtures.
- `placement.test.ts` — center vs front-left, rotation, out-of-bed detection.

**Golden files** in `src/lib/__fixtures__/` for a 16×16 checkerboard → exact G-code per flavor.

**Manual machine checklist** (documented in README, not automated): air-assist on, low power (10%), scrap material, verify laser off during travel, verify origin, verify orientation (image not mirrored).

---

## 12. Performance budgets

| Metric | Budget |
| --- | --- |
| Slice 1 M raster cells | < 800 ms in worker |
| Preview repaint | < 16 ms |
| Max grid | 16 M cells (hard guard) |
| Max G-code | 64 MB (warn above 32 MB) |
| Initial JS bundle | < 250 KB gzipped |

---

## 13. Risks & mitigations

| Risk | Mitigation |
| --- | --- |
| Laser fires during travel | Emit `M107`/`M5` **before** every `G0`; unit test asserts ordering |
| Wrong S range bricks a burn | Flavor-aware defaults + explicit S-max field + low-power test instructions |
| Z homing crashes the laser | Z home off by default; warning text next to the toggle |
| Huge G-code from fine pitch | Run-length paths, grid guard, size warning, UI hint to raise pitch |
| 8-bit board serial starvation | Feed clamped; note in docs that > 4000 mm/min may stutter on stock Melzi |
| Mirroring confusion | Preview matches output exactly; orientation checklist in README |
| Worker memory | Cap grid, recycle buffers, cancel stale jobs by `jobId` |

---

## 14. Post-v1 backlog

SVG/DXF import · halftone & custom dither matrices · kerf offsetting · Z-step multi-pass · rotary · OctoPrint/Klipper upload · job presets export/import · PWA offline · i18n · G-code streaming preview with layer scrubbing.
