# LaserSlicer

Browser-only image → laser G-code slicer for a **Creality Ender 3 (220 × 220 mm)** with a diode laser wired to the part-cooling fan port.

Drop a photo, tune the engraving, trace cut paths, preview on the bed, and export a `.gcode` file for the SD card. Everything runs locally in the browser — no uploads, no accounts, no backend.

> **Status: 0.4.0 release candidate.** The GitHub Pages build has been verified locally. Public deployment and target-machine timing are pending.
>
> Try the generated test card with **Try a sample image** or append **?demo=1** to the app URL.

---

## Quick start

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build
npm run test     # unit tests
npm run lint
```

The release workflow uses Node 22. Use Node 22.13 or newer within that major version.

---

## Hardware assumptions

- Ender 3 / Ender 3 Pro, 220 × 220 mm bed, front-left origin.
- Diode laser with a **TTL/PWM control input**.
- Control signal on the **part-cooling fan port**; output uses `M106 S0-255` / `M107`.
- Laser power comes from its own supply/connector — the fan port is used as the control signal, not as the laser's power source, unless your kit explicitly supports it.
- Unplug the part-cooling fan from that port while the laser is connected.
- Z is **not homed by default**: a carriage-mounted laser can crash into the bed during `G28 Z`.

If you flashed Marlin with `LASER_FEATURE`, switch the output flavor to **Marlin laser** (`M3`/`M5`). GRBL controllers use the **GRBL** flavor (`S0-1000`).

---

## RepRapFirmware output

If a known-good file begins with **M452** and places laser power on the **G1**
motion lines, select **RepRapFirmware** in **Machine settings → Output flavor**.
Enter the controller pin exactly as configured, including its polarity prefix
if present, and match its PWM frequency and S-max. Switching to this mode
turns automatic homing and focus moves off. Home the machine separately if
required and confirm the focus before starting.

## Safety

- Wear laser-rated goggles matched to your wavelength.
- Enclose or ventilate the work area; laser cutting produces fumes.
- Never leave the machine unattended while the laser can fire.
- Test on scrap at low power before burning a real piece.
- Confirm the beam is **off during travel moves** on your first run.

This tool generates G-code only. You are responsible for verifying it before running it on hardware.

---

## Arrange a job

Use **Add images** or drop image files directly on the work bed. Use **Add text**
to create an editable text object. Select an item on the bed or in **Artwork**,
drag it to move it, or use a corner handle to resize it. Drag the round handle to rotate, hold Shift to snap to 15-degree increments, or enter an angle in **Size & position**. Double-click a text object
to edit its wording.

Use **Engrave selected artwork** to choose which items engrave. In **Cut paths**,
select **Do not cut**, **Trace the artwork**, or **Cut a rectangle around it** for
each item. The rectangle follows the item's placement and size. Engraving and
cut machine settings apply to the whole job.

## Engrave in both directions

**Bidirectional engraving** is enabled by default under **Engraving**. It plans the direction of all occupied scan lines together and compares sweeps
from either end of the artwork.
Blank rows and gaps are crossed with the laser off. Turn the option off to
engrave every row left to right.

## Scan direction and drawn cuts

With **Engraving → Scan direction → Auto** and bidirectional engraving enabled,
LaserSlicer compares X and Y routes for each artwork item using burn speed,
laser-off travel and switching time. The pixel grid and artwork orientation stay
fixed. Auto uses X when dot pitch and line spacing differ, so it does not change
the programmed track spacing. Select X or Y to force that scan axis.

Use **Draw cut** above the work bed and drag a rectangle, ellipse, triangle, or
freehand outline on the grid. Releasing closes the shape. Switch back to
**Select artwork** to move images or text, and use **Cut paths** to remove drawn
shapes or change speed and passes. Drawn shapes can be exported on their own.

For an existing image or text, select it and choose **Sticker outline (outside
only)** under **Cut paths**. Set the sticker margin and threshold as needed.
Interior holes are excluded. Disconnected silhouettes remain separate unless
their margins meet. Closed cuts can start at a different point on the same
outline to shorten approaches. Their shape and order are preserved. Check the
teal cut lines before exporting.

## Engrave several surfaces

Open **Engraving surfaces** and add a named surface for each flat workpiece.
Assign the artwork that sits on each surface, then set its power, speed and
engraving pattern. Enable any combination of surfaces for one export.
Unassigned artwork uses the main engraving settings. Artwork positions and cut
settings are controlled separately, and all surfaces share the machine focus height.

## What works today

| Area | State |
| --- | --- |
| Image import (local decode) | ✅ |
| Placement: width, offsets, anchor, rotation | ✅ |
| Bed preview with 10/50 mm grid and scale bar | ✅ |
| Raster settings: 5 modes, pitch, spacing, power, feed, tone | ✅ |
| Dithering + live burn preview | ✅ Phase 1 |
| Cut settings: threshold, passes, power, feed, simplify, Z hop | ✅ Phase 3 |
| Machine settings: flavor, S-max, feeds, Z, homing | ✅ |
| Run-length toolpaths, stats, time estimate | ✅ Phase 2 |
| G-code serialization (fan / Marlin / GRBL) + export/copy | ✅ Phase 2 |
| Marching-squares cut tracing + contour preview | ✅ Phase 3 |
| Toolpath simulation | Available; measured machine timing pending |

---

## Progress

| Phase | Status | Commit |
| --- | --- | --- |
| **0 — Scaffold** | ✅ Complete | `0676b64` |
| **1 — Raster preview** | ✅ Complete | `81585e2` |
| **2 — G-code engine** | ✅ Complete | `871e839` |
| **3 — Vector cutting** | ✅ Complete | `e347963` |
| **4 — Simulation** | Playback available; machine timing pending | — |
| **5 — Polish** | Implemented | — |
| **6 — Release** | ⏳ Planned | — |

### ✅ Phase 0 — Scaffold (`0676b64`)

**Delivered**

- Vite 7 + React + TypeScript (`strict`) + Tailwind v4 dark theme.
- App shell: top bar, dismissible safety banner, three-column desktop layout, mobile-friendly scrolling.
- Zustand store with `localStorage` persistence for all settings (image itself is never persisted).
- Bed preview canvas: 220 × 220 default, 10/50 mm grid, scale bar, front-left origin marker, placement rectangle, out-of-bed overflow warning.
- Settings panels: **Image**, **Placement** (width, X/Y offsets, centre/front-left anchor, 0/90/180/270° rotation), **Engrave**, **Cut**, **Machine**.
- Machine panel: bed presets, flavor, S-max, max feed, travel feed, power scale, home X/Y, home Z, focus Z.
- 18 unit tests; `npm run build` and `npm run lint` clean.

**Key files:** `src/lib/types.ts`, `src/lib/defaults.ts`, `src/lib/placement.ts`, `src/store/useSlicerStore.ts`, `src/components/preview/render.ts`, `src/components/panels/*`.

### ✅ Phase 1 — Raster preview (`81585e2`)

**Delivered**

- Web Worker pipeline: `fetch` blob → `createImageBitmap` → rotated `OffscreenCanvas` resample → RGBA→luminance → brightness/contrast/gamma → dither → RGBA burn preview.
- Five raster modes: **Floyd–Steinberg**, **Atkinson**, **Ordered (Bayer 8×8)**, **Threshold**, **Grayscale**.
- Burn preview drawn on the bed at 1:1 cell scaling (nearest-neighbour), aligned with the placement rectangle.
- Debounced re-slicing (160 ms), stale-job cancellation, 16 M-cell hard guard, 4 M-cell performance warning.
- Live status chip (`idle` / `slicing` / `live` / `error`) and stats: cells, burn dots, coverage.
- Generated demo test card via **`/?demo=1`** or the **Load demo test card** button — tonal ramp, radial target, concentric rings, checkerboard, “LASER” text.
- Rotation verified at 90° (content and bounding box both rotate).
- 40 unit tests.

**Key files:** `src/workers/slicer.worker.ts`, `src/lib/adjust.ts`, `src/lib/dither.ts`, `src/lib/preview.ts`, `src/hooks/useSlicer.ts`, `src/store/useSliceRuntimeStore.ts`, `src/demo/generateTestCard.ts`.

### ✅ Phase 2 — G-code engine (`871e839`)

**Delivered**

- Run-length toolpaths: consecutive burning cells merge into one move; serpentine rows alternate direction; grid row 0 is mapped to the high-Y edge so output matches the preview.
- Power mapping: binary dither modes burn at full configured power; grayscale quantizes per level with a configurable minimum-power floor.
- Three output flavors:
  - **Fan PWM** — `M106 S0-255` / `M107` (default, stock Ender 3 fan port)
  - **Marlin laser** — `M3`/`M4` + `S` / `M5`
  - **GRBL** — `M3`/`M4` + `S0-1000` / `M5`
- Serializer: comment header (source, bed, mode, feeds, estimate), `G21`/`G90`/`G94`, laser-off setup, optional `G28 X Y`, optional `G28 Z`, opt-in focus-Z move, raster block, park and footer.
- Safety invariants enforced and unit-tested: laser off before every `G0`, integer `S` clamped to S-max, no Z move unless explicitly enabled and `focusZMm > 0`, non-finite coordinates throw.
- Real stats: segments, burn length, travel length, estimated time, G-code size, over-32 MB warning.
- Export: top-bar and output-panel buttons, sanitized filename, clipboard copy, head/tail G-code preview.
- Golden G-code fixtures for all three flavors (`src/lib/__fixtures__/*-6x4.gcode`).
- 81 unit tests total; build/lint clean; ~85 KB gzipped.

**Demo card result:** 703,495 cells → **31,492 runs** · 15,421 mm burn · 82,492 mm travel · **2.83 MB** · estimated **2 h 56 min** at 0.15 s per laser toggle.

**Key files:** `src/lib/raster.ts`, `src/lib/gcode.ts`, `src/lib/estimate.ts`, `src/workers/slicer.worker.ts`, `src/hooks/useExportGcode.ts`, `src/export/download.ts`, `src/components/output/StatsPanel.tsx`, `GcodePanel.tsx`.

### ✅ Phase 3 — Vector cutting (`e347963`)

**Delivered**

- Marching-squares contour tracing over the **same adjusted luminance grid the preview uses**, so cut paths line up with the burn.
- Binary cut mask from the threshold (optionally inverted); edge crossings land on pixel boundaries in bed-space millimetres.
- Loops stitched from degree-2 crossings; convex corners are chamfered by half a cell and saddle cases join through the cell centre. Every loop is normalized clockwise.
- Ramer–Douglas–Peucker simplification with a per-contour minimum length; caps on contour count (20,000), total points (250,000) and internal segments (1,000,000) with a truncation warning.
- Multi-pass cut block emitted **after** the raster block: each pass repeats every contour at the configured cut power/feed and closes back to its first point.
- Optional Z hop between contours, emitted only when `liftZMm > 0` and `focusZMm > 0` (absolute Z: up to `focusZ + hop`, back to `focusZ`); otherwise hops are skipped with a warning.
- Cut power mapping to `S0` skips cut moves for safety and warns.
- Stats/ETA: contour count, points, cut length, separate raster/cut burn feeds and a shared travel feed.
- Preview: cyan contour overlay drawn with the same mm→px transform as the burn preview.
- Golden fixture for a raster + cut square; **109 unit tests**; build/lint clean; ~85 KB gzipped.

**Demo card with cut on (threshold 96, 2 passes):** 78 contours · 2,139 points · 6,367 mm of cut across two passes · 21,788 mm total burn · 86,170 mm travel · **2.24 MB** · estimated **3 h 08 min**. Cutting stays off by default, including the demo.

**Key files:** `src/lib/trace.ts`, `src/lib/cut.ts`, `src/lib/gcode.ts`, `src/lib/estimate.ts`, `src/lib/raster.ts`, `src/workers/slicer.worker.ts`, `src/components/preview/PreviewStage.tsx`, `src/components/preview/render.ts`, `src/components/panels/CutPanel.tsx`, `src/components/output/StatsPanel.tsx`.

### Phase 4 — Toolpath simulation

Choose **Simulate toolpath** on the work bed. Play, pause, or scrub through the
exported engraving moves, cut passes, Z moves, and final park move. The head and
active line distinguish engraving, cutting, and laser-off travel. Change playback
speed without changing the G-code.

The estimate uses emitted coordinates, clamped feed rates, and the **Laser toggle
delay** in **Machine settings**. The default delay is 0.15 seconds per transition.
Homing time, acceleration, and firmware delays are outside the estimate. The
head starts at the job origin. A measured dry run with laser emission disabled is
still needed to verify timing on the target machine.

### Phase 5 — Workspace polish

- **Job presets** save engraving and cut settings. **Surface presets** save a
  workpiece's engraving power, speed and pattern. Presets stay in this browser.
- **Undo** and **Redo** cover artwork edits, removal, placement and settings.
  Use the workspace buttons or Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z. Artwork and its
  edit history are kept for the current session.
- On phones, use **Setup**, **Work bed** and **Output** to move between views.
  The workspace supports keyboard navigation, visible focus and reduced motion.
- An HTTPS or localhost production build caches the app, worker and fonts for
  use offline. Open it online once and wait for **Ready to use offline** in
  Setup. Install from the browser's menu or use the install button when offered.

### Phase 6 — Release

- GitHub Pages workflow builds for the configured URL path, runs lint and tests,
  and checks the compiled assets after deployment.
- [Release notes and the machine checklist](RELEASE.md) cover the browser smoke
  test, machine timing acceptance, and publishing the 0.4.0 release.
- The public deployment and target-machine timing test are pending.

### Known limitations

- Cut paths trace the **raster grid resolution** (0.15 mm default), not native vector source pixels; detail below one cell is lost.
- No kerf compensation/offsetting yet — the traced line is the cut line.
- ETA uses exported speeds and a configurable switching allowance. It excludes homing time and acceleration.
- Artwork and history are cleared on reload. Settings and presets are saved in the browser.
- The G-code panel shows header, first burns and footer only — full files can be several MB.

---

## Architecture

```
React UI ── Zustand store ──► Web Worker (decode → resample → dither → trace → serialize)
   │                              │
   └──── preview canvas ◄─────────┘
```

- `src/lib` — pure, deterministic domain logic (unit tested): tone mapping, dithering, preview encoding, placement, run-length toolpaths, G-code serialization, time estimates.
- `src/workers` — the only place that touches pixels; decodes, resamples, dithers, builds the path and posts the preview plus G-code.
- `src/export` — browser-only download helpers.
- `src/demo` — canvas-generated test card (DOM-dependent).
- `src/components` — UI primitives, panels, preview renderer, output panels.
- No network calls at runtime.

Full details: `IMPLEMENTATION_PLAN.md`. Contributor/agent rules: `AGENTS.md`.

---

## Toolchain notes

- Vite 7 + Vitest 3 are pinned for Node 23 compatibility.
- React Fast Refresh uses `@vitejs/plugin-react-swc` (SWC) instead of the Babel-based plugin.
- Tailwind CSS v4 via `@tailwindcss/vite`.
