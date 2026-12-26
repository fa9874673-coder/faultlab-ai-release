// Offline adapter: never makes any network request and fails closed immediately.
export const mode = 'Offline'

export async function provider() {
  throw new Error('offline')
}
