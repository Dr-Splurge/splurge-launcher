// Every Ports setting. `section` shows one section by its title; `search` hides the settings that don't match.
import { errorText, recomps } from '../../recomps/api'
import { locate, run, showError } from '../../recomps/actions'
import { portName } from '../../recomps/format'
import { setDiscover } from '../../recomps/store'
import { Button, Failed, Field, Spinner } from '../../ui'
import { useTokens, usePortSettings } from '../../core/ports/settings'
import type { RecompsSettings } from '../../recomps/types'
import { addRomFolder } from './GameFiles'
import { welcome, timings } from './Welcome'
import { Toggle } from './menus'
import { LookRows } from '../shared'
import { Item, Only, Row, Search, Section, Switch } from './settingsParts'
import { SettingsMore } from './SettingsMore'

// The typed token is held by the page, so it survives a change of section or a search.
function Tokens({ hosts, host, setHost, token, setToken, load, save, add }: ReturnType<typeof useTokens>) {
  return (
    <Row title="Access tokens" note="For private projects or higher limits on GitHub, GitLab and similar. Stored encrypted, only sent to that host, and never shown again."
      below={<>
        {hosts.map(h => <Item key={h} label={`${h} · saved`}><Button size="small" onClick={() => save(h, null)}>Remove</Button></Item>)}
        <div className="mt-2 flex flex-wrap gap-2">
          <Field value={host} onChange={e => setHost(e.target.value)} aria-label="Host" placeholder="Host" className="w-44" />
          <Field type="password" value={token} onChange={e => setToken(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add() }} aria-label="Token" placeholder="Token" autoComplete="off" className="min-w-0 flex-1" />
          <Button onClick={add}>Save</Button>
        </div>
      </>} />
  )
}

const cardParts = [['kind', 'Type and console'], ['game', 'Game name'], ['verdict', 'Player verdict'], ['updated', 'Updated'], ['systems', 'Systems'], ['labels', 'Easy setup and AI']]

