import { weekdayLong } from '@shared/days'
import type { ArrangeError } from '@shared/types'

const MESSAGES: Record<ArrangeError, string | null> = {
  no_key: 'Add a Gemini key in Settings to arrange with AI.',
  key_rejected: "Gemini didn't accept the key. Check it in Settings.",
  busy: "Gemini's free limit is used up for now. Try again later.",
  offline: "Couldn't reach Gemini. The plan is unchanged.",
  invalid: "Gemini's answer didn't fit the plan. The plan is unchanged.",
  nothing: 'Nothing to arrange. A plan needs 2 unfinished items and 2 days left.',
  too_many: 'Arrange works on up to 100 unfinished items.',
  stopped: null
}

export function arrangeMessage(error: ArrangeError): string | null {
  return MESSAGES[error]
}

/** "Arranging Sunday to Wednesday" */
export function arrangingLabel(days: string[]): string {
  const first = weekdayLong(days[0])
  return days.length > 1
    ? `Arranging ${first} to ${weekdayLong(days.at(-1)!)}`
    : `Arranging ${first}`
}
