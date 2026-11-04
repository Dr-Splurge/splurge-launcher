export interface SearchResult {
  title: string
  url: string
  image_url: string | null
  source_site: string
  size: string | null
  genre: string | null
}

export interface GamePage {
  title: string
  description: string | null
  image_url: string | null
  genre: string | null
  size: string | null
  download_links: DownloadLink[]
  screenshots?: string[]
}

export interface DownloadLink {
  label: string
  url: string
  host: string | null
}

export interface HomepageSection {
  label: string
  games: SearchResult[]
}

export interface CategoryInfo {
  name: string
  slug: string
}

export interface Scraper {
  name: string
  baseUrl: string
  search(query: string): Promise<SearchResult[]>
  getGamePage(url: string): Promise<GamePage | null>
  getHomepage?(): Promise<HomepageSection[]>
  /** One page of the site's full catalog, starting at 1. */
  listPage?(page: number): Promise<SearchResult[]>
  /** For sites that block apps: a list page the user opens themselves, and the link text that marks a game. */
  browseList?: { url: string; match: string }
  getCategories?(): Promise<CategoryInfo[]>
  getCategory?(slug: string): Promise<SearchResult[]>
}

export interface UnifiedGame {
  id: string
  title: string
  normalized_title: string
  cover_url: string | null
  description: string | null
  genres: string[]
  size: string | null
  sources: GameSource[]
}

export interface GameSource {
  site: string
  url: string
  image_url: string | null
  size: string | null
}
