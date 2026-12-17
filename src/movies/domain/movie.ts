export interface Movie {
  id: string
  externalId: string | null
  title: string
  episodeId: number
  openingCrawl: string
  director: string
  producer: string
  releaseDate: Date
  createdAt: Date
  updatedAt: Date
}

export type NewMovie = Pick<
  Movie,
  | 'title'
  | 'episodeId'
  | 'openingCrawl'
  | 'director'
  | 'producer'
  | 'releaseDate'
>

export type ExternalMovie = NewMovie & { externalId: string }

export interface UpsertResult {
  created: number
  updated: number
}

export type MovieChanges = Partial<NewMovie>

export const MOVIE_SORT_FIELDS = [
  'title',
  'releaseDate',
  'episodeId',
  'createdAt',
] as const

export type MovieSortField = (typeof MOVIE_SORT_FIELDS)[number]

export const SORT_ORDERS = ['asc', 'desc'] as const

export type SortOrder = (typeof SORT_ORDERS)[number]

export interface MovieListQuery {
  page: number
  limit: number
  search?: string
  sortBy: MovieSortField
  order: SortOrder
}

export interface Page<T> {
  data: T[]
  meta: { page: number; limit: number; total: number; totalPages: number }
}
