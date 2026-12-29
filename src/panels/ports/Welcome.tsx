// First run of Recomps and Ports: four short questions, all skippable.
import { useEffect, useState } from 'react'
import { errorText, recomps } from '../../recomps/api'
import { ask, Sheet } from '../../recomps/actions'
import { addRomFolder } from './GameFiles'
import { Toggle } from './menus'
import { setUi, useStore } from '../../recomps/store'
import { Button, Badge } from '../../ui'
import type { RecompsSettings } from '../../recomps/types'

export const timings = {
  wait: ['Wait for the 48 hour check', 'New versions arrive about two days after release, once the catalog has checked them.'],
  early: ['Get updates right away', 'New versions arrive as soon as possible, sometimes before the catalog has finished checking them.'],
} as const

function Steps({ done }: { done: () => void }) {
  const [step, setStep] = useState(0)
  const [settings, setSettings] = useState<RecompsSettings>()
  const [error, setError] = useState('')
  const look = useStore(s => s.ui)
  const load = () => recomps.settings().then(setSettings, e => setError(errorText(e)))
  useEffect(() => { load() }, [])
  const work = (job: Promise<unknown>) => job.then(load, e => setError(errorText(e)))
  const titles = ['Where should apps go?', 'Where are your own game files?', 'When do you want updates?', 'How should your library look?']
  const next = () => (step < 3 ? setStep(step + 1) : done())
  return (
    <div className="p-welcome contents"><Sheet title={`${titles[step]} (${step + 1} of 4)`} actions={<>
      <Button onClick={done}>Skip all</Button>
      {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
      <Button key={step} data-autofocus kind="main" onClick={next}>{step < 3 ? 'Next' : 'Done'}</Button>
    </>}>
      {step === 0 && <>
        <p>Apps you get are installed here.</p>
        <p className="ui-row !block break-all px-3 py-2">{settings?.appsDir}</p>
        <Button onClick={() => work(recomps.pickFolder().then(async dir => { if (dir) await recomps.setSettings({ appsDir: dir }) }))}>Choose another folder…</Button>
      </>}
      {step === 1 && <>
        <p>Some apps need a file from your own copy of a game. Folders you add here are searched for it. You can leave this empty.</p>
        {settings?.romFolders.map(f => <p key={f.path} className="ui-row !block break-all px-3 py-2">{f.path}</p>)}
        <Button onClick={() => work(addRomFolder())}>Add a folder…</Button>
      </>}
      {step === 2 && <>
        {(['wait', 'early'] as const).map(t => (
          <div key={t} className="flex items-center gap-3">
            <Toggle on={settings?.timing === t} onClick={() => work(recomps.setSettings({ timing: t }))}>{timings[t][0]}</Toggle>
            <p className="flex-1 text-xs">{timings[t][1]}</p>
          </div>
        ))}
      </>}
      {step === 3 && <>
        <div className="flex flex-wrap items-center gap-2"><span className="w-20 ui-row-note">Layout</span>
          {([['grid', 'Grid'], ['list', 'List'], ['row', 'Single row']] as const).map(([v, l]) => <Toggle key={v} on={look?.layout === v} onClick={() => setUi({ layout: v })}>{l}</Toggle>)}</div>
        <div className="flex flex-wrap items-center gap-2"><span className="w-20 ui-row-note">Pictures</span>
          {([['box', 'Box art'], ['wide', 'Wide cover'], ['icon', 'Icon']] as const).map(([v, l]) => <Toggle key={v} on={look?.picture === v} onClick={() => setUi({ picture: v })}>{l}</Toggle>)}</div>
        <p className="text-xs">You can change this any time with View in the library.</p>
      </>}
      {error && <p role="alert"><Badge tone="bad" className="!inline !whitespace-normal">{error}</Badge></p>}
    </Sheet></div>
  )
}

// Closing it in any way counts as answered.
export async function welcome() {
  await ask(done => <Steps done={() => done()} />)
  await recomps.setSettings({ setupDone: true }).catch(e => console.error(e))
}
