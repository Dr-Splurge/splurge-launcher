import { next, pause, play, useMusic } from '../music'
import { useStore } from '../store'
import { noDrag } from '../../components/TopBar'
import { NextIcon, PauseIcon, PlayIcon } from './Icons'

const button = 'flex h-8 w-8 items-center justify-center rounded-md text-gray-300 hover:bg-white/10 hover:text-white'

export function MusicControls() {
  const music = useMusic()
  const on = useStore(s => s.window.music)
  if (!on || !music.count) return null
  return (
    <div className="flex shrink-0 items-center" style={noDrag} title={music.name}>
      <button className={button} aria-label={music.playing ? 'Pause music' : 'Play music'} onClick={() => (music.playing ? pause() : play())}>{music.playing ? <PauseIcon /> : <PlayIcon />}</button>
      <button className={button} aria-label="Next track" onClick={next}><NextIcon /></button>
    </div>
  )
}
