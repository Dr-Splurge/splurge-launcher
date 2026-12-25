// First run of Recomps and Ports: three short questions, all skippable.
import { useEffect, useState } from 'react'
import { errorText, recomps } from '../api'
import { ask, Sheet } from '../actions'
import { addRomFolder } from './GameFiles'
import { Toggle } from './menus'
import { Button } from './ui'
import type { RecompsSettings } from '../types'

export const timings = {
  wait: ['Wait for the 48 hour check', 'New versions arrive about two days after release, once the catalog has checked them.'],
  early: ['Get updates right away', 'New versions arrive as soon as possible, sometimes before the catalog has finished checking them.'],
} as const

function Steps({ done }: { done: () => void }) {
  const [step, setStep] = useState(0)
  const [settings, setSettings] = useState<RecompsSettings>()
  const [error, setError] = useState('')
  const load = () => recomps.settings().then(setSettings, e => setError(errorText(e)))
  useEffect(() => { load() }, [])
  const work = (job: Promise<unknown>) => job.then(load, e => setError(errorText(e)))
  const titles = ['Where should apps go?', 'Where are your own game files?', 'When do you want updates?']
  const next = () => (step < 2 ? setStep(step + 1) : done())
  return (
    <Sheet title={`${titles[step]} (${step + 1} of 3)`} actions={<>
      <Button onClick={done}>Skip all</Button>
      {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
      <Button key={step} data-autofocus kind="primary" onClick={next}>{step < 2 ? 'Next' : 'Done'}</Button>
    </>}>
      {step === 0 && <>
        <p>Apps you get are installed here.</p>
        <p className="break-all rounded-lg bg-black/30 px-3 py-2 text-white">{settings?.appsDir}</p>
        <Button onClick={() => work(recomps.pickFolder().then(async dir => { if (dir) await recomps.setSettings({ appsDir: dir }) }))}>Choose another folder…</Button>
      </>}
      {step === 1 && <>
        <p>Some apps need a file from your own copy of a game. Folders you add here are searched for it. You can leave this empty.</p>
        {settings?.romFolders.map(f => <p key={f.path} className="break-all rounded-lg bg-black/30 px-3 py-2 text-white">{f.path}</p>)}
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
      {error && <p role="alert" className="text-red-300">{error}</p>}
    </Sheet>
  )
}

// Closing it in any way counts as answered.
export async function welcome() {
  await ask(done => <Steps done={() => done()} />)
  await recomps.setSettings({ setupDone: true }).catch(e => console.error(e))
}
