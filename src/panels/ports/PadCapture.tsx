// Waits for a button on the controller and gives it to an action.
import { useEffect, useState } from 'react'
import { ask, Sheet } from '../../recomps/actions'
import { buttonNames, padSource, rebind } from '../../recomps/pure'
import { getState, setWindow } from '../../recomps/store'
import { Button } from '../../ui'

function Capture({ action, label, done }: { action: number; label: string; done: () => void }) {
  const [held, setHeld] = useState<string>()
  useEffect(() => {
    const before: boolean[] = []
    let picked = -1, first = true, frame = 0
    const loop = () => {
      frame = requestAnimationFrame(loop)
      const pad = [...navigator.getGamepads()].find(p => p?.connected)
      if (!pad) return
      const down = buttonNames.map((_, i) => !!pad.buttons[i]?.pressed)
      if (picked < 0 && !first) {
        picked = down.findIndex((d, i) => d && !before[i])
        if (picked >= 0) setHeld(buttonNames[padSource(picked, getState().window.binds ?? {}, getState().window.swapAB)])
      } else if (picked >= 0 && !down[picked]) {
        // On release, so the press isn't read again as the new button.
        const { binds = {}, swapAB } = getState().window
        setWindow({ binds: rebind(binds, action, padSource(picked, binds, swapAB), swapAB) })
        cancelAnimationFrame(frame)
        return done()
      }
      down.forEach((d, i) => { before[i] = d })
      first = false
    }
    frame = requestAnimationFrame(loop)
    // The press is for us: not Select, Back or a page change.
    const keep = (e: Event) => e.preventDefault()
    window.addEventListener('gamepad-button', keep)
    const giveUp = setTimeout(done, 8000)
    return () => { cancelAnimationFrame(frame); clearTimeout(giveUp); window.removeEventListener('gamepad-button', keep) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="p-pad-capture contents"><Sheet title={`Press a button for ${label}`} actions={<Button data-autofocus onClick={done}>Cancel</Button>}>
      <p role="status">{held ? `${held}: now let go.` : 'Press it on your controller. This closes by itself after 8 seconds.'}</p>
    </Sheet></div>
  )
}
export const captureButton = (action: number, label: string) => ask(done => <Capture action={action} label={label} done={() => done()} />)
