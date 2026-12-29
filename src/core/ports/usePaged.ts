import { useCallback, useEffect, useState } from 'react'
import { errorText } from '../../recomps/api'
import type { Fetched, Page } from '../../recomps/types'

// A list loaded one page at a time with "Show more". `fetch` must be stable.
export function usePaged<T>(fetch: (cursor?: string) => Promise<Fetched<Page<T>>>) {
  const [items, setItems] = useState<T[]>([])
  const [next, setNext] = useState<string>()
  const [stale, setStale] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const load = useCallback((cursor?: string) => {
    setBusy(true); setError('')
    fetch(cursor).then(({ data, stale }) => {
      setItems(old => (cursor ? [...old, ...data.items] : data.items))
      setNext(data.isDone ? undefined : data.nextCursor ?? undefined)
      setStale(stale); setBusy(false)
    }, e => { setError(errorText(e)); setBusy(false) })
  }, [fetch])
  useEffect(() => load(), [load])
  return { items, next, stale, busy, error, more: () => load(next), retry: () => load(next) }
}
