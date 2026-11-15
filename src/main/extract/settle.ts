interface PageEvents {
  on(event: 'did-finish-load', listener: () => void): unknown
  on(
    event: 'did-start-navigation',
    listener: (event: unknown, url: string, isInPlace: boolean, isMainFrame: boolean) => void
  ): unknown
  on(
    event: 'did-fail-load',
    listener: (
      event: unknown,
      errorCode: number,
      errorDescription: string,
      url: string,
      isMainFrame: boolean
    ) => void
  ): unknown
}

// Chromium reports a load replaced by a newer navigation, as a bot check's reload is, as -3.
const ABORTED = -3

/**
 * Resolves once the page has gone `settleMs` without starting a new page load, or at `timeoutMs`.
 * Bot checks load a challenge page that reloads itself, so one load event isn't enough.
 */
export function waitUntilSettled(
  page: PageEvents,
  settleMs: number,
  timeoutMs: number
): Promise<'settled' | 'timeout' | 'failed'> {
  return new Promise((resolve) => {
    let timer: NodeJS.Timeout | undefined
    const finish = (result: 'settled' | 'timeout' | 'failed'): void => {
      clearTimeout(timer)
      clearTimeout(limit)
      resolve(result)
    }
    const limit = setTimeout(() => finish('timeout'), timeoutMs)
    // An in-place change, such as a client-side router's replaceState, loads nothing new.
    page.on('did-start-navigation', (_event, _url, isInPlace, isMainFrame) => {
      if (isMainFrame && !isInPlace) clearTimeout(timer)
    })
    page.on('did-fail-load', (_event, errorCode, _description, _url, isMainFrame) => {
      if (isMainFrame && errorCode !== ABORTED) finish('failed')
    })
    page.on('did-finish-load', () => {
      clearTimeout(timer)
      timer = setTimeout(() => finish('settled'), settleMs)
    })
  })
}

/** Resolves to the work's result, or to null once `ms` passes. */
export function orNullAfter<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms)
  })
  return Promise.race([work, deadline]).finally(() => clearTimeout(timer))
}
