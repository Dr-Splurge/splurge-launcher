// The app's one popup and its toast. What they ask comes from recomps/actions.
import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { closeAsk, showToast, useAsked } from '../recomps/actions'
import { Button, Dialog, Toast } from '../ui'

export function Dialogs() {
  const { dialog, toast } = useAsked()
  const { pathname } = useLocation()
  // Leaving a page closes its popup. A redirect is not leaving: it would close the welcome and count it as done.
  const how = useNavigationType(), at = useRef(pathname)
  useEffect(() => {
    if (at.current !== pathname && how !== 'REPLACE') closeAsk()
    at.current = pathname
  }, [pathname])
  useEffect(() => closeAsk, [])
  return (
    <>
      {toast && <Toast action={toast.undo && <Button size="small" onClick={() => { showToast(null); toast.undo!() }}>Undo</Button>}>{toast.text}</Toast>}
      {/* A new question is a new popup, so it takes the focus again. */}
      {dialog && <Dialog key={dialog.n} wide={dialog.wide} onClose={() => dialog.done()}>{dialog.render(dialog.done)}</Dialog>}
    </>
  )
}
