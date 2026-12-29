import { Button, Choice, Field, Progress, Row, Switch, Toast } from '../../ui'
import { useSettings } from '../../core/useSettings'
import { LookRows } from '../shared/LookRows'

const gb = (bytes: number) => `${Math.round(bytes / 1024 ** 3)} GB`
type Settings = ReturnType<typeof useSettings>
type Section = 'downloads' | 'sites' | 'mods' | 'profile'

const Msg = ({ msg }: { msg: { ok: boolean; text: string } | null }) =>
  msg && <p role="status" data-tone={msg.ok ? 'good' : 'bad'} className="p-settings-msg">{msg.text}</p>

function Downloads({ values, set, drives, pickFolder }: Settings) {
  return <>
    <h2>Download Location</h2>
    <div className="flex gap-3">
      <Field className="flex-1" value={values.download_path || ''} readOnly aria-label="Download Location" />
      <Button onClick={pickFolder}>Browse</Button>
    </div>
    {drives.map(d => {
      const used = values.download_path?.startsWith(d.path)
      return (
        <Row key={d.path} className="p-drive" title={d.label} note={`${gb(d.free)} free of ${gb(d.total)}`}
          below={<Progress value={1 - d.free / d.total} label={`${d.label} used space`} />}>
          <Button size="small" aria-pressed={!!used} onClick={() => set('download_path', d.games)}>{used ? 'Games go here' : 'Put games here'}</Button>
        </Row>
      )
    })}
    <Choice label="Max Concurrent Downloads" value={values.max_concurrent_downloads || '2'} set={v => set('max_concurrent_downloads', v)}
      options={[['1', '1'], ['2', '2'], ['3', '3'], ['5', '5']]} />
  </>
}

function Sites({ sites: s }: Settings) {
  const enter = (e: { key: string }) => { if (e.key === 'Enter') s.add() }
  return <>
    <h2>Game Sites</h2>
    <p>Follows the starred game download sites on FMHY (checked daily). Sites you add yourself stay too. Toggle off any site to hide its games everywhere.</p>
    <div>
      {s.list.map(site => (
        <Row key={site.key} className="p-site" title={site.name} note={site.url}>
          <Switch on={!s.disabled.has(site.name)} set={() => s.toggle(site.name)} label="" aria-label={`Show games from ${site.name}`} />
          {site.custom ? <Button size="small" onClick={() => s.remove(site.key)}>Remove</Button> : <span>FMHY ⭐</span>}
        </Row>
      ))}
    </div>
    <div className="flex flex-wrap gap-3">
      <Field className="flex-1" value={s.url} onChange={e => s.setUrl(e.target.value)} onKeyDown={enter} placeholder="Site address, e.g. example.com" aria-label="Site address" />
      <Field value={s.name} onChange={e => s.setName(e.target.value)} onKeyDown={enter} placeholder="Name (optional)" aria-label="Site name" />
      <Button kind="main" busy={s.adding} disabled={!s.url.trim()} onClick={s.add}>{s.adding ? 'Checking…' : 'Add Site'}</Button>
    </div>
    <Msg msg={s.msg} />
  </>
}

function Mods({ values, set, nexus, modLinks }: Settings) {
  return <>
    <h2>Mods</h2>
    <p>Thunderstore works without an account. For Nexus Mods, paste your personal API key (nexusmods.com → your profile → Site preferences → API Keys). Nexus mods open on their website to download.</p>
    <Field type="password" defaultValue={values.nexus_api_key || ''} key={values.nexus_api_key ? 'k' : 'n'} onBlur={e => nexus(e.target.value)}
      placeholder="Nexus Mods API key (optional)" aria-label="Nexus Mods API key" />
    <Switch on={values.mods_auto_deps !== '0'} set={on => set('mods_auto_deps', on ? '1' : '0')} label="Also install the mods a mod needs (like BepInEx)" />
    <Switch on={values.mods_links === '1'} set={modLinks} label={'Open "Mod Manager Download" links from Thunderstore and Nexus in this app'} />
    <p>Leave off if you use r2modman or Vortex: only one app can open these links.</p>
  </>
}

function Profile({ profile }: Settings) {
  return <>
    <h2>Profile</h2>
    <p>Save your collections, favorites, game list and settings to a file. Importing one brings back collections, favorites and settings; games have to be downloaded again.</p>
    <div className="flex gap-3">
      <Button kind="main" onClick={profile.export}>Export Profile</Button>
      <Button onClick={profile.import}>Import Profile</Button>
    </div>
    <Msg msg={profile.msg} />
  </>
}

const SECTIONS = { downloads: Downloads, sites: Sites, mods: Mods, profile: Profile }

function Saved({ section }: { section: Section }) {
  const settings = useSettings()
  const Body = SECTIONS[section]
  return (
    <div className={`p-settings-rows p-settings-${section} flex flex-col gap-3`}>
      <Body {...settings} />
      {settings.saved && <Toast>Settings saved</Toast>}
    </div>
  )
}

export const SettingsRows = ({ section }: { section: Section | 'look' }) => section === 'look' ? <LookRows /> : <Saved section={section} />
