import { Badge, Button, Section } from '../../ui'
import type { useGamePage } from '../../core/useGamePage'

// Shows while page.picking: the app could not tell which file starts the game, or Change Exe was pressed.
export function ExePicker({ page }: { page: ReturnType<typeof useGamePage> }) {
  const { picking, choices, installing, pickExe, browseExe, unpack } = page
  if (!picking) return null
  return (
    <Section className="p-exe-picker" title="Which file starts the game?">
      {choices?.reinstall && <>
        <p>This game is still packed up. Unpack it and the app will find the right file itself.</p>
        <Button kind="main" busy={installing} onClick={unpack}>{installing ? 'Unpacking…' : 'Unpack and install'}</Button>
      </>}
      {choices && choices.files.length > 0 && <>
        <p>Pick one with A. The best guess is first.</p>
        <div className="flex flex-col">
          {choices.files.map((f, i) => (
            <button key={f.path} type="button" onClick={() => pickExe(f.path)} className="ui-row p-exe w-full text-left">
              <span className="min-w-0 flex-1 break-all">{f.name}</span>
              <span>{(f.size / 1048576).toFixed(1)} MB</span>
              {i === 0 && !f.unlikely && <Badge tone="good">Best guess</Badge>}
              {f.unlikely && <span>(setup or helper program)</span>}
            </button>
          ))}
        </div>
      </>}
      {choices && !choices.files.length && !choices.reinstall && <p>No programs found in the game's folder.</p>}
      <Button icon="folder" onClick={browseExe}>Browse files…</Button>
    </Section>
  )
}
