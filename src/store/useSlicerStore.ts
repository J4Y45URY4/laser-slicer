import type { DrawTool, PointMm } from '@/lib/drawnCut'
import {
  collectArtworkUrls,
  type JobPreset,
  type SurfacePreset,
  type WorkspaceSnapshot,
  type HistoryEntry,
} from '@/source/workspaceHistory'
import { useSliceRuntimeStore } from './useSliceRuntimeStore'
import { artworkName, type EngravingSurface, type ObjectCut } from '@/source/artwork'
import { DEFAULT_TEXT, type TextSource } from '@/source/renderText'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { generateTestCard } from '@/demo/generateTestCard'
import { DEFAULT_SETTINGS } from '@/lib/defaults'
import { rotatePlacement, suggestWidthMm } from '@/lib/placement'
import type {
  BedSettings,
  CutSettings,
  MachineSettings,
  Placement,
  RasterSettings,
  SliceSettings,
} from '@/lib/types'

interface SlicerStore extends WorkspaceSnapshot {
  undoStack: HistoryEntry[]
  redoStack: HistoryEntry[]
  notice: { message: string } | null
  undo: () => void
  redo: () => void
  dismissNotice: () => void
  saveJobPreset: (name: string) => void
  applyJobPreset: (id: string) => void
  removeJobPreset: (id: string) => void
  saveSurfacePreset: (name: string, surfaceId: string) => void
  applySurfacePreset: (id: string, surfaceId: string) => void
  removeSurfacePreset: (id: string) => void
  addCutShape: (tool: DrawTool, points: PointMm[]) => void
  removeCutShape: (id: string) => void
  addSurface: () => string
  updateSurface: (id: string, patch: Partial<Omit<EngravingSurface, 'id'>>) => void
  removeSurface: (id: string) => void
  setArtworkSurface: (id: string, surfaceId: string | null) => void
  imageError: string | null
  selectArtwork: (id: string | null) => void
  addText: () => void
  setText: (patch: Partial<TextSource>, id?: string) => void
  setObjectOperation: (id: string, patch: { engrave?: boolean; cut?: ObjectCut }) => void
  loadImage: (file: File, position?: { x: number; y: number }) => void
  loadDemoImage: () => void
  removeArtwork: (id: string) => void
  setBed: (patch: Partial<BedSettings>) => void
  setPlacement: (patch: Partial<Placement>, id?: string) => void
  setRaster: (patch: Partial<RasterSettings>) => void
  setCut: (patch: Partial<CutSettings>) => void
  setMachine: (patch: Partial<MachineSettings>) => void
  resetProcessSettings: () => void
}

