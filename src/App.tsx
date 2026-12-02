import { useEffect } from 'react'
import { SafetyBanner } from './components/layout/SafetyBanner'
import { TopBar } from './components/layout/TopBar'
import { GcodePanel } from './components/output/GcodePanel'
import { StatsPanel } from './components/output/StatsPanel'
import { CutPanel } from './components/panels/CutPanel'
import { ImportPanel } from './components/panels/ImportPanel'
import { MachinePanel } from './components/panels/MachinePanel'
import { PlacementPanel } from './components/panels/PlacementPanel'
import { RasterPanel } from './components/panels/RasterPanel'
import { PreviewStage } from './components/preview/PreviewStage'
import { useSlicer } from './hooks/useSlicer'
import { useSlicerStore } from './store/useSlicerStore'

export default function App() {
  useSlicer()

  useEffect(() => {
    // Shareable demo: /?demo=1 loads the generated test card on first paint.
    if (new URLSearchParams(window.location.search).has('demo')) {
      if (!useSlicerStore.getState().image) {
        useSlicerStore.getState().loadDemoImage()
      }
    }
  }, [])

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-ink-950">
      <TopBar />
      <SafetyBanner />

      <main className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[352px_minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[352px_minmax(0,1fr)_336px]">
        <aside className="panel-scroll border-b border-white/5 bg-ink-900 lg:min-h-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <ImportPanel />
          <PlacementPanel />
          <RasterPanel />
          <CutPanel />
          <MachinePanel />
          <div className="px-4 py-4">
            <p className="font-mono text-[9px] leading-relaxed text-ink-500">
              LaserSlicer v0.1 · runs fully offline
              <br />
              No images leave this device.
            </p>
          </div>
        </aside>

        <section className="min-h-0 bg-ink-950 p-3 lg:p-5">
          <div className="h-[min(72vh,760px)] lg:h-full">
            <PreviewStage />
          </div>
        </section>

        <aside className="hidden min-h-0 overflow-y-auto border-l border-white/5 bg-ink-900 xl:block">
          <StatsPanel />
          <GcodePanel />
        </aside>
      </main>
    </div>
  )
}
