import { CUT_TOOLS, type DrawTool } from '@/lib/drawnCut'
import { useEffect, useRef, useState } from 'react'
import { SafetyBanner } from './components/layout/SafetyBanner'
import { TopBar } from './components/layout/TopBar'
import { GcodePanel } from './components/output/GcodePanel'
import { StatsPanel } from './components/output/StatsPanel'
import { CutPanel } from './components/panels/CutPanel'
import { ImportPanel } from './components/panels/ImportPanel'
import { MachinePanel } from './components/panels/MachinePanel'
import { JobPresetsPanel } from './components/panels/PresetsPanel'
import { OfflineInstall } from './pwa/OfflineInstall'
import { PlacementPanel } from './components/panels/PlacementPanel'
import { RasterPanel } from './components/panels/RasterPanel'
import { SurfacesPanel } from './components/panels/SurfacesPanel'
import { PreviewStage } from './components/preview/PreviewStage'
import { useSlicer } from './hooks/useSlicer'
import { useSlicerStore } from './store/useSlicerStore'

type WorkspacePanel = 'setup' | 'review'
type MobilePanel = 'setup' | 'bed' | 'review'
const MOBILE_PANELS = [
  { value: 'setup', label: 'Setup' },
  { value: 'bed', label: 'Work bed' },
  { value: 'review', label: 'Output' },
] as const
const WORKSPACE_PANELS = [
  { value: 'setup', label: 'Job setup' },
  { value: 'review', label: 'Review job' },
] as const

const toolClass =
  'min-h-10 rounded-xl px-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45'

