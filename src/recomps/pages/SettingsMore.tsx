// The Settings sections for saves, the look, sound, the controller and resetting.
import { useEffect, useState } from 'react'
import { errorText, recomps } from '../api'
import { confirm, run, showError, showToast } from '../actions'
import { bytes, thisOs } from '../format'
import { loadMusic, next, pause, play, setVolume, useMusic } from '../music'
import { reloadUi, setWindow, useStore } from '../store'
import { useRunners } from '../pc'
import { barButtons, barIds } from '../components/bar'
import { field } from '../components/menus'
import { Button } from '../components/ui'
import { Item, Row, Section, Slider, Switch } from './settingsParts'
import { buttonNames, padActions, padSource } from '../pure'
import { captureButton } from '../components/PadCapture'
import type { RecompsSettings } from '../types'

interface Props { settings: RecompsSettings; save: (patch: Partial<RecompsSettings>) => Promise<unknown>; reload: () => unknown }

export function SettingsMore({ settings: s, save, reload }: Props) {
  const prefs = useStore(st => st.window)
  const music = useMusic()
  const runners = useRunners()
  const [kept, setKept] = useState<{ bytes: number; files: number }>()
  const [hasBackground, setHasBackground] = useState(false)
  const loadKept = () => recomps.keptDownloads().then(setKept, () => {})
  useEffect(() => { loadKept() }, [s.keepDownloads, s.keepDownloadsGb])
  useEffect(() => { recomps.background().then(b => setHasBackground(!!b), () => {}) }, [])

  const folder = async (use: (dir: string) => Partial<RecompsSettings>) => { const dir = await recomps.pickFolder(); if (dir) await save(use(dir)) }
  const background = async (clear?: boolean) => {
    try {
      const file = clear ? null : await recomps.pickImage()
      if (!clear && !file) return
      await recomps.setBackground(file ? { file } : null)
      setHasBackground(!!file)
    } catch (e) { await showError(errorText(e)) }
  }
  const musicFolder = async (dir: string | null) => {
    await save({ musicDir: dir })
    if (await loadMusic() && prefs.music) play()
    else if (dir) await showError('No music files were found in that folder.')
  }
  const ids = barIds(prefs.bar)
  const moveButton = (id: string, by: number) => {
    const list = [...ids], at = list.indexOf(id)
    list.splice(at, 1)
    list.splice(at + by, 0, id)
    setWindow({ bar: list })
  }
  const reset = async () => {
    if (!await confirm('Reset settings?', <p>All choices go back to how they were at first. Your library, saves, backups and installed apps stay.</p>, 'Reset', true)) return
    if (await run(recomps.resetSettings())) { await reloadUi(); await reload(); showToast({ text: 'Settings are reset' }) }
  }

  return (
    <>
      <Section title="Saves">
        <Row title="Save backups" note="After playing and before updating or uninstalling."><Switch label="Save backups" on={s.backups} set={v => save({ backups: v })} /></Row>
        <Row title="Backups to keep" note="For each app. The oldest go first.">
          <select value={s.keepBackups} onChange={e => save({ keepBackups: +e.target.value })} aria-label="Backups to keep" className={field}>
            {[...new Set([3, 5, 10, 20, 50, s.keepBackups])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </Row>
        <Row title="Sync folder" note="Pick a folder that Dropbox, OneDrive or Syncthing copies between your computers, and your saves follow you."
          below={s.syncDir && <Item label={s.syncDir}><Button className="!py-1 !text-xs" onClick={() => save({ syncDir: null })}>Stop syncing</Button></Item>}>
          <Button onClick={() => folder(dir => ({ syncDir: dir }))}>{s.syncDir ? 'Change…' : 'Choose…'}</Button>
        </Row>
      </Section>

      <Section title="Kept downloads">
        <Row title="Keep downloads" note="Keep checked downloads, so reinstalling works without the internet."><Switch label="Keep downloads" on={s.keepDownloads} set={v => save({ keepDownloads: v })} /></Row>
        <Row title="Size limit">
          <select value={s.keepDownloadsGb} onChange={e => save({ keepDownloadsGb: +e.target.value })} aria-label="Size limit for kept downloads" className={field}>
            {[...new Set([5, 10, 25, 50, 100, 250, s.keepDownloadsGb])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n} GB</option>)}
          </select>
        </Row>
        <Row title="Space used" note={kept ? `${bytes(kept.bytes)} in ${kept.files} file${kept.files === 1 ? '' : 's'}` : ''}>
          <Button disabled={!kept?.files} onClick={async () => { if (await run(recomps.clearKeptDownloads())) loadKept() }}>Clear</Button>
        </Row>
      </Section>

      <Section title="Look (Recomps and Ports only)">
        <Row title="Interface size"><Slider label="Interface size" value={prefs.scale} min={50} max={150} step={10} set={scale => setWindow({ scale })} /></Row>
        <Row title="Library background" note="A picture of yours behind the library.">
          <Button onClick={() => background()}>Choose picture…</Button>
          {hasBackground && <Button onClick={() => background(true)}>Remove</Button>}
        </Row>
        <Row title="Top bar labels" note="Write what each top bar button does. What doesn't fit moves into More."><Switch label="Top bar labels" on={!!prefs.barLabels} set={v => setWindow({ barLabels: v })} /></Row>
        <Row title="Top bar buttons" note="Which show, and in what order. Settings always stays."
          below={[...ids, ...Object.keys(barButtons).filter(id => !ids.includes(id))].map(id => {
            const at = ids.indexOf(id), label = barButtons[id].label
            return (
              <Item key={id} label={label}>
                <Button className="!px-3 !py-1" aria-label={`Move ${label} left`} disabled={at < 1} onClick={() => moveButton(id, -1)}>←</Button>
                <Button className="!px-3 !py-1" aria-label={`Move ${label} right`} disabled={at < 0 || at === ids.length - 1} onClick={() => moveButton(id, 1)}>→</Button>
                {id === 'settings' ? <span className="w-12 text-center text-xs text-muted">Always</span>
                  : <span className="w-12 text-center"><Switch label={label} on={at >= 0} set={on => setWindow({ bar: on ? [...ids, id] : ids.filter(x => x !== id) })} /></span>}
              </Item>
            )
          })} />
      </Section>

      <Section title="Sound">
        <Row title="Music" note="Play your own music while you are in Recomps and Ports. It pauses while an app runs."><Switch label="Music" on={prefs.music} set={v => setWindow({ music: v })} /></Row>
        <Row title="Music folder" note={s.musicDir ?? 'None chosen.'}>
          <Button onClick={async () => { const dir = await recomps.pickFolder(); if (dir) await musicFolder(dir) }}>Choose…</Button>
          {s.musicDir && <Button onClick={() => musicFolder(null)}>Remove</Button>}
        </Row>
        {prefs.music && music.lists.length > 0 && <Row title="Playlist" note="Each folder inside your music folder.">
          <select value={prefs.musicList ?? ''} aria-label="Playlist" className={field} onChange={async e => { setWindow({ musicList: e.target.value || undefined }); if (await loadMusic()) play() }}>
            <option value="">All music</option>
            {music.lists.map(l => <option key={l} value={l}>{l}</option>)}
          </select>
        </Row>}
        {prefs.music && music.count > 0 && <Row title="Now playing" note={music.name}>
          <Button onClick={() => (music.playing ? pause() : play())}>{music.playing ? 'Pause' : 'Play'}</Button>
          <Button onClick={next}>Next</Button>
        </Row>}
        {prefs.music && <Row title="Music volume"><Slider label="Music volume" value={prefs.volume} min={0} max={100} step={10} set={volume => { setVolume(volume); setWindow({ volume }) }} /></Row>}
        <Row title="Interface sounds" note="Soft ticks as you move and press."><Switch label="Interface sounds" on={prefs.sounds} set={v => setWindow({ sounds: v })} /></Row>
      </Section>

      <Section title="Controller">
        <Row title="Swap A and B" note="For controllers with A on the right, as on Nintendo pads."><Switch label="Swap A and B" on={prefs.swapAB} set={v => setWindow({ swapAB: v })} /></Row>
        <Row title="Buttons" note="Move an action to another button, for Recomps and Ports only. The two buttons change places."
          below={padActions.map(([i, label]) => (
            <Item key={i} label={label}>
              <span className="text-sm text-muted">{buttonNames[padSource(i, prefs.binds ?? {}, prefs.swapAB)]}</span>
              <Button className="!py-1 !text-xs" aria-label={`Change the button for ${label}`} onClick={() => captureButton(i, label)}>Change…</Button>
            </Item>
          ))}>
          <Button disabled={!Object.keys(prefs.binds ?? {}).length} onClick={() => setWindow({ binds: {} })}>Reset buttons</Button>
        </Row>
        <Row title="Scroll speed" note="How fast the right stick scrolls."><Slider label="Scroll speed" value={prefs.scroll} min={50} max={200} step={25} set={scroll => setWindow({ scroll })} /></Row>
        <Row title="Hold Start + Select to stop" note="Held for 2 seconds, asks to stop the running app. Only works while this window is in front, not from inside the app: switch back here first.">
          <Switch label="Hold Start and Select to stop" on={prefs.holdStop} set={v => setWindow({ holdStop: v })} />
        </Row>
      </Section>

      {thisOs() === 'linux' && <Section title="Windows apps">
        <Row title="Proton or Wine" note="Used for Windows builds, unless an app has its own choice under Manage.">
          <select value={s.runner ?? ''} onChange={e => save({ runner: e.target.value || null })} aria-label="Proton or Wine" className={field}>
            <option value="">The best one found</option>
            {runners.map(r => <option key={r.path} value={r.path}>{r.name}</option>)}
          </select>
        </Row>
      </Section>}

      <Section title="Start over">
        <Row title="Reset settings" note="Choices only. Your library, saves and apps stay."><Button onClick={reset}>Reset…</Button></Row>
      </Section>
    </>
  )
}
