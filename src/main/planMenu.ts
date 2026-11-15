import type { MenuItemConstructorOptions } from 'electron'
import { dayLabel } from '@shared/days'
import type { PlanDays } from '@shared/types'

interface MenuActions {
  move(day: string): void
  remove(): void
}

/** The week card's menu. Kept free of Electron so it can be tested. */
export function menuTemplate(
  plan: PlanDays,
  itemId: string,
  today: string,
  act: MenuActions
): MenuItemConstructorOptions[] {
  const current = plan.days.find((day) => day.items.some((item) => item.id === itemId))
  const done = current?.items.find((item) => item.id === itemId)?.done ?? false
  return [
    {
      label: 'Move to',
      enabled: !done,
      submenu: plan.days
        .filter((day) => day.day >= today)
        .map((day) => ({
          label: dayLabel(day.day),
          enabled: day.day !== current?.day,
          click: () => act.move(day.day)
        }))
    },
    { type: 'separator' },
    { label: 'Remove from plan', click: () => act.remove() }
  ]
}