export default function App() {
  useSlicer()
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>('setup')
  const mainRef = useRef<HTMLElement>(null)
  const demoLoaded = useRef(false)
  const [panel, setPanel] = useState<WorkspacePanel>('setup')
  const [drawTool, setDrawTool] = useState<DrawTool | null>(null)
  const [sourceOpen, setSourceOpen] = useState(true)
  const inputRef = useRef<HTMLInputElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const selected = useSlicerStore((state) =>
    state.artwork.find((art) => art.id === state.selectedId),
  )
  const addText = useSlicerStore((state) => state.addText)
  const loadImage = useSlicerStore((state) => state.loadImage)
  const setPlacement = useSlicerStore((state) => state.setPlacement)
  const canUndo = useSlicerStore((state) => state.undoStack.length > 0)
  const canRedo = useSlicerStore((state) => state.redoStack.length > 0)
  const undo = useSlicerStore((state) => state.undo)
  const redo = useSlicerStore((state) => state.redo)
  const notice = useSlicerStore((state) => state.notice)
  const dismissNotice = useSlicerStore((state) => state.dismissNotice)
  const bed = useSlicerStore((state) => state.settings.bed)

  useEffect(() => {
    if (!demoLoaded.current && new URLSearchParams(window.location.search).has('demo')) {
      demoLoaded.current = true
      if (!useSlicerStore.getState().artwork.length) {
        useSlicerStore.getState().loadDemoImage()
      }
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(dismissNotice, 5000)
    return () => window.clearTimeout(timer)
  }, [notice, dismissNotice])

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.defaultPrevented) return
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('input, textarea, select, [contenteditable]')
      )
        return
      const key = event.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      event.preventDefault()
      if (key === 'y' || event.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [undo, redo])

  function showMobile(next: MobilePanel) {
    setMobilePanel(next)
    if (next !== 'bed') {
      setPanel(next)
      sidebarRef.current?.scrollTo({ top: 0 })
    }
    mainRef.current?.scrollTo({ top: 0 })
  }

  function showSetup() {
    showMobile('setup')
    setSourceOpen(true)
    sidebarRef.current?.scrollTo({ top: 0 })
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-white">
      <a
        href="#workspace"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:p-2"
      >
        Skip to workspace
      </a>
      <TopBar />
      <SafetyBanner />
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => {
          for (const file of Array.from(event.target.files ?? [])) loadImage(file)
          event.target.value = ''
        }}
      />

      <main
        ref={mainRef}
        id="workspace"
        tabIndex={-1}
        className="grid min-h-0 flex-1 auto-rows-max overflow-y-auto lg:grid-cols-[320px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[350px_minmax(0,1fr)]"
      >
        <section
          aria-labelledby="bed-title"
          className={
            (mobilePanel === 'bed' ? '' : 'hidden ') +
            'pastel-workspace min-w-0 p-3 lg:col-start-2 lg:row-start-1 lg:flex lg:min-h-0 lg:flex-col lg:p-5'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-t-2xl border border-b-0 border-ink-700 bg-white/90 px-3 py-2.5 sm:px-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h2 id="bed-title" className="workshop-heading text-3xl">
                Work bed
              </h2>
              <span className="font-mono text-[10px] text-ink-500">
                {bed.widthMm} × {bed.heightMm} mm
              </span>
            </div>
            <div className="flex gap-1.5" role="group" aria-label="Edit history">
              <button
                type="button"
                onClick={undo}
                disabled={!canUndo}
                aria-keyshortcuts="Control+Z Meta+Z"
                className={toolClass + ' bg-ink-850 text-ink-300'}
              >
                Undo
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={!canRedo}
                aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
                className={toolClass + ' bg-ink-850 text-ink-300'}
              >
                Redo
              </button>
            </div>
            <div
              role="group"
              aria-label="Work bed tools"
              className="flex flex-wrap items-center gap-1.5"
            >
              <button
                type="button"
                className={toolClass + ' bg-pastel-lilac text-laser-600 hover:bg-laser-500/20'}
                onClick={() => {
                  showSetup()
                  inputRef.current?.click()
                }}
              >
                Add images
              </button>
              <button
                type="button"
                className={toolClass + ' bg-pastel-mint text-vector-500 hover:bg-vector-500/20'}
                onClick={() => {
                  addText()
                  showSetup()
                }}
              >
                Add text
              </button>
              <button
                type="button"
                disabled={!selected}
                className={toolClass + ' bg-pastel-sky text-sky-ink hover:bg-pastel-sky/65'}
                onClick={() => setPlacement({ anchor: 'center', offsetXMm: 0, offsetYMm: 0 })}
              >
                Center
              </button>
              <button
                type="button"
                disabled={!selected}
                className={toolClass + ' bg-pastel-peach text-peach-ink hover:bg-pastel-peach/65'}
                onClick={() => {
                  if (!selected) return
                  const { rotationDeg } = selected.placement
                  setPlacement({ rotationDeg: rotationDeg + 90 })
                }}
              >
                Rotate 90°
              </button>
              <label className="flex min-h-10 items-center gap-1.5 rounded-xl bg-pastel-mint px-2 text-xs font-semibold text-vector-500">
                <span>Draw cut</span>
                <select
                  aria-label="Cut drawing tool"
                  className="min-h-9 rounded-md bg-white px-1.5"
                  value={drawTool ?? ''}
                  onChange={(event) => {
                    const tool = event.target.value
                    setDrawTool(tool in CUT_TOOLS ? (tool as DrawTool) : null)
                  }}
                >
                  <option value="">Select artwork</option>
                  {Object.entries(CUT_TOOLS).map(([tool, label]) => (
                    <option key={tool} value={tool}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <div className="h-[clamp(300px,54vh,620px)] min-h-0 lg:h-auto lg:flex-1">
            <PreviewStage
              drawTool={drawTool}
              onCancelDraw={() => setDrawTool(null)}
              onBrowse={() => inputRef.current?.click()}
              onAddText={() => {
                addText()
                showSetup()
              }}
            />
          </div>
        </section>

        <aside
          ref={sidebarRef}
          aria-label="Job settings and output"
          className={
            (mobilePanel === 'bed' ? 'hidden ' : '') +
            'panel-scroll min-w-0 border-t border-ink-700 bg-white lg:col-start-1 lg:row-start-1 lg:block lg:min-h-0 lg:overflow-y-auto lg:border-t-0 lg:border-r'
          }
        >
          <nav
            aria-label="Job workflow"
            className="sticky top-0 z-10 hidden grid-cols-2 lg:grid gap-1.5 border-b border-ink-700 bg-white p-3"
          >
            {WORKSPACE_PANELS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={panel === value}
                onClick={() => showMobile(value)}
                className={
                  toolClass +
                  (panel === value
                    ? ' bg-laser-500 text-white'
                    : ' bg-pastel-sky text-sky-ink hover:bg-pastel-sky/75')
                }
              >
                {label}
              </button>
            ))}
          </nav>

          <div hidden={panel !== 'setup'}>
            <ImportPanel
              open={sourceOpen}
              onToggle={() => setSourceOpen((open) => !open)}
              onBrowse={() => inputRef.current?.click()}
            />
            <JobPresetsPanel />
            <PlacementPanel />
            <RasterPanel />
            <SurfacesPanel />
            <CutPanel />
            <MachinePanel />
            <OfflineInstall />
            <div className="px-3 pb-3">
              <button
                type="button"
                onClick={() => showMobile('review')}
                className={
                  toolClass + ' w-full bg-laser-500/10 text-laser-600 hover:bg-laser-500/20'
                }
              >
                Review job →
              </button>
            </div>
          </div>
          <div hidden={panel !== 'review'}>
            <StatsPanel />
            <details className="border-t border-ink-700">
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-ink-200">
                Inspect G-code
              </summary>
              <GcodePanel />
            </details>
          </div>
        </aside>
      </main>
      <div className="border-t border-ink-700 bg-white px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 lg:hidden">
        <nav
          aria-label="Mobile workspace"
          className="grid grid-cols-[repeat(3,minmax(0,1fr))_auto_auto] gap-1.5"
        >
          {MOBILE_PANELS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={mobilePanel === value}
              onClick={() => showMobile(value)}
              className={
                'min-h-11 rounded-lg text-xs font-semibold ' +
                (mobilePanel === value ? 'bg-laser-500 text-white' : 'bg-pastel-sky text-sky-ink')
              }
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            className="min-h-11 rounded-lg bg-ink-850 px-1.5 text-[11px] font-semibold text-ink-300 disabled:opacity-40"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            className="min-h-11 rounded-lg bg-ink-850 px-1.5 text-[11px] font-semibold text-ink-300 disabled:opacity-40"
          >
            Redo
          </button>
        </nav>
      </div>
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-20 z-30 mx-auto max-w-md lg:bottom-4"
      >
        {notice && (
          <div className="pointer-events-auto flex items-center justify-between gap-3 rounded-xl border border-ink-700 bg-white px-3 py-2 text-sm text-ink-200 shadow-lg">
            <span className="min-w-0 break-words">{notice.message}</span>
            <button
              type="button"
              onClick={dismissNotice}
              className="min-h-9 shrink-0 rounded-md px-2 text-xs font-semibold text-laser-600"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
