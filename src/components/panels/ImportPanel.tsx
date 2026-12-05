import { artworkName } from '@/source/artwork'
import { useSlicerStore } from '@/store/useSlicerStore'
import { Note } from '../ui/Note'
import { Section } from '../ui/Section'
import { TextFields } from './TextFields'

interface ImportPanelProps {
  open: boolean
  onToggle: () => void
  onBrowse: () => void
}

export function ImportPanel({ open, onToggle, onBrowse }: ImportPanelProps) {
  const artwork = useSlicerStore((state) => state.artwork)
  const surfaces = useSlicerStore((state) => state.surfaces)
  const selectedId = useSlicerStore((state) => state.selectedId)
  const select = useSlicerStore((state) => state.selectArtwork)
  const remove = useSlicerStore((state) => state.removeArtwork)
  const addText = useSlicerStore((state) => state.addText)
  const loadDemo = useSlicerStore((state) => state.loadDemoImage)
  const error = useSlicerStore((state) => state.imageError)
  const setOperation = useSlicerStore((state) => state.setObjectOperation)
  const selected = artwork.find((art) => art.id === selectedId)

  return (
    <Section
      step={1}
      title="Artwork"
      subtitle={artwork.length ? artwork.length + ' on the bed' : 'Add images or text'}
      open={open}
      onToggle={onToggle}
    >
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onBrowse}
          className="min-h-10 rounded-lg bg-pastel-lilac px-2 text-xs font-semibold text-laser-600"
        >
          Add images
        </button>
        <button
          type="button"
          onClick={addText}
          className="min-h-10 rounded-lg bg-pastel-mint px-2 text-xs font-semibold text-vector-500"
        >
          Add text
        </button>
      </div>
      {error && <Note tone="danger">{error}</Note>}
      {artwork.length ? (
        <ul aria-label="Artwork on the bed" className="max-h-48 space-y-1 overflow-y-auto p-1">
          {artwork.map((art) => (
            <li key={art.id} className="flex items-center gap-1">
              <button
                type="button"
                aria-pressed={art.id === selectedId}
                onClick={() => select(art.id)}
                className={
                  'flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-xs ' +
                  (art.id === selectedId
                    ? 'bg-pastel-lilac font-semibold text-laser-600'
                    : 'bg-ink-850 text-ink-300 hover:bg-pastel-sky')
                }
              >
                <span className="shrink-0 font-mono text-[9px] uppercase">{art.kind}</span>
                <span className="min-w-0">
                  <span className="block truncate">{artworkName(art)}</span>
                  {art.surfaceId && (
                    <span className="block truncate text-[10px] font-normal text-ink-500">
                      {surfaces.find((surface) => surface.id === art.surfaceId)?.name.trim() ||
                        'Unnamed surface'}
                    </span>
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={() => remove(art.id)}
                aria-label={'Remove ' + artworkName(art)}
                className="min-h-9 shrink-0 rounded-lg px-2 text-xs text-danger-500 hover:bg-pastel-rose"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button
          type="button"
          onClick={loadDemo}
          className="min-h-9 rounded-lg bg-pastel-peach px-3 text-xs font-semibold text-peach-ink"
        >
          Try a sample image
        </button>
      )}
      {selected && (
        <label className="flex min-h-9 items-center gap-2 rounded-lg bg-pastel-peach px-3 text-xs font-medium text-peach-ink">
          <input
            type="checkbox"
            className="accent-laser-500"
            checked={selected.engrave}
            onChange={(event) => setOperation(selected.id, { engrave: event.target.checked })}
          />
          Engrave selected artwork
        </label>
      )}
      {selected?.kind === 'text' && <TextFields key={selected.id} />}
    </Section>
  )
}
