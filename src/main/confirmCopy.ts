const MAX_NAME = 60

const short = (name: string): string =>
  name.length > MAX_NAME ? `${name.slice(0, MAX_NAME - 1)}…` : name

function list(names: string[]): string {
  if (names.length <= 2) return names.join(' and ')
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`
}

export interface ConfirmCopy {
  message: string
  detail: string
}

export function deleteSaveCopy(name: string, plans: string[]): ConfirmCopy {
  const images = 'Its images will be deleted too.'
  return {
    message: `Delete "${short(name)}"?`,
    detail: plans.length ? `It will be removed from ${list(plans.map(short))}. ${images}` : images
  }
}

export function deleteSavesCopy(count: number, plans: string[]): ConfirmCopy {
  const images = 'Their images will be deleted too.'
  return {
    message: `Delete ${count} saves?`,
    detail: plans.length ? `They will be removed from ${list(plans.map(short))}. ${images}` : images
  }
}

export function deleteFolderCopy(name: string, saves: number): ConfirmCopy {
  return {
    message: `Delete "${short(name)}"?`,
    detail: `Its ${saves === 1 ? '1 save stays' : `${saves} saves stay`} in your library.`
  }
}

export function deletePlanCopy(name: string, items: number): ConfirmCopy {
  const leave = items === 1 ? '1 item leaves' : `${items} items leave`
  return {
    message: `Delete "${short(name)}"?`,
    detail: `Its ${leave} the plan. The saves stay in your library.`
  }
}
