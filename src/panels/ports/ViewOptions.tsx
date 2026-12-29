import { ask, Sheet } from '../../recomps/actions'
import { setUi, useStore, type LibraryUi } from '../../recomps/store'
import { Toggle } from './menus'
import { Button } from '../../ui'

function Choice<K extends 'layout' | 'picture' | 'playlistsAt' | 'onePerGame'>({ label, field, options }: { label: string; field: K; options: [LibraryUi[K], string][] }) {
  const value = useStore(s => s.ui![field])
  return (
    <div className="p-view-options flex items-center gap-2">
      <span className="w-28 shrink-0 ui-row-note">{label}</span>
      {options.map(([v, text]) => <Toggle key={text} on={value === v} onClick={() => setUi({ [field]: v })}>{text}</Toggle>)}
    </div>
  )
}

function Slider({ label, field, min, max, step }: { label: string; field: 'size' | 'gap'; min: number; max: number; step: number }) {
  const value = useStore(s => s.ui![field])
  const set = (v: number) => setUi({ [field]: Math.min(max, Math.max(min, v)) })
  return (
    <div className="p-view-options flex items-center gap-2">
      <span className="w-28 shrink-0 ui-row-note">{label}</span>
      <Button className="!px-3 !py-1" aria-label={`Smaller ${label.toLowerCase()}`} onClick={() => set(value - step)}>−</Button>
      <span className="ui-slider flex-1"><input type="range" min={min} max={max} step={step} value={value} aria-label={label} className="w-full" onChange={e => set(+e.target.value)}
        onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); set(value + (e.key === 'ArrowRight' ? step : -step)) } }} /></span>
      <Button className="!px-3 !py-1" aria-label={`Bigger ${label.toLowerCase()}`} onClick={() => set(value + step)}>+</Button>
    </div>
  )
}

export const viewOptions = () => ask(done => (
  <div className="p-view-options contents"><Sheet title="View" actions={<Button kind="main" onClick={() => done()}>Done</Button>}>
    <div className="space-y-3">
      <Choice label="Layout" field="layout" options={[['grid', 'Grid'], ['list', 'List'], ['row', 'Single row']]} />
      <Choice label="Pictures" field="picture" options={[['box', 'Box art'], ['wide', 'Wide cover'], ['icon', 'Icon']]} />
      <Slider label="Card size" field="size" min={70} max={160} step={10} />
      <Slider label="Spacing" field="gap" min={0} max={2.5} step={0.25} />
      <Choice label="Playlists" field="playlistsAt" options={[['side', 'At the side'], ['top', 'On top']]} />
      <Choice label="Ports" field="onePerGame" options={[[false, 'A card each'], [true, 'One card per game']]} />
    </div>
  </Sheet></div>
))
