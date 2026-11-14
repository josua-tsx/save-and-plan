import type { Platform } from '@shared/types'
import { stripMobilePrefix } from './parseLink'

const DOMAINS: [Platform, string[]][] = [
  ['youtube', ['youtube.com', 'youtu.be']],
  ['facebook', ['facebook.com', 'fb.com', 'fb.watch']],
  ['instagram', ['instagram.com']],
  ['tiktok', ['tiktok.com']],
  ['x', ['x.com', 'twitter.com', 't.co']],
  ['reddit', ['reddit.com', 'redd.it']],
  ['pinterest', ['pin.it']]
]

export function detectPlatform(url: string): Platform {
  let host: string
  try {
    host = stripMobilePrefix(new URL(url).hostname)
  } catch {
    return 'other'
  }
  for (const [platform, domains] of DOMAINS) {
    if (domains.some((domain) => host === domain || host.endsWith(`.${domain}`))) return platform
  }
  // Pinterest uses country domains: pinterest.ph, pinterest.co.uk.
  if (host.split('.').slice(0, -1).includes('pinterest')) return 'pinterest'
  return 'other'
}
