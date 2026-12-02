import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { generateTestCard } from '@/demo/generateTestCard'
import { DEFAULT_SETTINGS } from '@/lib/defaults'
import { suggestWidthMm } from '@/lib/placement'
import type {
  BedSettings,
  CutSettings,
  MachineSettings,
  Placement,
  RasterSettings,
  SliceSettings,
  SourceImage,
} from '@/lib/types'

interface SlicerStore {
  settings: SliceSettings
  image: SourceImage | null
  imageError: string | null

  loadImage: (file: File) => void
  loadDemoImage: () => void
  clearImage: () => void
  setBed: (patch: Partial<BedSettings>) => void
  setPlacement: (patch: Partial<Placement>) => void
  setRaster: (patch: Partial<RasterSettings>) => void
  setCut: (patch: Partial<CutSettings>) => void
  setMachine: (patch: Partial<MachineSettings>) => void
  resetSettings: () => void
}

export const useSlicerStore = create<SlicerStore>()(
  persist(
    (set, get) => ({
      settings: structuredClone(DEFAULT_SETTINGS),
      image: null,
      imageError: null,

      loadImage: (file) => {
        if (!file.type.startsWith('image/')) {
          set({ imageError: 'That file is not an image. Use PNG, JPG, WebP or BMP.' })
          return
        }

        const previousUrl = get().image?.url
        const url = URL.createObjectURL(file)
        const probe = new Image()

        probe.onload = () => {
          if (previousUrl) URL.revokeObjectURL(previousUrl)
          const width = probe.naturalWidth
          const height = probe.naturalHeight

          set((state) => ({
            image: {
              name: file.name,
              width,
              height,
              url,
              bytes: file.size,
              type: file.type,
            },
            imageError: null,
            settings: {
              ...state.settings,
              placement: {
                ...state.settings.placement,
                widthMm: suggestWidthMm(state.settings.bed, { width, height }),
              },
            },
          }))
        }

        probe.onerror = () => {
          URL.revokeObjectURL(url)
          set({ imageError: 'Could not decode that image. Try a PNG or JPG.' })
        }

        probe.src = url
      },

      clearImage: () => {
        const current = get().image?.url
        if (current) URL.revokeObjectURL(current)
        set({ image: null, imageError: null })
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
        set((state) => ({ settings: { ...state.settings, bed: { ...state.settings.bed, ...patch } } })),

      setPlacement: (patch) =>
        set((state) => ({
          settings: {
            ...state.settings,
            placement: { ...state.settings.placement, ...patch },
          },
        })),

      setRaster: (patch) =>
        set((state) => ({
          settings: {
            ...state.settings,
            raster: { ...state.settings.raster, ...patch },
          },
        })),

      setCut: (patch) =>
        set((state) => ({
          settings: { ...state.settings, cut: { ...state.settings.cut, ...patch } },
        })),

      setMachine: (patch) =>
        set((state) => ({
          settings: {
            ...state.settings,
            machine: { ...state.settings.machine, ...patch },
          },
        })),

      resetSettings: () => set({ settings: structuredClone(DEFAULT_SETTINGS) }),
    }),
    {
      name: 'laserslicer.settings',
      version: 1,
      partialize: (state) => ({ settings: state.settings }),
      merge: (persisted, current) => {
        const saved = (persisted as { settings?: Partial<SliceSettings> } | undefined)?.settings
        if (!saved) return current

        return {
          ...current,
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
