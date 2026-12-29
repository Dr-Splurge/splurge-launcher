import { useState } from 'react'
import { Button, Choice, Field, Row } from '../../ui'
import { useMods, type MineSort } from '../../core/useMods'
import type { InstalledMod } from '../../types'
import { Dot } from '../shared/Dot'
import { ModSearch } from './ModSearch'

const MINE: [MineSort, string][] = [['order', 'Load order'], ['name', 'Name'], ['installed', 'Newest installed'], ['updated', 'Recently updated'], ['enabled', 'Turned on first'], ['updates', 'Updates first']]

function InstalledModRow({ m, i, mods }: { m: InstalledMod; i: number; mods: ReturnType<typeof useMods> }) {
  const { installed, busy, updates, armed } = mods
  const [expanded, setExpanded] = useState(false)
  return (
    <Row className="p-mod" lead={<Dot on={m.enabled} />} title={m.name}
      note={<>
        {m.author} · v{m.version}{m.framework && ' · mod loader'}{m.auto && !m.framework && ' · needed by another mod'}{!m.enabled && ' · off'}
        {updates?.[m.id] && <span> · v{updates[m.id]} available</span>}
      </>}
      below={expanded && m.description ? <p>{m.description}</p> : undefined}>
      {m.description && <Button size="small" onClick={() => setExpanded(!expanded)} title={expanded ? 'Hide description' : 'Show description'}>{expanded ? 'Less' : 'Info'}</Button>}
      {m.page_url && <Button size="small" onClick={() => mods.openPage(m.page_url!)} title="Open mod page">Page ↗</Button>}
      {updates?.[m.id] && <Button size="small" disabled={busy} onClick={() => mods.updateAll([m.id])}>Update</Button>}
      {!m.framework && <>
        {mods.mine.ordering && <>
          <Button size="small" disabled={busy || i === 0 || installed[i - 1].framework} onClick={() => mods.move(m.id, -1)} title="Move up">▲</Button>
          <Button size="small" disabled={busy || i === installed.length - 1} onClick={() => mods.move(m.id, 1)} title="Move down">▼</Button>
        </>}
        <Button size="small" disabled={busy} onClick={() => mods.toggle(m.id)}>{m.enabled ? 'Turn off' : 'Turn on'}</Button>
      </>}
      <Button size="small" kind={armed === m.id ? 'danger' : 'plain'} disabled={busy} onClick={() => mods.remove(m.id)}>
        {armed === m.id ? (m.framework ? 'Again: removes ALL mods' : 'Press again') : 'Delete'}
      </Button>
    </Row>
  )
}

// gameId is the library copy; without one the mods can be browsed but not installed.
export function GameMods({ title, gameId }: { title: string; gameId: string | null }) {
  const [open, setOpen] = useState(false)
  const [newProfile, setNewProfile] = useState<string | null>(null)
  const mods = useMods(title, gameId)
  const { state: st, installed, msg, busy, armed, updates, pending, prefixDir, profile } = mods
  const { sort, setSort, category, setCategory, categories, ordering } = mods.mine

  const toggleOpen = () => {
    if (!open) mods.find.start()
    setOpen(!open)
  }
  const create = () => { if (newProfile?.trim()) { profile.create(newProfile); setNewProfile(null) } }

  return (
    <div className="p-game-mods flex flex-col gap-3">
      <Button kind="quiet" className="self-start" icon={open ? 'chevronDown' : 'chevronRight'} aria-expanded={open} onClick={toggleOpen}>
        Mods{installed.length > 0 && ` (${installed.length} installed)`}
      </Button>

      {gameId && st && (installed.length > 0 || st.profiles.length > 1) && <>
        <div className="p-mod-profile flex flex-wrap items-center gap-2">
          <Choice label="Profile" value={st.profile} disabled={busy} set={profile.switch} options={st.profiles.map(p => [p, p])} />
          {newProfile === null
            ? <Button onClick={() => setNewProfile('')} disabled={busy}>New profile</Button>
            : <>
              <Field autoFocus value={newProfile} onChange={e => setNewProfile(e.target.value)} placeholder="Profile name" aria-label="Profile name"
                onKeyDown={e => e.key === 'Enter' && create()} />
              <Button disabled={!newProfile.trim() || busy} onClick={create}>Save copy</Button>
              <Button onClick={() => setNewProfile(null)}>Cancel</Button>
            </>}
          {st.profiles.length > 1 && (
            <Button kind={armed === 'profile' ? 'danger' : 'plain'} disabled={busy} onClick={profile.delete}>
              {armed === 'profile' ? 'Press again to delete' : 'Delete profile'}
            </Button>
          )}
          <span className="flex-1" />
          {pending.length > 0
            ? <Button kind="main" onClick={() => mods.updateAll(pending)} disabled={busy}>Update all ({pending.length})</Button>
            : <Button onClick={mods.check} disabled={busy}>{updates ? 'All up to date' : 'Check for updates'}</Button>}
          {prefixDir && <Button onClick={() => mods.openFolder(prefixDir)} title="The game's Windows-side folders (AppData, Documents) under Proton">Proton files</Button>}
        </div>

        {st.unused.length > 0 && (
          <Row className="p-mod-unused" title={`Nothing else needs ${st.unused.map(m => m.name).join(', ')} now.`}>
            <Button size="small" disabled={busy} onClick={mods.removeUnused}>Remove {st.unused.length > 1 ? 'them' : 'it'}</Button>
            <Button size="small" onClick={mods.keepUnused}>Keep</Button>
          </Row>
        )}

        {st.clashes.length > 0 && (
          <div className="p-mod-clashes">
            {st.clashes.map(c => <p key={c}>{c}</p>)}
            <p>When two mods change the same file, the one lower in the list wins. Use ▲ ▼ to choose.</p>
          </div>
        )}

        {installed.length > 1 && (
          <div className="p-mod-show flex flex-wrap items-center gap-2">
            <Choice label="Show" value={sort} set={setSort} options={MINE} />
            {categories.length > 0 && <Choice label="Category" value={category} set={setCategory} options={[['', 'All categories'], ...categories.map(c => [c, c] as [string, string])]} />}
            {!ordering && <span>Switch to Load order to move mods with ▲ ▼</span>}
          </div>
        )}

        <div className="p-mod-list">
          {mods.mine.shown.map(m => <InstalledModRow key={m.id} m={m} i={installed.indexOf(m)} mods={mods} />)}
        </div>
      </>}

      {msg && <p role="status">{msg}</p>}
      {open && <ModSearch mods={mods} title={title} gameId={gameId} />}
    </div>
  )
}
