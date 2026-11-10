import { httpClient } from './http'
import { createGenericScraper } from './generic'

// Russian site: pages are in the windows-1251 text format, and titles end in "по сети" ("online").
export const onlinefix = createGenericScraper('Online Fix', 'https://online-fix.me/', {
  fetch: async url => new TextDecoder('windows-1251').decode((await httpClient.get(url, { responseType: 'arraybuffer' })).data),
  keep: /^\/games\/.+\.html$/,
  clean: t => t.replace(/\s*по сети$/i, ''),
})
