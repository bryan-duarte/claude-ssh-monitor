export const PLUGIN = 'ssh-monitor'
export const CONSOLE_PANE = 'ssh-monitor'
export const DIALOG_PANE = 'ssh-monitor-dialog'
export const BRAND = 'ssh-monitor'
export const MILLISECONDS_PER_SECOND = 1000

export const nowInSeconds = (): number => Math.floor(Date.now() / MILLISECONDS_PER_SECOND)
