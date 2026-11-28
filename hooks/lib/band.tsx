import type { On, RenderElement } from 'claude-code'
import { toggleConsole } from './console'
import { fixedPercentText } from './format'
import { activeAlertsOf, isStale, percentLevel } from './health'
import { BRAND } from './mod'
import { BAND, GRADIENTS, type Gradient, gradientAt } from './palette'
import type { HostSnapshot, MonitorHistory, MonitorSettings, PercentLevel } from './schemas'
import { readError, readHistory, readIsConsoleOpen, readSnapshot } from './store'
import { uiIcon } from './ui/icons'
import { forSurface, type Tree, type Ui, uiOf } from './ui/ui'
import { joinWith, meter, SEPARATOR, type UiGlyphName } from './ui/widgets'

const READING_CELLS = 4
const PERCENT_SCALE = 100
const TOGGLE_HOTKEY = 'm'
const TOGGLE_COLUMNS = 4
const OVERFLOW_COLUMNS = 4
const READING_COLUMNS = 1 + 1 + READING_CELLS + 1 + 6
const READINGS_PER_HOST = 2
const LABEL_ICON_AND_GAP_COLUMNS = 3
const ALERT_MARK_COLUMNS = 2
const STALE_MARK_COLUMNS = 2
const OPEN_TOGGLE_GLYPH = '◨'
const CLOSED_TOGGLE_GLYPH = '◫'
const FAILED_POLL_MARK = '!'
const LEVEL_MARKS: Record<PercentLevel, string> = { critical: '!!', warning: '!', normal: '' }
const LEVEL_COLORS: Record<PercentLevel, string> = { critical: BAND.red, warning: BAND.yellow, normal: BAND.dim }
const UNREACHABLE_MARKS = {
  pending: { mark: '…', color: BAND.dim },
  down: { mark: '✕', color: BAND.red },
  auth: { mark: 'auth', color: BAND.yellow },
} as const

function reading(
  ui: Ui,
  key: string,
  glyph: UiGlyphName,
  percent: number | null,
  gradient: Gradient,
  settings: MonitorSettings,
): Tree {
  const { Box, Text } = ui.el
  const level = percentLevel(percent, settings)
  const loadColor = gradientAt(gradient, (percent ?? 0) / PERCENT_SCALE)
  return (
    <Box key={key} columnGap={1} flexShrink={0} alignItems="center">
      {uiIcon(ui, glyph, loadColor)}
      {meter(ui, `${key}-meter`, percent, READING_CELLS, gradient, BAND.empty)}
      <Text color={LEVEL_COLORS[level]}>{`${fixedPercentText(percent)}${LEVEL_MARKS[level]}`}</Text>
    </Box>
  )
}

function hostSegment(ui: Ui, host: HostSnapshot, settings: MonitorSettings, history: MonitorHistory): Tree {
  const { Box, Text } = ui.el
  const key = `host-${host.label}`
  const hasActiveAlert = activeAlertsOf(history, host.label).length > 0
  const label = (
    <Box columnGap={1} alignItems="center" flexShrink={0}>
      {uiIcon(ui, 'server', BAND.blue)}
      <Text color={BAND.blue} weight="semibold">
        {host.label}
      </Text>
      {hasActiveAlert ? <Box key={`${key}-alert`}>{uiIcon(ui, 'triangle-alert', BAND.red)}</Box> : null}
    </Box>
  )
  if (host.state !== 'ok') {
    const { mark, color } = UNREACHABLE_MARKS[host.state]
    return (
      <Box key={key} columnGap={1} flexShrink={0} alignItems="center">
        {label}
        <Text color={color}>{mark}</Text>
      </Box>
    )
  }
  return (
    <Box key={key} columnGap={1} flexShrink={0} alignItems="center">
      {label}
      {reading(ui, `${key}-cpu`, 'cpu', host.cpu_pct, GRADIENTS.cpu, settings)}
      {reading(ui, `${key}-mem`, 'memory-stick', host.mem_pct, GRADIENTS.memory, settings)}
      {isStale(host, settings) ? <Text color={BAND.dim}>?</Text> : null}
    </Box>
  )
}

const segmentColumns = (host: HostSnapshot): number =>
  host.label.length +
  LABEL_ICON_AND_GAP_COLUMNS +
  ALERT_MARK_COLUMNS +
  (host.state === 'ok'
    ? READINGS_PER_HOST * (READING_COLUMNS + 1) + STALE_MARK_COLUMNS
    : UNREACHABLE_MARKS[host.state].mark.length + 1)

function hostsThatFit(hosts: HostSnapshot[], bodyColumns: number): HostSnapshot[] {
  let room = bodyColumns - TOGGLE_COLUMNS - OVERFLOW_COLUMNS - 2
  const shown: HostSnapshot[] = []
  for (const host of hosts) {
    const needed = segmentColumns(host) + 3
    if (shown.length > 0 && needed > room) break
    shown.push(host)
    room -= needed
  }
  return shown
}

export function wireBand(on: On): void {
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const ui = uiOf($, e)
    const { Box, Button, Text } = ui.el
    const snapshot = await readSnapshot($)
    const error = await readError($)
    const isOpen = await readIsConsoleOpen($)
    const divider = (): Tree => <Text color={BAND.dim}>{SEPARATOR}</Text>
    const toggle = (
      <Button key="toggle" plain hotkey={TOGGLE_HOTKEY} onPress={() => void toggleConsole($)}>
        <Text color={isOpen ? BAND.blue : BAND.dim}>{isOpen ? OPEN_TOGGLE_GLYPH : CLOSED_TOGGLE_GLYPH}</Text>
      </Button>
    )
    const failedPoll = error ? (
      <Text color={BAND.red} weight="semibold">
        {FAILED_POLL_MARK}
      </Text>
    ) : null
    const frame = (content: Tree[]): RenderElement =>
      forSurface(
        ui,
        <Box columnGap={1} justifyContent="flex-end" alignItems="center" width="100%" paddingX={1}>
          {content}
          {divider()}
          {toggle}
        </Box>,
      )
    if (!snapshot && error) return frame([<Text color={BAND.red}>{`${BRAND}: error`}</Text>, failedPoll])
    if (!snapshot) return frame([<Text color={BAND.dim}>{`${BRAND} …`}</Text>])
    if (snapshot.hosts.length === 0) return frame([<Text color={BAND.dim}>{`${BRAND}: add hosts`}</Text>])
    const shownHosts = hostsThatFit(snapshot.hosts, e.props.bodyColumns)
    const hiddenCount = snapshot.hosts.length - shownHosts.length
    const history = await readHistory($)
    const segments = shownHosts.map(host => hostSegment(ui, host, snapshot.settings, history))
    return frame([
      ...joinWith(segments, divider),
      hiddenCount > 0 ? <Text color={BAND.dim}>{`+${hiddenCount}`}</Text> : null,
      failedPoll,
    ])
  })
}
