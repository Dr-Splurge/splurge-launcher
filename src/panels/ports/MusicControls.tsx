import { next, pause, play, useMusic } from '../../recomps/music'
import { useStore } from '../../recomps/store'
import { NextIcon, PauseIcon, PlayIcon } from '../../recomps/components/Icons'

const noDrag = { WebkitAppRegion: 'no-drag' } as React.CSSProperties

const button = 'flex h-8 w-8 items-center justify-center rounded-md ui-row-note'

export function MusicControls() {
  const music = useMusic()
  const on = useStore(s => s.window.music)
  if (!on || !music.count) return null
  return (
    <div className="p-music-controls flex shrink-0 items-center" style={noDrag} title={music.name}>
      <button className={button} aria-label={music.playing ? 'Pause music' : 'Play music'} onClick={() => (music.playing ? pause() : play())}>{music.playing ? <PauseIcon /> : <PlayIcon />}</button>
      <button className={button} aria-label="Next track" onClick={next}><NextIcon /></button>
    </div>
  )
}
