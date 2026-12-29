// Presses every PORTS feature (features.md P1-P78, R1, R2, R4) in both new looks, on the seeded offline profile.
//   node tests/ui/features-ports.mjs [--look daylight-dark|hattrick] [--only P1,P2] [--shots dir]
// Needs a built app. The catalog, downloads, file windows and launching are faked at the ipc call (see boot.cjs);
// "call checked" rows prove only that the control asks the main process for the right thing.
import { runFeatures } from './driver.mjs'
import { fakes } from './features-ports.data.mjs'
import frame from './features-ports.frame.mjs'
import screens from './features-ports.screens.mjs'
import port from './features-ports.port.mjs'
import rest from './features-ports.rest.mjs'

await runFeatures([...frame, ...screens, ...port, ...rest], { fakes })
