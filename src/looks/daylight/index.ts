import './tokens.css'
import './parts.css'
import './frame.css'
import './tv.css'
import './screens.css'
import './ports.css'
import { Developer, GameGroup } from './PortGroups'
import { PortPage } from './PortPage'
import { PortsDiscover } from './PortsDiscover'
import { PortsLibrary } from './PortsLibrary'
import { PortsDownloads, PortsMods, PortsSettings } from './PortsOther'
import type { LookModule } from '../Screens'
import { Browse } from './Browse'
import { Downloads } from './Downloads'
import { Game } from './Game'
import { Home } from './Home'
import { Library } from './Library'
import { Mods } from './Mods'
import { Settings } from './Settings'
import { StoreGame } from './StoreGame'

export { Frame } from './Frame'
export const screens: LookModule['screens'] = {
  home: Home, library: Library, game: Game, storeGame: StoreGame, browse: Browse, mods: Mods, downloads: Downloads, settings: Settings,
  portLibrary: PortsLibrary, discover: PortsDiscover, port: PortPage, gameGroup: GameGroup, developer: Developer,
  portDownloads: PortsDownloads, portMods: PortsMods, portSettings: PortsSettings,
}