export function PortSettingsRows({ section = '', search }: { section?: string; search: string }) {
  const { settings, error, checking, setChecking, library, discover, consoles, load, save, pickDir, missing } = usePortSettings()
  const tokens = useTokens()
  if (error) return <Failed message={error} retry={load} />
  if (!settings || !discover) return <Spinner />
  const s = settings
  const q = search.trim().toLowerCase()
  const select = (label: string, value: string, options: [string, string][], onChange: (v: string) => void) => (
    <span className="ui-choice"><select value={value} onChange={e => onChange(e.target.value)} aria-label={label}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select></span>
  )

  return (
    <Only.Provider value={section}>
      <Search.Provider value={q}>
        <div className="p-port-settings-rows space-y-2">
          {q && 'look daylight hat trick theme dark light'.includes(q) && <LookRows />}
          <Section title="Updates and downloads">
            <Row title="Updates" note="Ask me shows what's ready. Automatically installs it by itself. Each app can differ, under Manage.">
              {select('Updates', s.updateMode, [['ask', 'Ask me'], ['auto', 'Automatically']], v => save({ updateMode: v as RecompsSettings['updateMode'] }))}
            </Row>
            <Row title="Update timing" note={timings[s.timing][1]}>
              {select('Update timing', s.timing, [['wait', timings.wait[0]], ['early', timings.early[0]]], v => save({ timing: v as RecompsSettings['timing'] }))}
            </Row>
            <Row title="Pre-releases" note="Also offer test versions, which may be less stable."><Switch label="Pre-releases" on={s.prereleases} set={v => save({ prereleases: v })} /></Row>
            <Row title="Downloads at once">
              {select('Downloads at once', String(s.maxDownloads), [1, 2, 3, 4, 5, 10].map(n => [String(n), String(n)]), v => save({ maxDownloads: Number(v) }))}
            </Row>
            <Row title="Check for updates">
              <Button disabled={checking} onClick={async () => { setChecking(true); await run(recomps.checkUpdates()); setChecking(false) }}>{checking ? 'Checking...' : 'Check now'}</Button>
            </Row>
          </Section>

          <Section title="Game files">
            <Row title="Easy setup" note="Ask for your own game files when an app needs them, and put them in place."><Switch label="Easy setup" on={s.easySetup} set={v => save({ easySetup: v })} /></Row>
            <Row title="Game file folders (ROM folders)" note="Searched when an app needs a file from your own copy. Pick a console to search a folder only for it."
              below={s.romFolders.map(f => (
                <Item key={f.path} label={f.path}>
                  {select(`Console for ${f.path}`, f.console ?? '', [['', 'Any console'], ...consoles.map(c => [c.id, c.name] as [string, string])], v => save({ romFolders: s.romFolders.map(x => (x.path === f.path ? { path: x.path, console: v || undefined } : x)) }))}
                  <Button size="small" onClick={() => save({ romFolders: s.romFolders.filter(x => x.path !== f.path) })}>Remove</Button>
                </Item>
              ))}>
              <Button onClick={async () => { try { if (await addRomFolder()) load() } catch (e) { await showError(errorText(e)) } }}>Add folder…</Button>
            </Row>
          </Section>

          <Section title="Folders">
            <Row title="Apps folder" note={s.appsDir}><Button onClick={() => pickDir(dir => ({ appsDir: dir }))}>Change…</Button></Row>
            <Row title="More apps folders" note="For example on another drive. You are asked where to install; move an app under Manage."
              below={s.extraAppsDirs.map(d => (
                <Item key={d} label={d}>
                  <Button size="small" onClick={() => save({ appsDir: d, extraAppsDirs: [...s.extraAppsDirs.filter(x => x !== d), s.appsDir] })}>Make default</Button>
                  <Button size="small" onClick={() => save({ extraAppsDirs: s.extraAppsDirs.filter(x => x !== d) })}>Remove from list</Button>
                </Item>
              ))}>
              <Button onClick={() => pickDir(dir => ({ extraAppsDirs: [...s.extraAppsDirs, dir] }))}>Add folder…</Button>
            </Row>
            {missing.length > 0 && <Row title="Missing apps" note="Their folder isn't there. Is a drive not connected?"
              below={missing.map(e => <Item key={e.key} label={`${portName(e)} · ${e.installed!.dir}`}><Button size="small" onClick={() => locate(e)}>Locate…</Button></Item>)} />}
            <Row title="A folder per console" note="Where new installs go inside the apps folder. Installed apps stay where they are.">
              {select('A folder per console', s.consoleFolders, [['off', 'Off'], ['short', 'Short names (N64)'], ['full', 'Full names (Nintendo 64)']], v => save({ consoleFolders: v as RecompsSettings['consoleFolders'] }))}
            </Row>
            <Row title="Portable markers" note="Make files such as portable.txt on install, so an app keeps its data in its own folder."><Switch label="Portable markers" on={s.portableMarkers} set={v => save({ portableMarkers: v })} /></Row>
          </Section>

          <Section title="Discover">
            <Row title="Clicking a card">
              {select('Clicking a card', discover.click, [['page', 'Opens its page'], ['get', 'Gets or plays it'], ['none', 'Does nothing']], v => setDiscover({ click: v as 'page' | 'get' | 'none' }))}
            </Row>
            <Row title="Card pictures">
              {select('Card pictures', discover.card?.wide ? 'wide' : 'box', [['box', 'Box art'], ['wide', 'Wide cover']], v => setDiscover({ card: { ...discover.card, wide: v === 'wide' } }))}
            </Row>
            <Row title="Card details" note="What is written on each card.">
              <div className="flex flex-wrap gap-1.5">{cardParts.map(([id, label]) => {
                const off = discover.card?.off ?? []
                return <Toggle key={id} on={!off.includes(id)} onClick={() => setDiscover({ card: { ...discover.card, off: off.includes(id) ? off.filter(x => x !== id) : [...off, id] } })}>{label}</Toggle>
              })}</div>
            </Row>
            <Row title="Wrap long names" note="Show them in full on more lines."><Switch label="Wrap long names" on={!!discover.card?.wrap} set={v => setDiscover({ card: { ...discover.card, wrap: v } })} /></Row>
            <Row title="Hide apps in my library" note="Leave them out of Discover."><Switch label="Hide apps in my library" on={discover.hideOwned} set={v => setDiscover({ hideOwned: v })} /></Row>
            <Row title="Hidden from Discover" note={discover.hiddenApps.length + discover.hiddenDevs.length ? 'Apps and developers you have hidden.' : 'Nothing is hidden.'}
              below={<>
                {discover.hiddenApps.map(a => <Item key={a.slug} label={a.name}><Button size="small" onClick={() => setDiscover({ hiddenApps: discover.hiddenApps.filter(x => x.slug !== a.slug) })}>Bring back</Button></Item>)}
                {discover.hiddenDevs.map(d => <Item key={d.key} label={`Developer: ${d.name}`}><Button size="small" onClick={() => setDiscover({ hiddenDevs: discover.hiddenDevs.filter(x => x.key !== d.key) })}>Bring back</Button></Item>)}
              </>} />
          </Section>

          <Section title="Other sources">
            <Tokens {...tokens} />
          </Section>

          <SettingsMore settings={s} save={save} reload={load} />

          <Section title="Setup">
            <Row title="Welcome questions" note="Apps folder, game file folders, update timing and library look, one after another."><Button onClick={async () => { await welcome(); load() }}>Run again</Button></Row>
          </Section>
          {q && <p className="p-nothing ui-row-note">No settings match</p>}
        </div>
      </Search.Provider>
    </Only.Provider>
  )
}
