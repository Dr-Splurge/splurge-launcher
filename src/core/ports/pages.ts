// The pages about one game and one developer.
import { useCallback, useEffect, useState } from 'react'
import { errorText, recomps } from '../../recomps/api'
import { date } from '../../recomps/format'
import { releaseTime } from '../../recomps/match'
import { useStore } from '../../recomps/store'
import { setBackdrop } from '../../components/Backdrop'
import { usePaged } from '../../recomps/pages/app/usePaged'

export function useGameGroup(slug: string) {
  const library = useStore(s => s.library)
  const [found, setFound] = useState<Awaited<ReturnType<typeof recomps.game>>>()
  const [error, setError] = useState('')
  const load = useCallback(() => { setError(''); setFound(undefined); recomps.game(slug).then(setFound, e => setError(errorText(e))) }, [slug])
  useEffect(load, [load])
  const game = found?.data.game
  const hero = game?.libraryArt?.hero
  useEffect(() => { setBackdrop(hero ?? game?.artwork) }, [hero, game?.artwork])

  const info = game && (() => {
    const released = releaseTime(game)
    const facts = [
      ['Released', released ? (game.releaseDate ? date(released) : String(game.year)) : ''],
      ['Rating', game.igdbRating ? `${Math.round(game.igdbRating)} / 100${game.igdbRatingCount ? ` · ${game.igdbRatingCount} ratings` : ''}` : ''],
      ['Developer', game.developers?.join(', ')],
      ['Publisher', game.publishers?.join(', ')],
      ['Modes', game.gameModes?.join(', ')],
    ]
    return { facts }
  })()
  return { library, found, error, load, game, hero, info }
}

interface Developer { name: string; bio?: string; avatar?: string; verified?: boolean; trusted?: object; links?: { label: string; url: string }[]; codeHost?: { url?: string; login?: string } }

export function useDeveloper(key: string) {
  const library = useStore(s => s.library)
  const hidden = useStore(s => s.discover?.hiddenDevs)
  const [dev, setDev] = useState<Developer>()
  const [error, setError] = useState('')
  const load = useCallback(() => { setError(''); recomps.developer(key).then(r => setDev(r.data as unknown as Developer), e => setError(errorText(e))) }, [key])
  useEffect(load, [load])
  const apps = usePaged(useCallback((cursor?: string) => recomps.apps({ developer: key, sort: 'rating', limit: 24, cursor }), [key]))
  const name = dev?.name ?? apps.items[0]?.developer?.name ?? key
  const isHidden = hidden?.some(d => d.key === key)
  return { library, hidden, dev, error, apps, name, isHidden }
}
