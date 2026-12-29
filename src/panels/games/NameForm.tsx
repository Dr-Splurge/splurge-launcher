import { useState } from 'react'
import { Button, Field } from '../../ui'

// Inline name box (Electron has no prompt()). Enter confirms, Escape or B cancels; the controller stays inside it.
export function NameForm({ initial = '', action, onDone }: { initial?: string; action: string; onDone: (name?: string) => void }) {
  const [value, setValue] = useState(initial)
  const confirm = () => { if (value.trim()) onDone(value.trim()) }
  return (
    <div data-gamepad-trap className="p-name-form flex flex-wrap gap-2"
      onKeyDown={e => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return
        e.stopPropagation()
        if (e.key === 'Escape') onDone()
        // Enter on the Cancel button must still cancel.
        else if (e.target instanceof HTMLInputElement) { e.preventDefault(); confirm() }
      }}>
      <Field autoFocus value={value} onChange={e => setValue(e.target.value)} placeholder="Collection name" aria-label="Collection name" />
      <Button kind="main" onClick={confirm}>{action}</Button>
      <Button onClick={() => onDone()}>Cancel</Button>
    </div>
  )
}
