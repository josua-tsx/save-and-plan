export type Platform =
  | 'youtube'
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'x'
  | 'reddit'
  | 'pinterest'
  | 'other'

export interface Save {
  id: string
  kind: 'link' | 'screenshot'
  url: string | null
  platform: Platform
  note: string
  title: string | null
  author: string | null
  thumbnailPath: string | null
  status: 'processing' | 'ready' | 'partial'
  done: boolean
  createdAt: string
  updatedAt: string
}

export type CreateLinkResult =
  | { ok: true; save: Save; duplicate: boolean }
  | { ok: false; error: 'invalid_url' }

export interface ShortcutState {
  accelerator: string
  registered: boolean
}
