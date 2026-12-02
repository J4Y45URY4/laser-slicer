import type { WorkerRequest, WorkerResponse } from './protocol'

/**
 * The worker owns the whole pixel pipeline. Phase 0 only wires the message
 * contract; the slicing stages land in Phase 1/2.
 */
interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void
}

const scope = self as unknown as WorkerScope

scope.onmessage = (event) => {
  const message = event.data

  if (message.type === 'cancel') {
    return
  }

  scope.postMessage({
    type: 'error',
    jobId: message.jobId,
    message: 'The slicing pipeline is not wired up yet (Phase 1).',
  })
}
