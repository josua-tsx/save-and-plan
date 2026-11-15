/** The image in a paste or drop, when it holds exactly one file and that file is an image. */
export function singleImage<T extends { type: string }>(files: ArrayLike<T>): T | null {
  return files.length === 1 && files[0].type.startsWith('image/') ? files[0] : null
}
