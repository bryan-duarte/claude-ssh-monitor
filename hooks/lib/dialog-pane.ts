import type { EngineInterface as Engine } from 'claude-code'
import { DIALOG_PANE } from './mod'
import { TOKYO_NIGHT as c } from './palette'
import type { PendingDialog } from './schemas'
import { updateDialog } from './store'

const DIALOG_ROWS = 10
const DIALOG_COLUMNS = 48

export async function openDialog($: Engine, dialog: PendingDialog): Promise<void> {
  await updateDialog($, () => dialog)
  await $.ui.open({
    id: DIALOG_PANE,
    title: dialog.plan.header,
    focus: true,
    closeOnEscape: true,
    holdToasts: true,
    rows: DIALOG_ROWS,
    columns: DIALOG_COLUMNS,
    backgroundColor: c.background,
  })
}

export async function closeDialog($: Engine): Promise<void> {
  await updateDialog($, () => null)
  await $.ui.close({ id: DIALOG_PANE })
}
