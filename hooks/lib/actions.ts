import type { EngineInterface as Engine } from 'claude-code'
import { dialogOf, dockerPrunePlan, escalationOf } from './action-dialogs'
import { runAction } from './action-run'
import { reportStatus, runWithStatus } from './action-status'
import { openDialog } from './dialog-pane'
import type { AskOption, AskPlan, HostSnapshot, PendingDialog } from './schemas'
import { readCheckingPruneOn, updateCheckingPruneOn } from './store'

const runningText = (plan: AskPlan, option: AskOption): string => `${option.label} on ${plan.label}…`

export async function runChosen($: Engine, dialog: PendingDialog, option: AskOption): Promise<void> {
  const { plan } = dialog
  const actionArguments = [...plan.args, ...option.flags]
  const result = await runWithStatus($, runningText(plan, option), () => runAction($, plan.name, plan.label, actionArguments))
  const escalation = escalationOf(dialog, option, result)
  if (escalation) await openDialog($, escalation)
}

export async function confirmAndRun($: Engine, plan: AskPlan): Promise<void> {
  await openDialog($, dialogOf(plan))
}

const numberOrZero = (candidate: unknown): number => Number(candidate) || 0

export async function previewPrune($: Engine, host: HostSnapshot): Promise<void> {
  if (await readCheckingPruneOn($)) return
  await updateCheckingPruneOn($, () => host.label)
  const preview = await runAction($, 'docker-prune', host.label, ['--preview']).finally(() =>
    updateCheckingPruneOn($, () => null),
  )
  if (!preview.ok) {
    await reportStatus($, { tone: 'failed', text: `Docker prune · ${preview.message}`, detail: preview.detail || null })
    return
  }
  const sizes = { imagesKib: numberOrZero(preview.data.images_kb), volumesKib: numberOrZero(preview.data.volumes_kb) }
  await confirmAndRun($, dockerPrunePlan(host, sizes))
}
