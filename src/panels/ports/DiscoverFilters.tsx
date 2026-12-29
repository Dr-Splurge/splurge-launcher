import { typeName, words } from '../../recomps/format'
import { setDiscover } from '../../recomps/store'
import { Chip, Choice } from '../../ui'
import { formats, genres, verdicts, type Filters, type useDiscover } from '../../core/ports/discover'
import { Toggle } from './menus'

export function DiscoverFilters({ d }: { d: ReturnType<typeof useDiscover> }) {
  const { saved, facets, brands, developers, f, set, toggle, onlyHidden, setOnlyHidden, setSelection } = d
  const select = (label: string, value: string, options: [string, string][], onChange: (v: string) => void) => <Choice label={label} value={value} options={options} set={onChange} />
  const any = (o: Record<string, string>): [string, string][] => [['', 'Any'], ...Object.entries(o)]
  const pill = (on: boolean, label: string, onClick: () => void, disabled = false) => <Chip key={label} on={on} disabled={disabled} onClick={onClick}>{label}</Chip>
  return (
    <div className="p-discover-filters ui-row !block max-h-[45vh] space-y-4 overflow-y-auto p-4">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
        {select('Platform', f.platforms, any({ windows: 'Windows', linux: 'Linux', macos: 'macOS', android: 'Android', ios: 'iOS' }), v => set({ platforms: v }))}
        {select('Type', f.projectTypes, any(typeName), v => set({ projectTypes: v }))}
        {select('Format', f.formats, any(formats), v => set({ formats: v }))}
        {select('Player verdict', f.verdicts, any(verdicts), v => set({ verdicts: v }))}
        {select('AI use', f.ai, [['', 'Any'], ['no-generated', 'Hide AI generated'], ['no-ai', 'Hide all AI use']], v => set({ ai: v as Filters['ai'] }))}
        {select('Developer', f.developer, [['', 'Any'], ...developers], v => set({ developer: v, developerName: developers.find(d => d[0] === v)?.[1] ?? '' }))}
        {select('My library', f.mine, [['', 'Any'], ['in', 'In my library only'], ['out', 'Not in my library']], v => set({ mine: v as Filters['mine'] }))}
      </div>
      <div>
        <p className="ui-row-note mb-1">Maker</p>
        <div className="flex flex-wrap gap-1.5">{brands.map(m => pill(f.makers.includes(m), m === 'OtherPlatforms' ? 'Other' : m, () => set({ makers: toggle(f.makers, m) })))}</div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {pill(f.easy, 'Easy setup only', () => set({ easy: !f.easy }))}
        <Toggle on={saved.hideOwned} onClick={() => setDiscover({ hideOwned: !saved.hideOwned })}>Hide apps in my library</Toggle>
        <Toggle on={onlyHidden} onClick={() => { setOnlyHidden(!onlyHidden); setSelection(null) }}>Only hidden</Toggle>
      </div>
      {brands.map(brand => (
        <div key={brand}>
          <p className="ui-row-note mb-1">{brand === 'OtherPlatforms' ? 'Other' : brand}</p>
          <div className="flex flex-wrap gap-1.5">
            {facets!.consoles.filter(c => c.brand === brand).map(c =>
              pill(f.consoles.includes(c.id), c.name, () => set({ consoles: toggle(f.consoles, c.id) }), !f.consoles.includes(c.id) && f.consoles.length >= 8))}
          </div>
        </div>
      ))}
      <div>
        <p className="ui-row-note mb-1">Genre</p>
        <div className="flex flex-wrap gap-1.5">{genres.map(g => pill(f.genres.includes(g), words(g), () => set({ genres: toggle(f.genres, g) })))}</div>
      </div>
    </div>
  )
}
