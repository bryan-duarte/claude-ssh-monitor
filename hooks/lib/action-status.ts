import type { EngineInterface as Engine } from 'claude-code'
import { BRAND } from './mod'
import type { ActionResult, ActionStatus } from './schemas'
import { readIsConsoleOpen, updateActionStatus } from './store'

const SUCCESS_CLEAR_MS = 6000
const FAILURE_TOAST_MS = 8000

let nextStatusId = 1

type StatusReport = Omit<ActionStatus, 'id'>

const toastText = (status: StatusReport): string => `${BRAND}: ${[status.text, status.detail].filter(Boolean).join(' ')}`

export async function clearStatus($: Engine, id?: number): Promise<void> {
  await updateActionStatus($, current => (id === undefined || current?.id === id ? null : current))
}

export async function reportStatus($: Engine, status: StatusReport): Promise<number> {
  const id = nextStatusId++
  await updateActionStatus($, () => ({ id, ...status }))
  if (status.tone === 'ok') $.clock.after(SUCCESS_CLEAR_MS, () => void clearStatus($, id))
  const isFinished = status.tone !== 'running'
  if (isFinished && !(await readIsConsoleOpen($))) {
    $.ui.toast(toastText(status), status.tone === 'failed' ? { timeoutMs: FAILURE_TOAST_MS } : undefined)
  }
  return id
}

export const statusOfResult = (result: ActionResult): StatusReport =>
  result.ok
    ? { tone: 'ok', text: result.message, detail: null }
    : { tone: 'failed', text: result.message, detail: result.detail || null }

export async function runWithStatus($: Engine, runningText: string, run: () => Promise<ActionResult>): Promise<ActionResult> {
  await reportStatus($, { tone: 'running', text: runningText, detail: null })
  const result = await run()
  await reportStatus($, statusOfResult(result))
  return result
}
