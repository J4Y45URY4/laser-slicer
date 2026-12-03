# LaserSlicer

Browser-only image → laser G-code slicer for a **Creality Ender 3 (220 × 220 mm)** with a diode laser wired to the part-cooling fan port.

Drop a photo, tune the engraving, trace cut paths, preview on the bed, and export a `.gcode` file for the SD card. Everything runs locally in the browser — no uploads, no accounts, no backend.

> **Status: Phase 2 — real G-code.** Image import, placement, five dither modes, live burn preview, run-length toolpaths, three output flavors and `.gcode` export all work. Cut tracing arrives in Phase 3. See [Progress](#progress) for the full roadmap and `IMPLEMENTATION_PLAN.md` for the architecture.
>
> Try it instantly with the generated test card: **`/?demo=1`** or the **Load demo test card** button.

---

## Quick start

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build
npm run test     # unit tests
npm run lint
```

Node 20.19+ or 22.12+ (developed on Node 23.2).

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

## Safety

- Wear laser-rated goggles matched to your wavelength.
- Enclose or ventilate the work area; laser cutting produces fumes.
- Never leave the machine unattended while the laser can fire.
- Test on scrap at low power before burning a real piece.
- Confirm the beam is **off during travel moves** on your first run.

This tool generates G-code only. You are responsible for verifying it before running it on hardware.

---

## What works today

| Area | State |
| --- | --- |
| Image import (local decode) | ✅ |
| Placement: width, offsets, anchor, rotation | ✅ |
| Bed preview with 10/50 mm grid and scale bar | ✅ |
| Raster settings: 5 modes, pitch, spacing, power, feed, tone | ✅ |
| Dithering + live burn preview | ✅ Phase 1 |
| Cut settings: threshold, passes, power, feed | ✅ settings only |
| Machine settings: flavor, S-max, feeds, Z, homing | ✅ |
| Run-length toolpaths, stats, time estimate | ✅ Phase 2 |
| G-code serialization (fan / Marlin / GRBL) + export/copy | ✅ Phase 2 |
| Marching-squares cut tracing | ⏳ Phase 3 |
| Head simulation, presets, PWA | ⏳ Phase 4–5 |

---

## Progress

| Phase | Status | Scope |
| --- | --- | --- |
| **0 — Scaffold** | ✅ Complete | Vite/React/TS/Tailwind shell, Zustand store + persistence, bed preview, settings panels |
| **1 — Raster preview** | ✅ Complete | Worker pixel pipeline, tone controls, 5 dither modes, live burn preview, demo test card |
| **2 — G-code engine** | ✅ Complete | Run-length toolpaths, fan/Marlin/GRBL serialization, stats + ETA, export/copy, golden tests |
| **3 — Vector cutting** | ⏳ Next | Threshold mask → marching squares → RDP → multi-pass, drawn in the preview and emitted after raster |
| **4 — Simulation** | ⏳ Planned | Play the head over the bed, validate the ETA against a dry run, finish machine warnings |
| **5 — Polish** | ⏳ Planned | Job presets, mobile layout/tabs, accessibility sweep, installable PWA |
| **6 — Release** | ⏳ Planned | Manual machine checklist, GitHub Pages workflow, signed-off hosted build |

### Still to build

- **Phase 3 — cutting.** The Cut panel is settings-only today. Enabling it currently warns that cut paths are not emitted; the G-code header says `raster only in v0.2`. This is the next milestone.
- **Phase 4 — simulation.** Z/focus, homing, power scale and feed clamping already exist as settings. Missing: head simulation and validating the time estimate against a measured dry run.
- **Phase 5 — polish.** Settings persistence and bed presets are already in place. Missing: job/source presets, a dedicated mobile workflow, a full a11y pass, and the PWA manifest/service worker.
- **Phase 6 — release.** Hardware dry-run checklist, deployment workflow, and a final hosted-build verification.

Already in place ahead of schedule: local settings persistence, bed presets, three output flavors, Z/focus/homing controls, power scale, feed clamping, and golden G-code regression tests.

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
