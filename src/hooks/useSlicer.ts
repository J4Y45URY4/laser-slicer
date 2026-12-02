import { useEffect, useRef } from 'react'
import { useSlicerStore } from '@/store/useSlicerStore'
import { useSliceRuntimeStore } from '@/store/useSliceRuntimeStore'
import type { WorkerRequest, WorkerResponse } from '@/workers/protocol'

const DEBOUNCE_MS = 160

/**
 * Owns the slicer worker. Re-slices whenever the image or settings change,
 * debounces bursts, and ignores results from stale jobs.
 */
export function useSlicer(): void {
  const settings = useSlicerStore((state) => state.settings)
  const image = useSlicerStore((state) => state.image)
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
          raster: message.raster,
          contours: message.contours,
          bounds: message.bounds,
          stats: message.stats,
        })
      } else if (message.type === 'gcode') {
        runtime.setGcode(message.gcode, message.stats)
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

    if (!image) {
      useSliceRuntimeStore.getState().reset()
      return
    }

    let cancelled = false
    const jobId = ++jobRef.current

    const timer = window.setTimeout(() => {
      useSliceRuntimeStore.getState().markSlicing()

      fetch(image.url)
        .then((response) => response.blob())
        .then((blob) => createImageBitmap(blob))
        .then((bitmap) => {
          if (cancelled) {
            bitmap.close()
            return
          }
          const request: WorkerRequest = {
            type: 'slice',
            jobId,
            image: bitmap,
            sourceName: image.name,
            settings,
          }
          worker.postMessage(request, [bitmap])
        })
        .catch((error: unknown) => {
          if (cancelled) return
          const message =
            error instanceof Error ? error.message : 'Could not decode that image.'
          useSliceRuntimeStore.getState().setError(message)
        })
    }, DEBOUNCE_MS)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      if (jobRef.current === jobId) {
        jobRef.current += 1
        worker.postMessage({ type: 'cancel', jobId })
      }
    }
  }, [settings, image])
}
