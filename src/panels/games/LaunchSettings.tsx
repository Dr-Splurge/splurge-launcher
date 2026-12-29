import { Button, Choice, Field, Section } from '../../ui'
import type { useGamePage } from '../../core/useGamePage'

export function LaunchSettings({ page }: { page: ReturnType<typeof useGamePage> }) {
  const { game, linux, protons, steamMsg, saveOptions, remakeSteam } = page
  if (!game?.exe_path) return null
  return (
    <Section className="p-launch-settings" title="Launch settings">
      <label className="flex flex-col gap-1">
        Launch options
        <Field key={game.id} defaultValue={game.launch_options || ''} placeholder="e.g. -dx11 -windowed" onBlur={e => saveOptions({ launch_options: e.target.value })} />
      </label>
      {linux && <>
        <Choice label="Proton version" value={game.proton || ''} set={proton => saveOptions({ proton })}
          options={[['', 'Automatic (best installed)'], ...protons.map(p => [p.path, p.name] as [string, string])]} />
      </>}
      <p>Settings like PROTON_USE_WINED3D=1 go first, then the game's own options.</p>
      {linux && <>
        <Button onClick={remakeSteam}>Remake Steam entry</Button>
        <p>{steamMsg || "Points this game's Steam entry at the file above."}</p>
      </>}
    </Section>
  )
}
