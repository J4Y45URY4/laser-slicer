# AGENTS.md

Guide for AI agents and humans working on **LaserSlicer** — a browser-only image → laser G-code slicer for a Creality Ender 3 (220 × 220 mm) with a diode laser on the part-cooling fan port.

Read `IMPLEMENTATION_PLAN.md` before making architectural changes. It is the source of truth for the slicing math, G-code dialect and milestones.

---

## 1. Golden rules

1. **Safety first.** The laser must be commanded off before any travel move. Never emit a `G0`/`G1` that moves while the beam is on unless it is an intentional burn segment.
2. **Millimetres, always.** All internal geometry is mm. `G21` is emitted in every file. Never mix px into toolpath coordinates.
3. **The worker owns the pixels.** No React component may loop over image data. Heavy work goes in `src/workers/slicer.worker.ts`.
4. **`src/lib/**` is pure.** No DOM, no React, no `window`, no side effects. Deterministic in → deterministic out. This is what the tests target.
5. **Default to the `fan` flavor.** `M106 S0-255` / `M107`. Other flavors are opt-in.
6. **No silent clipping.** If the image is outside the bed, warn with millimetres of overflow.
7. **Never upload images.** There is no backend and there must not be one.
8. **Type safety.** TypeScript `strict`; no `any` in `src/lib`; no non-null assertions without a comment.
9. **Small, typed modules.** One concern per file. Prefer pure functions + a thin hook/component layer.
10. **Don't touch generated output.** `src/lib/__fixtures__/*.gcode` is golden data; update intentionally and explain why in the commit/PR.

---

## 2. Quick start

```bash
npm install
npm run dev          # Vite dev server
npm run build        # typecheck + production build
npm run preview      # preview the production build
npm run test         # Vitest (watch)
npm run test:run     # Vitest (CI, single run)
npm run lint         # ESLint
npm run format       # Prettier
```

Node 20.19+ or 22.12+ is required (tested on Node 23.2). The app is static; there are no environment variables.

### Toolchain pins

- Vite 7 / Vitest 3: Vitest 5 does not support Node 23.
- `@vitejs/plugin-react-swc`: the Babel-based plugin pulled a broken `@babel/core@7.29.17` peer chain from the registry during scaffolding. Do not switch back without verifying the Babel tree resolves.


---

## 3. Repository map

```
laser-slicer/
├─ AGENTS.md
├─ IMPLEMENTATION_PLAN.md
├─ index.html
├─ vite.config.ts
├─ src/
│  ├─ main.tsx
│  ├─ App.tsx
│  ├─ index.css                 # Tailwind import + design tokens
│  ├─ components/
│  │  ├─ layout/                # AppShell, TopBar, MobileTabs
│  │  ├─ panels/                # Import, Placement, Raster, Cut, Machine
│  │  ├─ preview/               # PreviewStage, renderers, simulation
│  │  ├─ output/                # StatsPanel, GcodeViewer, ExportButton
│  │  └─ ui/                    # Field, Slider, Toggle, Segmented, Tooltip
│  ├─ lib/
│  │  ├─ types.ts               # all shared domain types
│  │  ├─ defaults.ts            # default settings + machine presets
│  │  ├─ image.ts               # decode, rotate, bilinear sample (Phase 2)
│  │  ├─ adjust.ts              # brightness/contrast/gamma
│  │  ├─ dither.ts              # 5 raster modes
│  │  ├─ preview.ts             # RGBA <-> luminance, burn preview encoding
│  │  ├─ raster.ts              # grid → run-length segments
│  │  ├─ trace.ts               # cut mask, marching squares, RDP (Phase 3)
│  │  ├─ cut.ts                 # cut perimeter/travel/toggle measurement
│  │  ├─ gcode.ts               # raster + cut serializers, header/footer
│  │  ├─ estimate.ts            # time/length/size stats
│  │  └─ __fixtures__/          # golden G-code + test images
│  ├─ demo/
│  │  └─ generateTestCard.ts    # canvas-generated demo image
│  ├─ workers/
│  │  ├─ slicer.worker.ts
│  │  └─ protocol.ts            # request/response discriminated unions
│  ├─ store/
│  │  ├─ useSlicerStore.ts      # settings + source image (persisted settings)
│  │  └─ useSliceRuntimeStore.ts# preview/status results (in memory)
│  └─ hooks/
│     ├─ useSlicer.ts           # worker lifecycle, debounce, cancellation
│     └─ useCanvasViewport.ts   # zoom/pan math (Phase 4)
└─ tests/                       # component/integration tests if needed
```

---

## 4. Domain glossary

| Term | Meaning |
| --- | --- |
| **Flavor** | G-code dialect: `fan`, `laser`, `grbl` |
| **Raster** | Pixel-grid engraving driven by dithering/quantization |
| **Cut** | Vector passes traced from a threshold mask |
| **Pitch** | Horizontal distance between sampled dots (mm) |
| **Spacing** | Vertical distance between scan lines (mm) |
| **S-max** | Maximum `S` value accepted by the controller (255 or 1000) |
| **Run** | Consecutive burning cells on one scan line, emitted as one move |
| **RDP** | Ramer–Douglas–Peucker path simplification |
| **Serpentine** | Alternating scan direction each row |
| **Focus Z** | Z height where the laser is in focus (fixed on an Ender 3) |

