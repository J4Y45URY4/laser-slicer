import { artworkName } from '@/source/artwork'
import { useCallback } from 'react'
import { downloadText, gcodeFilename } from '@/export/download'
import { useSlicerStore } from '@/store/useSlicerStore'
import { useSliceRuntimeStore } from '@/store/useSliceRuntimeStore'

export function useExportGcode() {
  const canExport = useSliceRuntimeStore(
    (state) => state.gcode !== null && state.status !== 'slicing',
  )
  const sourceName = useSlicerStore((state) =>
    state.artwork.length === 1 && !state.cutShapes.length
      ? artworkName(state.artwork[0])
      : 'laser-artwork',
  )
  const filename = gcodeFilename(sourceName)

  const exportGcode = useCallback(() => {
    const gcode = useSliceRuntimeStore.getState().gcode
    if (!gcode) return
    downloadText(gcodeFilename(sourceName), gcode)
  }, [sourceName])

  const copyGcode = useCallback(async (): Promise<boolean> => {
    const gcode = useSliceRuntimeStore.getState().gcode
    if (!gcode) return false
    try {
      await navigator.clipboard.writeText(gcode)
      return true
    } catch {
      return false
    }
  }, [])

  return { canExport, exportGcode, copyGcode, filename }
}
