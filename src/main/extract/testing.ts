/** A Response with a settable final `url`, which constructed responses leave empty. */
export function fakeResponse(
  body: string | Uint8Array<ArrayBuffer>,
  init: { status?: number; url?: string; contentType?: string } = {}
): Response {
  const response = new Response(body, {
    status: init.status ?? 200,
    headers: { 'content-type': init.contentType ?? 'text/html; charset=utf-8' }
  })
  Object.defineProperty(response, 'url', { value: init.url ?? '' })
  return response
}