---

## 5. Coordinate system

- Origin: **front-left** of the bed, X right, Y back, Z up.
- Bed: 0..`bed.widthMm` × 0..`bed.heightMm`.
- Image `v` is bottom-up; source image rows are top-down. Flip explicitly at sample time: `srcY = (1 - v) * srcH`.
- The dithered grid keeps image row `0` at the **top**. `buildRasterPath` maps row 0 to the high-Y edge of the placement rect (`rect.y0 + rect.heightMm`). Do not reverse this mapping: it is what keeps the preview and the G-code the same way up.
- Preview canvas must map mm → canvas px with a single transform used for *all* layers, so the preview can never disagree with the output.

---

## 6. G-code invariants

Every file must contain, in order:

1. A comment header (tool, source, bed, mode, feeds, estimate).
2. `G21`, `G90`, `G94`.
3. An explicit laser-off command before the first move.
4. Optional homing (`G28 X Y`; Z only if enabled).
5. Raster block, then cut block (raster first so cut paths are not obscured by char).
6. Footer: laser off, optional park, optional `M84`, `; end`.

Hard rules:

- `M107` before every `G0`, and before the final `M5`/`M107`.
- `S` values are integers, clamped to `0..sMax`, and `0` when `powerPct < minPowerPct`.
- No `G1` without a feedrate on the first move after a feed change.
- Never emit NaN/Infinity. Validate coordinates at serialization time in dev builds.

---

## 7. How to add things

### New dither mode

1. Add the id to `RasterMode` in `lib/types.ts`.
2. Implement `ditherX(lum: Float32Array, w, h): Uint8Array` in `lib/dither.ts` (or a level map for grayscale-style modes).
3. Register it in the mode dispatch and in the UI `Segmented` options.
4. Add a unit test: average output luminance within ±3% of input; no crash on 1×1 and 0×0.
5. Add a golden fixture if it changes default output.

### New G-code flavor

1. Extend `Flavor` and add an entry to `FLAVORS` in `lib/gcode.ts` with `header`, `on`, `off`, `sMax`.
2. Implement the serializer branch; reuse the common move/run logic.
3. Add a golden test and a note in `IMPLEMENTATION_PLAN.md §8`.
4. Update the flavor badge/help copy.

### New machine preset

Add to `MACHINES` in `lib/defaults.ts` (`name`, `bed`, `maxFeed`, `sMaxHint`). Presets only change defaults; they must not lock fields.

### New UI panel setting

1. Type in `lib/types.ts`, default in `lib/defaults.ts`.
2. Control in the relevant panel; bind through the store.
3. Add a migration fallback in the persistence layer so old localStorage does not crash.

---

## 8. Worker contract

- Requests/responses are discriminated unions in `workers/protocol.ts`.
- Every request carries a monotonically increasing `jobId`; the worker must ignore stale jobs and the client must drop out-of-order responses.
- Use transferables (`postMessage(msg, [buffer])`) for `ImageData` and `Float32Array` payloads.
- Post `preview` before `gcode` so the UI paints early.
- Catch all worker errors and return `{ type: 'error', message }`; never let the worker die silently.

---

## 9. Code style

- TypeScript strict, ES modules, functional components, named exports.
- Files: `kebab-case.ts` / `PascalCase.tsx` (components).
- Types: `PascalCase`; functions/variables: `camelCase`; constants: `SCREAMING_SNAKE_CASE`.
- Imports: node/builtin → packages → `@/` alias → relative. The `@/` alias maps to `src/`.
- Tailwind for layout/spacing; CSS variables in `index.css` for theme colors. No ad-hoc hex values in components.
- Comments explain *why*, not *what*. Keep the slicing math commented with formulas.
- Prefer `const`, early returns, and total functions with explicit return types in `src/lib`.

---

## 10. Testing expectations

- Any change to `lib/adjust.ts`, `lib/dither.ts`, `lib/preview.ts`, `lib/trace.ts`, `lib/cut.ts`, `lib/gcode.ts`, `lib/estimate.ts`, or `lib/raster.ts` **requires** a test update.
- Golden G-code tests must compare full output for a tiny fixture (6×6 or 16×16), not snapshots of huge files.
- Run `npm run test:run && npm run build` before declaring work done.
- UI tests are optional; if added, use Testing Library and assert on accessible roles/labels.

---

## 11. Definition of done

A task is done when:

- [ ] Types compile with `strict` and no new `any`.
- [ ] Unit tests added/updated and green.
- [ ] `npm run build` succeeds.
- [ ] No laser-on travel is possible (grep the emitted G-code in a test).
- [ ] Preview matches exported G-code for the same settings.
- [ ] Units and safety copy reviewed.
- [ ] `IMPLEMENTATION_PLAN.md` updated if behavior or defaults changed.

---

## 12. Things not to do

- Don't add a backend, analytics, or image uploads.
- Don't home Z by default.
- Don't silently clamp or crop geometry.
- Don't put pixel loops in React render or event handlers.
- Don't hardcode `S255` or `S1000` outside the flavor config.
- Don't commit real user photos or large binary fixtures.
- Don't ship a build without running the golden G-code tests.
