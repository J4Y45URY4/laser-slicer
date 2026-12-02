import { useRef, useState } from 'react'
import { formatBytes } from '@/lib/placement'
import { useSlicerStore } from '@/store/useSlicerStore'
import { Note } from '../ui/Note'
import { Section } from '../ui/Section'

export function ImportPanel() {
  const image = useSlicerStore((state) => state.image)
  const imageError = useSlicerStore((state) => state.imageError)
  const loadImage = useSlicerStore((state) => state.loadImage)
  const loadDemoImage = useSlicerStore((state) => state.loadDemoImage)
  const clearImage = useSlicerStore((state) => state.clearImage)

  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  function accept(files: FileList | null) {
    const file = files?.[0]
    if (file) loadImage(file)
  }

  return (
    <Section
      step={1}
      title="Image"
      subtitle={image ? image.name : 'PNG, JPG, WebP or BMP'}
      badge={
        <span
          className={`size-1.5 rounded-full ${image ? 'bg-laser-500' : 'bg-ink-600'}`}
          aria-hidden="true"
        />
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          accept(event.target.files)
          event.target.value = ''
        }}
      />

      {image ? (
        <div className="space-y-2.5">
          <div className="flex gap-3 rounded-lg bg-ink-850 p-2 ring-1 ring-white/5">
            <img
              src={image.url}
              alt={`Preview of ${image.name}`}
              className="size-16 shrink-0 rounded-md object-cover ring-1 ring-white/10"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-medium text-ink-100">{image.name}</p>
              <p className="mt-0.5 font-mono text-[10px] text-ink-400">
                {image.width} × {image.height} px · {formatBytes(image.bytes)}
              </p>
              <div className="mt-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="rounded-md bg-ink-750 px-2 py-1 text-[10px] font-medium text-ink-200 ring-1 ring-white/5 transition hover:bg-ink-700"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={clearImage}
                  className="rounded-md px-2 py-1 text-[10px] font-medium text-ink-400 transition hover:bg-danger-500/10 hover:text-danger-500"
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
          <p className="text-[10px] leading-relaxed text-ink-500">
            Decoded locally in your browser. The file never leaves this device.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              accept(event.dataTransfer.files)
            }}
            className={`flex w-full flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-7 transition ${
              dragging
                ? 'border-laser-500/60 bg-laser-500/[0.07]'
                : 'border-white/10 bg-ink-850/50 hover:border-laser-500/40 hover:bg-ink-850'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className="size-6 text-laser-500/80"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="16" rx="2.5" />
              <circle cx="8.5" cy="9.5" r="1.6" />
              <path d="M4 17l4.5-4.5 3.5 3 3-2.5L20 17" strokeLinejoin="round" />
            </svg>
            <span className="text-[12px] font-medium text-ink-200">
              Drop an image or click to browse
            </span>
            <span className="font-mono text-[10px] text-ink-500">
              PNG · JPG · WebP · BMP · stays on device
            </span>
          </button>
          <button
            type="button"
            onClick={loadDemoImage}
            className="w-full rounded-md border border-white/5 bg-ink-850 px-3 py-1.5 text-[10px] font-medium text-ink-300 transition hover:border-laser-500/30 hover:bg-ink-800 hover:text-laser-400"
          >
            Load demo test card
          </button>
        </div>
      )}

      {imageError && <Note tone="danger">{imageError}</Note>}
    </Section>
  )
}
