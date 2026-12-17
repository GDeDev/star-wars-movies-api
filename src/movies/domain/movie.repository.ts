import { Movie, MovieChanges, MovieListQuery, NewMovie } from './movie'

export abstract class MovieRepository {
  abstract list(
    query: MovieListQuery,
  ): Promise<{ items: Movie[]; total: number }>
  abstract findById(id: string): Promise<Movie | null>
  abstract create(movie: NewMovie): Promise<Movie>
  abstract update(id: string, changes: MovieChanges): Promise<Movie | null>
  abstract delete(id: string): Promise<boolean>
}
