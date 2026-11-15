export type Platform =
  'youtube' | 'facebook' | 'instagram' | 'tiktok' | 'x' | 'reddit' | 'pinterest' | 'other'

export interface Save {
  id: string
  kind: 'link' | 'screenshot'
  url: string | null
  platform: Platform
  note: string
  title: string | null
  author: string | null
  caption: string | null
  durationSeconds: number | null
  thumbnailPath: string | null
  screenshotPath: string | null
  status: 'processing' | 'ready' | 'partial'
  done: boolean
  createdAt: string
  updatedAt: string
}

export type CreateSaveResult =
  | { ok: true; save: Save; duplicate: boolean }
  | { ok: false; error: 'invalid_url' | 'invalid_image' | 'failed' }

export interface ShortcutState {
  accelerator: string
  registered: boolean
}
