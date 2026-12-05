import { SurfacePresets } from './PresetsPanel'
import { useState } from 'react'
import { RASTER_MODE_INFO } from '@/lib/defaults'
import { artworkName, type EngravingSurface } from '@/source/artwork'
import { useSlicerStore } from '@/store/useSlicerStore'
import { Field } from '../ui/Field'
import { NumberInput } from '../ui/NumberInput'
import { Section } from '../ui/Section'

const fieldClass = 'min-h-10 w-full rounded-lg bg-ink-850 px-2 text-sm ring-1 ring-ink-700'

function SurfaceFields({ surface }: { surface: EngravingSurface }) {
  const artwork = useSlicerStore((state) => state.artwork)
  const updateSurface = useSlicerStore((state) => state.updateSurface)
  const setArtworkSurface = useSlicerStore((state) => state.setArtworkSurface)
  const removeSurface = useSlicerStore((state) => state.removeSurface)
  return (
    <div className="space-y-3 rounded-xl border border-ink-700 bg-white p-3">
      <label className="block space-y-1 text-xs font-medium">
        <span>Surface name</span>
        <input
          className={fieldClass}
          value={surface.name}
          maxLength={50}
          onChange={(event) => updateSurface(surface.id, { name: event.target.value })}
        />
      </label>
      <label className="flex min-h-9 items-center gap-2 rounded-lg bg-pastel-mint px-2 text-xs font-medium text-vector-500">
        <input
          type="checkbox"
          className="accent-laser-500"
          checked={surface.enabled}
          onChange={(event) => updateSurface(surface.id, { enabled: event.target.checked })}
        />
        Engrave this surface
      </label>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Power">
          <NumberInput
            ariaLabel="Surface power"
            value={surface.powerPct}
            min={0}
            max={100}
            unit="%"
            onChange={(powerPct) => updateSurface(surface.id, { powerPct })}
          />
        </Field>
        <Field label="Speed">
          <NumberInput
            ariaLabel="Surface speed"
            value={surface.feedMmMin}
            min={100}
            max={12000}
            step={100}
            unit="mm/min"
            onChange={(feedMmMin) => updateSurface(surface.id, { feedMmMin })}
          />
        </Field>
      </div>
      <label className="block space-y-1 text-xs font-medium">
        <span>Engraving pattern</span>
        <select
          className={fieldClass}
          value={surface.mode}
          onChange={(event) => {
            const mode = RASTER_MODE_INFO.find(({ id }) => id === event.target.value)
            if (mode) updateSurface(surface.id, { mode: mode.id })
          }}
        >
          {RASTER_MODE_INFO.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <SurfacePresets surfaceId={surface.id} />
      <fieldset className="space-y-1.5">
        <legend className="text-xs font-medium">Artwork on this surface</legend>
        {artwork.length === 0 && (
          <p className="text-xs text-ink-500">Add artwork to the bed to assign it here.</p>
        )}
        {artwork.map((art) => (
          <label
            key={art.id}
            className="flex min-h-8 items-center gap-2 rounded-lg bg-ink-850 px-2 text-xs"
          >
            <input
              type="checkbox"
              className="accent-laser-500"
              checked={art.surfaceId === surface.id}
              onChange={(event) =>
                setArtworkSurface(art.id, event.target.checked ? surface.id : null)
              }
            />
            <span className="truncate">{artworkName(art)}</span>
          </label>
        ))}
      </fieldset>
      {artwork.some((art) => art.surfaceId === surface.id) && (
        <p className="text-xs text-ink-500">
          Removing this surface turns off engraving for its assigned items.
        </p>
      )}
      <button
        type="button"
        onClick={() => removeSurface(surface.id)}
        className="min-h-9 rounded-lg bg-pastel-rose px-2 text-xs font-medium text-danger-500"
      >
        Remove surface
      </button>
    </div>
  )
}

export function SurfacesPanel() {
  const surfaces = useSlicerStore((state) => state.surfaces)
  const addSurface = useSlicerStore((state) => state.addSurface)
  const [editingId, setEditingId] = useState('')
  const current = surfaces.find((surface) => surface.id === editingId) ?? surfaces.at(-1)
  const enabled = surfaces.filter((surface) => surface.enabled).length
  return (
    <Section
      title="Engraving surfaces"
      defaultOpen={false}
      subtitle={
        surfaces.length
          ? enabled + ' of ' + surfaces.length + ' enabled'
          : 'Use different settings in one job'
      }
    >
      <p className="text-xs leading-relaxed text-ink-500">
        Group artwork by flat workpiece on the bed. Unassigned artwork uses the main engraving
        settings. All surfaces share the same focus height.
      </p>
      <button
        type="button"
        onClick={() => setEditingId(addSurface())}
        className="min-h-10 w-full rounded-lg bg-pastel-sky px-3 text-xs font-semibold text-sky-ink"
      >
        Add surface
      </button>
      {current && (
        <>
          <label className="block space-y-1 text-xs font-medium">
            <span>Edit surface</span>
            <select
              className={fieldClass}
              value={current.id}
              onChange={(event) => setEditingId(event.target.value)}
            >
              {surfaces.map((surface) => (
                <option key={surface.id} value={surface.id}>
                  {surface.name.trim() || 'Unnamed surface'}
                </option>
              ))}
            </select>
          </label>
          <SurfaceFields key={current.id} surface={current} />
        </>
      )}
    </Section>
  )
}
