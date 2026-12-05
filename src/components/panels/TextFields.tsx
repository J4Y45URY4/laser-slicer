import { TEXT_FONTS } from '@/source/renderText'
import { useSlicerStore } from '@/store/useSlicerStore'
import { Field } from '../ui/Field'
import { NumberInput } from '../ui/NumberInput'

const inputClass = 'min-h-11 w-full rounded-lg px-3 py-2 text-sm ring-1 ring-ink-700'

export function TextFields() {
  const art = useSlicerStore((state) => state.artwork.find((item) => item.id === state.selectedId))
  const text = art?.kind === 'text' ? art.text : null
  const setText = useSlicerStore((state) => state.setText)

  if (!text) return null
  return (
    <>
      <label className="block space-y-1.5 text-xs text-ink-300">
        <span>Text to engrave</span>
        <textarea
          className={inputClass + ' bg-white'}
          style={{
            fontFamily: text.font,
            fontWeight: text.bold ? 700 : 400,
            fontStyle: text.italic ? 'italic' : 'normal',
          }}
          rows={3}
          maxLength={500}
          placeholder="Type your text"
          value={text.content}
          onChange={(event) => setText({ content: event.target.value })}
        />
      </label>
      <label className="block space-y-1.5 text-xs text-ink-300">
        <span>Font</span>
        <select
          className={inputClass + ' bg-pastel-lilac'}
          value={text.font}
          onChange={(event) => setText({ font: TEXT_FONTS[event.target.selectedIndex] })}
        >
          {TEXT_FONTS.map((font) => (
            <option key={font}>{font}</option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={text.bold}
            onChange={(event) => setText({ bold: event.target.checked })}
          />
          Bold
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={text.italic}
            onChange={(event) => setText({ italic: event.target.checked })}
          />
          Italic
        </label>
      </div>
      <label className="block space-y-1.5 text-xs text-ink-300">
        <span>Letter style</span>
        <select
          className={inputClass + ' bg-ink-850'}
          value={text.style}
          onChange={(event) =>
            setText({ style: event.target.value === 'outline' ? 'outline' : 'fill' })
          }
        >
          <option value="fill">Filled</option>
          <option value="outline">Outline</option>
        </select>
      </label>
      {text.style === 'outline' && (
        <Field label="Stroke width">
          <NumberInput
            ariaLabel="Outline stroke width"
            value={text.stroke}
            min={1}
            max={40}
            unit="px"
            onChange={(stroke) => setText({ stroke })}
          />
        </Field>
      )}
      <p className="text-xs text-ink-500">
        Set the physical text width, position, and rotation under Size & position.
      </p>
    </>
  )
}
