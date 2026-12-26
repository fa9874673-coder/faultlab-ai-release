// Only for a separately authorized, same-origin deployment. Excluded from offline builds.
export const mode = 'Workers AI'

export async function provider(input, signal) {
  const response = await fetch('/reason', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    body: JSON.stringify(input),
    signal
  })
  if (response.status === 429) throw new Error('limit')
  let data = {}
  try {
    data = await response.json()
  } catch {
    if (!response.ok) throw new Error('unavailable')
    throw new Error('format')
  }
  if (!response.ok) throw new Error(data?.code || 'unavailable')
  return data
}
