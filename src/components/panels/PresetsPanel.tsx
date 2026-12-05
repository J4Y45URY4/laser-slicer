import { useState } from 'react'
import { useSlicerStore } from '@/store/useSlicerStore'
import { Section } from '../ui/Section'

const inputClass = 'min-h-11 w-full rounded-lg border border-ink-700 bg-white px-3 text-sm'
const actionClass = 'min-h-10 rounded-lg px-3 text-xs font-semibold disabled:opacity-50'

interface PresetEditorProps {
  label: string
  presets: readonly { id: string; name: string }[]
  onSave: (name: string) => void
  onApply: (id: string) => void
  onRemove: (id: string) => void
}

function PresetEditor({ label, presets, onSave, onApply, onRemove }: PresetEditorProps) {
  const [name, setName] = useState('')
  const [choice, setChoice] = useState('')
  const selected = presets.find((preset) => preset.id === choice) ?? presets.at(-1)
  return (
    <div className="space-y-3">
      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim()) return
          onSave(name)
          setChoice('')
          setName('')
        }}
      >
        <label className="grid gap-1 text-xs font-medium text-ink-300">
          <span>{label} preset name</span>
          <input
            className={inputClass}
            maxLength={50}
            value={name}
            placeholder="Name these settings"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <button
          type="submit"
          disabled={!name.trim()}
          className={actionClass + ' bg-laser-500 text-white'}
        >
          Save
        </button>
      </form>
      {selected && (
        <div className="space-y-2">
          <label className="grid gap-1 text-xs font-medium text-ink-300">
            <span>Saved {label.toLowerCase()} presets</span>
            <select
              className={inputClass}
              value={selected.id}
              onChange={(event) => setChoice(event.target.value)}
            >
              {presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onApply(selected.id)}
              className={actionClass + ' bg-pastel-mint text-vector-500'}
            >
              Apply preset
            </button>
            <button
              type="button"
              onClick={() => onRemove(selected.id)}
              className={actionClass + ' bg-pastel-rose text-danger-500'}
            >
              Delete preset
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function JobPresetsPanel() {
  const presets = useSlicerStore((state) => state.jobPresets)
  const save = useSlicerStore((state) => state.saveJobPreset)
  const apply = useSlicerStore((state) => state.applyJobPreset)
  const remove = useSlicerStore((state) => state.removeJobPreset)
  const reset = useSlicerStore((state) => state.resetProcessSettings)
  return (
    <Section title="Job presets" subtitle="Reuse engraving and cut settings" defaultOpen={false}>
      <PresetEditor label="Job" presets={presets} onSave={save} onApply={apply} onRemove={remove} />
      <button type="button" onClick={reset} className={actionClass + ' bg-ink-850 text-ink-300'}>
        Restore engraving and cut defaults
      </button>
    </Section>
  )
}

export function SurfacePresets({ surfaceId }: { surfaceId: string }) {
  const presets = useSlicerStore((state) => state.surfacePresets)
  const save = useSlicerStore((state) => state.saveSurfacePreset)
  const apply = useSlicerStore((state) => state.applySurfacePreset)
  const remove = useSlicerStore((state) => state.removeSurfacePreset)
  return (
    <details className="rounded-lg bg-pastel-sky px-3">
      <summary className="cursor-pointer py-3 text-xs font-semibold text-sky-ink">
        Surface presets
      </summary>
      <div className="pb-3">
        <PresetEditor
          label="Surface"
          presets={presets}
          onSave={(name) => save(name, surfaceId)}
          onApply={(id) => apply(id, surfaceId)}
          onRemove={remove}
        />
      </div>
    </details>
  )
}
