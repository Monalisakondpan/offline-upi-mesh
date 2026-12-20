import { searchUrl } from './queries'

describe('searchUrl', () => {
  const base = { q: '', direction: 'ALL', status: 'ALL', page: 0, size: 15 } as const

  it('sends only the filters that are set', () => {
    expect(searchUrl(base)).toBe('/api/transactions/search?page=0&size=15')
  })

  it('maps "Processing" to both in-flight states and trims the text', () => {
    const url = new URL(searchUrl({ ...base, q: '  bob ', direction: 'SENT', status: 'PENDING', page: 2 }), 'http://x')
    expect(Object.fromEntries(url.searchParams)).toEqual({ page: '2', size: '15', q: 'bob', direction: 'SENT', status: 'RECEIVED,DECRYPTED' })
  })
})
