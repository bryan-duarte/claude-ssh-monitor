import type { EngineInterface as Engine } from 'claude-code'
import { runAction, runActionCommand } from './action-run'
import { reportStatus, runWithStatus } from './action-status'
import type { HostSnapshot, Tunnel } from './schemas'
import { isFiniteNumber, isRecord } from './schemas'
import { readTunnels, updateTunnels } from './store'

const MAC_KERNEL = 'Darwin'
const URL_OPENER_TIMEOUT_MS = 5000

let urlOpener: string | null = null

export const tunnelOfPort = (tunnels: Tunnel[], label: string, remotePort: number): Tunnel | null =>
  tunnels.find(tunnel => tunnel.label === label && tunnel.remotePort === remotePort && tunnel.state === 'running') ?? null

const localUrl = (localPort: number): string => `http://127.0.0.1:${localPort}`

function tunnelOrNull(candidate: unknown): Tunnel | null {
  if (!isRecord(candidate)) return null
  const isTunnel =
    typeof candidate.label === 'string' &&
    isFiniteNumber(candidate.remotePort) &&
    isFiniteNumber(candidate.localPort) &&
    (candidate.state === 'running' || candidate.state === 'exited')
  return isTunnel ? (candidate as Tunnel) : null
}

export async function refreshTunnels($: Engine): Promise<void> {
  const listed = await runActionCommand($, ['tunnel-list'])
  if (!listed.ok) return
  const rows = Array.isArray(listed.data.tunnels) ? listed.data.tunnels : []
  const tunnels = rows.map(tunnelOrNull).filter((tunnel): tunnel is Tunnel => tunnel !== null)
  const current = await readTunnels($)
  if (JSON.stringify(current) !== JSON.stringify(tunnels)) await updateTunnels($, () => tunnels)
}

async function openerOf($: Engine): Promise<string> {
  if (urlOpener) return urlOpener
  const kernel = await $.process.run(['uname', '-s'], { timeoutMs: URL_OPENER_TIMEOUT_MS })
  urlOpener = kernel.stdout.trim() === MAC_KERNEL ? 'open' : 'xdg-open'
  return urlOpener
}

async function openUrl($: Engine, url: string): Promise<void> {
  const opened = await openerOf($)
    .then(opener => $.process.run([opener, url], { timeoutMs: URL_OPENER_TIMEOUT_MS }))
    .catch(() => null)
  if (opened?.exitCode !== 0) await reportStatus($, { tone: 'ok', text: `The tunnel is open at ${url}`, detail: null })
}

export async function openPort($: Engine, host: HostSnapshot, port: number): Promise<void> {
  const tunnel = tunnelOfPort(await readTunnels($), host.label, port)
  if (tunnel) return openUrl($, localUrl(tunnel.localPort))
  const started = await runWithStatus($, `Opening a tunnel to :${port} on ${host.label}…`, () =>
    runAction($, 'tunnel-open', host.label, [String(port)]),
  )
  if (!started.ok) return
  await refreshTunnels($)
  const localPort = Number(started.data.local_port)
  const hasLocalPort = Number.isInteger(localPort) && localPort > 0
  if (hasLocalPort) await openUrl($, localUrl(localPort))
}

export async function stopTunnel($: Engine, host: HostSnapshot, port: number): Promise<void> {
  await runWithStatus($, `Stopping the tunnel to :${port} on ${host.label}…`, () =>
    runAction($, 'tunnel-stop', host.label, [String(port)]),
  )
  await refreshTunnels($)
}

export async function togglePin($: Engine, host: HostSnapshot, port: number, isPinned: boolean): Promise<void> {
  const runningText = `${isPinned ? 'Unpinning' : 'Pinning'} :${port} on ${host.label}…`
  await runWithStatus($, runningText, () => runAction($, isPinned ? 'unpin' : 'pin', host.label, [String(port)]))
}
