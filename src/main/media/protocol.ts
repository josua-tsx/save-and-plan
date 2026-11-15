import { net, protocol } from 'electron'
import { pathToFileURL } from 'node:url'
import { resolveMediaPath } from './files'

const SCHEME = 'sap-media'

export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }
  ])
}

export function handleMediaProtocol(root: string): void {
  protocol.handle(SCHEME, (request) => {
    const url = new URL(request.url)
    const path =
      url.host === 'local'
        ? resolveMediaPath(root, decodeURIComponent(url.pathname.slice(1)))
        : null
    if (!path) return new Response('Not found', { status: 404 })
    return net.fetch(pathToFileURL(path).toString())
  })
}
