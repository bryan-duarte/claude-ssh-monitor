import { TOKYO_NIGHT as c } from '../palette'
import type { ActionStatus, ActionStatusTone } from '../schemas'
import type { Tree, Ui } from './ui'
import { textButton, uiGlyph } from './widgets'

const TONE_LOOK: Record<ActionStatusTone, { mark: string; color: string }> = {
  running: { mark: '•', color: c.comment },
  ok: { mark: uiGlyph('check'), color: c.green },
  failed: { mark: uiGlyph('close'), color: c.red },
}

export function statusLine(ui: Ui, status: ActionStatus | null, onDismiss: () => void): Tree {
  if (!status) return null
  const { Box, Text } = ui.el
  const { mark, color } = TONE_LOOK[status.tone]
  const isFailure = status.tone === 'failed'
  return (
    <Box key="action-status" paddingX={1} columnGap={2} justifyContent="space-between" alignItems="flex-start">
      <Box flexDirection="column" flexShrink={1} minWidth={0}>
        <Text color={color}>{`${mark} ${status.text}`}</Text>
        {status.detail ? <Text color={c.comment}>{`  ${status.detail}`}</Text> : null}
      </Box>
      {isFailure ? textButton(ui, 'dismiss-action-status', uiGlyph('close'), c.dim, onDismiss) : null}
    </Box>
  )
}
