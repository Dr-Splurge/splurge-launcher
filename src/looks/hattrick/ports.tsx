// The Ports screens, built from the core hooks and the shared ports panels.
import { Developer, Port, PortGame } from './PortPage'
import { PortDiscover } from './PortDiscover'
import { PortLibrary } from './PortLibrary'
import { PortDownloads, PortMods, PortSettings } from './PortMore'

export const ports = { portLibrary: PortLibrary, discover: PortDiscover, port: Port, gameGroup: PortGame, developer: Developer, portDownloads: PortDownloads, portMods: PortMods, portSettings: PortSettings }
