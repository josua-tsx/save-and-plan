export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

export interface Extraction {
  title?: string
  author?: string
  caption?: string
  imageUrl?: string
  durationSeconds?: number
  /** The link answered with an error, a login page, or a file, so a browser would show no post. */
  noPage?: true
}

/**
 * Returns `{}` when the link gives nothing useful (gone, private, behind a login).
 * Throws when it may work later (offline, timeout, rate limit, server error).
 */
export type Extractor = (url: string, fetch: Fetcher) => Promise<Extraction>

export interface RenderedPage {
  html: string
  finalUrl: string
  /** A JPEG of the top of the page, or null when capturing failed. */
  screenshot: Uint8Array | null
}

/** Loads a page in a real browser. Resolves null when it fails or times out; never throws. */
export type PageRenderer = (url: string) => Promise<RenderedPage | null>
