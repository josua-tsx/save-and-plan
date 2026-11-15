interface PageEvents {
  on(event: 'did-finish-load', listener: () => void): unknown
  on(
    event: 'did-start-navigation',
    listener: (event: unknown, url: string, isInPlace: boolean, isMainFrame: boolean) => void
  ): unknown
}

/**
 * Resolves once the page has gone `settleMs` without starting a new page load, or at `timeoutMs`.
 * Bot checks load a challenge page that reloads itself, so one load event isn't enough.
 */
export function waitUntilSettled(
  page: PageEvents,
  settleMs: number,
  timeoutMs: number
): Promise<'settled' | 'timeout'> {
  return new Promise((resolve) => {
    let timer: NodeJS.Timeout | undefined
    const limit = setTimeout(() => {
      clearTimeout(timer)
      resolve('timeout')
    }, timeoutMs)
    // An in-place change, such as a client-side router's replaceState, loads nothing new.
    page.on('did-start-navigation', (_event, _url, isInPlace, isMainFrame) => {
      if (isMainFrame && !isInPlace) clearTimeout(timer)
    })
    page.on('did-finish-load', () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        clearTimeout(limit)
        resolve('settled')
      }, settleMs)
    })
  })
}
