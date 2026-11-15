export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

export interface Extraction {
  title?: string
  author?: string
  caption?: string
  imageUrl?: string
  durationSeconds?: number
}

/**
 * Returns `{}` when the link gives nothing useful (gone, private, behind a login).
 * Throws when it may work later (offline, timeout, rate limit, server error).
 */
export type Extractor = (url: string, fetch: Fetcher) => Promise<Extraction>
