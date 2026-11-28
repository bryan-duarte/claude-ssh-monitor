import type { EngineInterface as Engine, On } from 'claude-code'
import { runChosen } from './actions'
import { closeDialog } from './dialog-pane'
import { DIALOG_PANE } from './mod'
import { TOKYO_NIGHT as c } from './palette'
import type { AskOption, PendingDialog } from './schemas'
import { readDialog, updateDialog } from './store'
import { uiGlyph } from './ui/glyphs'
import { forSurface, type Tree, type Ui, uiOf } from './ui/ui'

const CANCEL_LABEL = 'Cancel'

const isSameDialog = (current: PendingDialog | null, pressed: PendingDialog): boolean =>
  current !== null && JSON.stringify(current) === JSON.stringify(pressed)

async function chooseOption($: Engine, dialog: PendingDialog, option: AskOption): Promise<void> {
  let isClaimed = false
  await updateDialog($, current => {
    isClaimed = isSameDialog(current, dialog)
    return isClaimed ? null : current
  })
  if (!isClaimed) return
  await closeDialog($)
  await runChosen($, dialog, option)
}

function dialogLines(ui: Ui, dialog: PendingDialog): Tree {
  const { Box, Text } = ui.el
  return (
    <Box key="dialog-lines" flexDirection="column">
      {dialog.lines.map((line, index) => (
        <Text key={`dialog-line-${index}`} color={line.isWarning ? c.yellow : c.foreground}>
          {line.isWarning ? `${uiGlyph('triangle-alert')} ${line.text}` : line.text}
        </Text>
      ))}
    </Box>
  )
}

export function wireDialog(on: On): void {
  on('ui.close', { id: DIALOG_PANE }, async ($, e, next) => {
    await updateDialog($, () => null)
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: DIALOG_PANE }, async ($, e) => {
    const ui = uiOf($, e)
    const { Box, Button, Text } = ui.el
    const dialog = await readDialog($)
    if (!dialog) return forSurface(ui, <Text color={c.comment}>Nothing to confirm.</Text>)
    const optionButtons = dialog.options.map((option, index) => (
      <Button key={`dialog-option-${index}`} hotkey={String(index + 1)} onPress={() => void chooseOption($, dialog, option)}>
        <Text color={c.red}>{option.label}</Text>
      </Button>
    ))
    return forSurface(
      ui,
      <Box flexDirection="column" paddingX={1} paddingTop={1} rowGap={1}>
        {dialogLines(ui, dialog)}
        <Box key="dialog-buttons" columnGap={2} flexWrap="wrap">
          {optionButtons}
          <Button key="dialog-cancel" autoFocus onPress={() => void closeDialog($)}>
            {CANCEL_LABEL}
          </Button>
        </Box>
      </Box>,
    )
  })
}
