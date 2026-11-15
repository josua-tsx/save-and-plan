export type NavigationTarget = 'today'

/**
 * Holds the view a notification click asked for. The library takes it after it loads,
 * so the request still lands when the click had to build the main window again.
 */
export interface Navigation {
  request(view: NavigationTarget): void
  take(): NavigationTarget | null
}

export function createNavigation(): Navigation {
  let pending: NavigationTarget | null = null
  return {
    request: (view) => {
      pending = view
    },
    take: () => {
      const view = pending
      pending = null
      return view
    }
  }
}
