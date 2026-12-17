import {
  ExternalMovie,
  Movie,
  MovieChanges,
  MovieListQuery,
  NewMovie,
  UpsertResult,
} from './movie'

export abstract class MovieRepository {
  abstract list(
    query: MovieListQuery,
  ): Promise<{ items: Movie[]; total: number }>
  abstract findById(id: string): Promise<Movie | null>
  abstract create(movie: NewMovie): Promise<Movie>
  abstract update(id: string, changes: MovieChanges): Promise<Movie | null>
  abstract delete(id: string): Promise<boolean>
  abstract upsertByExternalId(movies: ExternalMovie[]): Promise<UpsertResult>
}