export const useSlicerStore = create<SlicerStore>()(
  persist(
    (set, get) => {
      const snapshot = ({
        settings,
        artwork,
        cutShapes,
        surfaces,
        selectedId,
        jobPresets,
        surfacePresets,
      }: SlicerStore): WorkspaceSnapshot => ({
        settings,
        artwork,
        cutShapes,
        surfaces,
        selectedId,
        jobPresets,
        surfacePresets,
      })

      function cleanup(before: SlicerStore, after: SlicerStore) {
        const keep = collectArtworkUrls(after)
        for (const url of collectArtworkUrls(before)) if (!keep.has(url)) URL.revokeObjectURL(url)
      }

      function edit(
        label: string,
        patch: (state: SlicerStore) => Partial<WorkspaceSnapshot> & { imageError?: string | null },
        options: { group?: string; announce?: boolean } = {},
      ) {
        const before = get()
        const next = patch(before)
        const now = Date.now()
        const prior = before.undoStack.at(-1)
        const coalesce =
          options.group &&
          prior?.group === options.group &&
          now - prior.time < 700 &&
          !before.redoStack.length
        const undoStack = coalesce
          ? [...before.undoStack.slice(0, -1), { ...prior, time: now }]
          : [
              ...before.undoStack,
              { snapshot: snapshot(before), label, time: now, group: options.group },
            ].slice(-24)
        if (next.artwork || next.settings || next.surfaces || next.cutShapes)
          useSliceRuntimeStore.getState().markSlicing()
        set({
          ...next,
          undoStack,
          redoStack: [],
          ...(options.announce ? { notice: { message: label } } : {}),
        })
        cleanup(before, get())
      }

      function restore(direction: 'undo' | 'redo') {
        const before = get()
        const source = direction === 'undo' ? before.undoStack : before.redoStack
        const entry = source.at(-1)
        if (!entry) return
        const inverse = { snapshot: snapshot(before), label: entry.label, time: Date.now() }
        if (
          before.settings !== entry.snapshot.settings ||
          before.artwork !== entry.snapshot.artwork ||
          before.cutShapes !== entry.snapshot.cutShapes ||
          before.surfaces !== entry.snapshot.surfaces
        ) {
          useSliceRuntimeStore.getState().markSlicing()
        }
        set({
          ...entry.snapshot,
          undoStack: direction === 'undo' ? source.slice(0, -1) : [...before.undoStack, inverse],
          redoStack: direction === 'redo' ? source.slice(0, -1) : [...before.redoStack, inverse],
          notice: { message: (direction === 'undo' ? 'Undid: ' : 'Redid: ') + entry.label },
        })
        cleanup(before, get())
      }

      return {
        settings: structuredClone(DEFAULT_SETTINGS),
        artwork: [],
        cutShapes: [],
        addCutShape: (tool, points) => {
          const state = get()
          if (
            points.length < 3 ||
            points.length > 4096 ||
            points.some(
              ({ x, y }) =>
                !Number.isFinite(x) ||
                !Number.isFinite(y) ||
                x < 0 ||
                y < 0 ||
                x > state.settings.bed.widthMm ||
                y > state.settings.bed.heightMm,
            )
          )
            return
          if (
            state.cutShapes.length >= 256 ||
            state.cutShapes.reduce((count, shape) => count + shape.points.length, points.length) >
              40_000
          ) {
            set({
              notice: { message: 'Drawing limit reached. Remove a cut shape to add another.' },
            })
            return
          }
          edit(
            'Added cut shape',
            (state) => ({
              cutShapes: [...state.cutShapes, { id: crypto.randomUUID(), tool, points }],
              settings: { ...state.settings, cut: { ...state.settings.cut, enabled: true } },
            }),
            { announce: true },
          )
        },
        removeCutShape: (id) => {
          edit(
            'Removed cut shape',
            (state) => ({
              cutShapes: state.cutShapes.filter((shape) => shape.id !== id),
            }),
            { announce: true },
          )
        },

        surfaces: [],
        undoStack: [],
        redoStack: [],
        notice: null,
        jobPresets: [],
        surfacePresets: [],
        undo: () => restore('undo'),
        redo: () => restore('redo'),
        dismissNotice: () => set({ notice: null }),
        saveJobPreset: (name) => {
          if (!name.trim()) return
          const { raster, cut } = get().settings
          const preset = { id: crypto.randomUUID(), name: name.trim(), raster, cut }
          edit(
            'Saved job preset ' + preset.name,
            (state) => ({ jobPresets: [...state.jobPresets, preset] }),
            { announce: true },
          )
        },
        applyJobPreset: (id) => {
          const preset = get().jobPresets.find((item) => item.id === id)
          if (!preset) return
          edit(
            'Applied job preset ' + preset.name,
            (state) => ({
              settings: { ...state.settings, raster: { ...preset.raster }, cut: { ...preset.cut } },
            }),
            { announce: true },
          )
        },
        removeJobPreset: (id) => {
          const preset = get().jobPresets.find((item) => item.id === id)
          if (preset)
            edit(
              'Removed job preset ' + preset.name,
              (state) => ({
                jobPresets: state.jobPresets.filter((item) => item.id !== id),
              }),
              { announce: true },
            )
        },
        saveSurfacePreset: (name, surfaceId) => {
          const surface = get().surfaces.find((item) => item.id === surfaceId)
          if (!surface || !name.trim()) return
          const { powerPct, feedMmMin, mode } = surface
          const preset = { id: crypto.randomUUID(), name: name.trim(), powerPct, feedMmMin, mode }
          edit(
            'Saved surface preset ' + preset.name,
            (state) => ({ surfacePresets: [...state.surfacePresets, preset] }),
            { announce: true },
          )
        },
        applySurfacePreset: (id, surfaceId) => {
          const preset = get().surfacePresets.find((item) => item.id === id)
          if (!preset || !get().surfaces.some((item) => item.id === surfaceId)) return
          const { powerPct, feedMmMin, mode } = preset
          edit(
            'Applied surface preset ' + preset.name,
            (state) => ({
              surfaces: state.surfaces.map((item) =>
                item.id === surfaceId ? { ...item, powerPct, feedMmMin, mode } : item,
              ),
            }),
            { announce: true },
          )
        },
        removeSurfacePreset: (id) => {
          const preset = get().surfacePresets.find((item) => item.id === id)
          if (preset)
            edit(
              'Removed surface preset ' + preset.name,
              (state) => ({
                surfacePresets: state.surfacePresets.filter((item) => item.id !== id),
              }),
              { announce: true },
            )
        },
        addSurface: () => {
          const id = crypto.randomUUID()
          edit('Added surface', (state) => {
            const { powerPct, feedMmMin, mode } = state.settings.raster
            let number = state.surfaces.length + 1
            while (state.surfaces.some((surface) => surface.name === 'Surface ' + number)) number++
            return {
              surfaces: [
                ...state.surfaces,
                { id, name: 'Surface ' + number, enabled: true, powerPct, feedMmMin, mode },
              ],
            }
          })
          return id
        },
        updateSurface: (id, patch) => {
          edit(
            'Edited surface',
            (state) => ({
              surfaces: state.surfaces.map((surface) =>
                surface.id === id ? { ...surface, ...patch } : surface,
              ),
            }),
            { group: id + Object.keys(patch).join() },
          )
        },
        removeSurface: (id) => {
          edit(
            'Removed surface',
            (state) => ({
              surfaces: state.surfaces.filter((surface) => surface.id !== id),
              artwork: state.artwork.map((art) =>
                art.surfaceId === id ? { ...art, surfaceId: null, engrave: false } : art,
              ),
            }),
            { announce: true },
          )
        },
        setArtworkSurface: (id, surfaceId) => {
          edit('Changed surface assignment', (state) => ({
            artwork: state.artwork.map((art) => (art.id === id ? { ...art, surfaceId } : art)),
          }))
        },
        selectedId: null,
        imageError: null,
        selectArtwork: (selectedId) => set({ selectedId }),

        addText: () => {
          const id = crypto.randomUUID()
          edit('Added text', (state) => ({
            selectedId: id,
            artwork: [
              ...state.artwork,
              {
                id,
                kind: 'text',
                text: { ...DEFAULT_TEXT, content: 'Your text' },
                placement: {
                  ...state.settings.placement,
                  anchor: 'center',
                  widthMm: Math.min(85, state.settings.bed.widthMm * 0.55),
                  offsetXMm: 0,
                  offsetYMm: -(state.artwork.length % 5) * 12,
                  rotationDeg: 0,
                },
                engrave: true,
                cut: 'none',
              },
            ],
          }))
        },

        setText: (patch, id = get().selectedId ?? '') => {
          if (!get().artwork.some((art) => art.id === id && art.kind === 'text')) return
          edit(
            'Edited text',
            (state) => ({
              artwork: state.artwork.map((art) =>
                art.id === id && art.kind === 'text'
                  ? { ...art, text: { ...art.text, ...patch } }
                  : art,
              ),
            }),
            { group: id + Object.keys(patch).join() },
          )
        },

        setObjectOperation: (id, patch) => {
          edit('Changed artwork operation', (state) => ({
            artwork: state.artwork.map((art) => (art.id === id ? { ...art, ...patch } : art)),
            ...(patch.cut && patch.cut !== 'none' && !state.settings.cut.enabled
              ? { settings: { ...state.settings, cut: { ...state.settings.cut, enabled: true } } }
              : {}),
          }))
        },

        loadImage: (file, position) => {
          if (!file.type.startsWith('image/')) {
            set({ imageError: 'Choose an image file, such as PNG, JPG, WebP or BMP.' })
            return
          }
          const url = URL.createObjectURL(file)
          const probe = new Image()
          probe.onload = () => {
            const id = crypto.randomUUID()
            const { naturalWidth: width, naturalHeight: height } = probe
            edit(
              'Added ' + file.name,
              (state) => {
                const widthMm = suggestWidthMm(state.settings.bed, { width, height })
                const placement: Placement = {
                  ...state.settings.placement,
                  widthMm,
                  ...(position
                    ? {
                        anchor: 'front-left',
                        rotationDeg: 0,
                        offsetXMm: position.x - widthMm / 2,
                        offsetYMm: position.y - (widthMm * height) / width / 2,
                      }
                    : state.artwork.length
                      ? {
                          anchor: 'center',
                          offsetXMm: (state.artwork.length % 5) * 8,
                          offsetYMm: -(state.artwork.length % 5) * 8,
                        }
                      : {}),
                }
                return {
                  selectedId: id,
                  imageError: null,
                  artwork: [
                    ...state.artwork,
                    {
                      id,
                      kind: 'image',
                      placement,
                      engrave: true,
                      cut: 'none',
                      image: {
                        name: file.name,
                        width,
                        height,
                        url,
                        bytes: file.size,
                        type: file.type,
                      },
                    },
                  ],
                }
              },
              { announce: true },
            )
          }
          probe.onerror = () => {
            URL.revokeObjectURL(url)
            set({ imageError: 'Could not decode that image. Try a PNG or JPG.' })
          }
          probe.src = url
        },

        removeArtwork: (id) => {
          const target = get().artwork.find((art) => art.id === id)
          if (!target) return
          edit(
            'Removed ' + artworkName(target),
            (state) => {
              const artwork = state.artwork.filter((art) => art.id !== id)
              return {
                artwork,
                selectedId:
                  state.selectedId === id ? (artwork.at(-1)?.id ?? null) : state.selectedId,
              }
            },
            { announce: true },
          )
        },

        loadDemoImage: () => {
          const canvas = generateTestCard()
          canvas.toBlob((blob) => {
            if (!blob) {
              set({ imageError: 'Could not generate the demo test card.' })
              return
            }
            const file = new File([blob], 'laser-slicer-test-card.png', { type: 'image/png' })
            get().loadImage(file)
          }, 'image/png')
        },

        setBed: (patch) =>
          edit(
            'Changed bed settings',
            (state) => ({
              settings: { ...state.settings, bed: { ...state.settings.bed, ...patch } },
            }),
            { group: 'bed:' + Object.keys(patch).join() },
          ),

        setPlacement: (patch, id = get().selectedId ?? '') => {
          const art = get().artwork.find((item) => item.id === id)
          if (!art) return
          const size =
            art.kind === 'image'
              ? art.image
              : (useSliceRuntimeStore.getState().layers.find((layer) => layer.id === id)?.size ??
                null)
          const { rotationDeg, ...changes } = patch
          const base =
            rotationDeg === undefined
              ? art.placement
              : rotatePlacement(art.placement, size, rotationDeg)
          const placement = { ...base, ...changes }
          edit(
            rotationDeg === undefined ? 'Changed artwork placement' : 'Rotated artwork',
            (state) => ({
              artwork: state.artwork.map((item) =>
                item.id === id ? { ...item, placement } : item,
              ),
            }),
          )
        },

        setRaster: (patch) =>
          edit(
            'Changed engraving settings',
            (state) => ({
              settings: {
                ...state.settings,
                raster: { ...state.settings.raster, ...patch },
              },
            }),
            { group: 'setRaster:' + Object.keys(patch).join() },
          ),

        setCut: (patch) =>
          edit(
            'Changed cut settings',
            (state) => ({
              settings: { ...state.settings, cut: { ...state.settings.cut, ...patch } },
            }),
            { group: 'setCut:' + Object.keys(patch).join() },
          ),

        setMachine: (patch) =>
          edit(
            'Changed machine settings',
            (state) => ({
              settings: {
                ...state.settings,
                machine: { ...state.settings.machine, ...patch },
              },
            }),
            { group: 'setMachine:' + Object.keys(patch).join() },
          ),

        resetProcessSettings: () =>
          edit(
            'Restored engraving and cut defaults',
            (state) => ({
              settings: {
                ...state.settings,
                raster: structuredClone(DEFAULT_SETTINGS.raster),
                cut: structuredClone(DEFAULT_SETTINGS.cut),
              },
            }),
            { announce: true },
          ),
      }
    },
    {
      name: 'laserslicer.settings',
      version: 1,
      partialize: (state) => ({
        settings: state.settings,
        jobPresets: state.jobPresets,
        surfacePresets: state.surfacePresets,
      }),
      merge: (persisted, current) => {
        const savedState = persisted as
          | {
              settings?: Partial<SliceSettings>
              jobPresets?: JobPreset[]
              surfacePresets?: SurfacePreset[]
            }
          | undefined
        const saved = savedState?.settings
        if (!saved) return current

        return {
          ...current,
          jobPresets: savedState?.jobPresets ?? [],
          surfacePresets: savedState?.surfacePresets ?? [],
          settings: {
            bed: { ...current.settings.bed, ...saved.bed },
            placement: { ...current.settings.placement, ...saved.placement },
            raster: { ...current.settings.raster, ...saved.raster },
            cut: { ...current.settings.cut, ...saved.cut },
            machine: { ...current.settings.machine, ...saved.machine },
          },
        }
      },
    },
  ),
)
