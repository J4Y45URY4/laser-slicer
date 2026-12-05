import { artworkName } from '@/source/artwork'
import { renderText } from '@/source/renderText'
import { useEffect, useRef } from 'react'
import { useSlicerStore } from '@/store/useSlicerStore'
import { useSliceRuntimeStore } from '@/store/useSliceRuntimeStore'
import type { SliceObject, WorkerRequest, WorkerResponse } from '@/workers/protocol'

const DEBOUNCE_MS = 160

/**
 * Owns the slicer worker. Re-slices whenever the image or settings change,
 * debounces bursts, and ignores results from stale jobs.
 */
export function useSlicer(): void {
  const settings = useSlicerStore((state) => state.settings)
  const surfaces = useSlicerStore((state) => state.surfaces)
  const cutShapes = useSlicerStore((state) => state.cutShapes)
  const artwork = useSlicerStore((state) => state.artwork)
  const workerRef = useRef<Worker | null>(null)
  const jobRef = useRef(0)

  useEffect(() => {
    const worker = new Worker(new URL('../workers/slicer.worker.ts', import.meta.url), {
      type: 'module',
    })
    workerRef.current = worker

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data
      if (message.jobId !== jobRef.current) return

      const runtime = useSliceRuntimeStore.getState()
      if (message.type === 'preview') {
        runtime.setResult({
          layers: message.layers,
          bounds: message.bounds,
          stats: message.stats,
        })
      } else if (message.type === 'gcode') {
        runtime.setGcode(message.gcode, message.stats, message.timeline)
      } else if (message.type === 'error') {
        runtime.setError(message.message)
      }
    }

    worker.onerror = (event) => {
      useSliceRuntimeStore
        .getState()
        .setError(event.message || 'The slicing worker crashed unexpectedly.')
    }

    return () => {
      worker.terminate()
      workerRef.current = null
    }
  }, [])

  useEffect(() => {
    const worker = workerRef.current
    if (!worker) return

    const sources = artwork.filter((art) => art.kind === 'image' || art.text.content.trim())
    if (!sources.length && !cutShapes.length) {
      useSliceRuntimeStore.getState().reset()
      return
    }

    let cancelled = false
    const jobId = ++jobRef.current

    useSliceRuntimeStore.getState().markSlicing()
    async function prepare() {
      const objects: SliceObject[] = []
      try {
        const byId = new Map(surfaces.map((surface) => [surface.id, surface]))
        for (const art of sources) {
          const image =
            art.kind === 'text'
              ? await renderText(art.text)
              : await fetch(art.image.url)
                  .then((response) => response.blob())
                  .then((blob) => createImageBitmap(blob))
          objects.push({
            id: art.id,
            image,
            placement: art.placement,
            engrave: art.engrave,
            surface: art.surfaceId ? byId.get(art.surfaceId) : undefined,
            cut: art.cut,
          })
          if (cancelled) return
        }
        const sourceName =
          sources.length === 1 && !cutShapes.length ? artworkName(sources[0]) : 'laser-artwork'
        const request: WorkerRequest = {
          type: 'slice',
          jobId,
          objects,
          cutShapes,
          sourceName,
          settings,
        }
        worker?.postMessage(
          request,
          objects.map((object) => object.image),
        )
        objects.length = 0
      } catch (error) {
        if (!cancelled) {
          useSliceRuntimeStore
            .getState()
            .setError(error instanceof Error ? error.message : 'Could not render the artwork.')
        }
      } finally {
        for (const object of objects) object.image.close()
      }
    }

    const timer = window.setTimeout(() => void prepare(), DEBOUNCE_MS)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      if (jobRef.current === jobId) {
        jobRef.current += 1
        worker.postMessage({ type: 'cancel', jobId })
      }
    }
  }, [settings, artwork, surfaces, cutShapes])
}
