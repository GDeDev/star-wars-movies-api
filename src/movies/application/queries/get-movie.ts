import { IQueryHandler, QueryHandler } from '@nestjs/cqrs'
import { Movie } from '../../domain/movie'
import { MovieRepository } from '../../domain/movie.repository'
import { movieNotFound } from '../movie-not-found'

export class GetMovieQuery {
  constructor(readonly id: string) {}
}

@QueryHandler(GetMovieQuery)
export class GetMovieHandler implements IQueryHandler<GetMovieQuery, Movie> {
  constructor(private readonly movies: MovieRepository) {}

  async execute({ id }: GetMovieQuery): Promise<Movie> {
    const movie = await this.movies.findById(id)
    if (!movie) throw movieNotFound()
    return movie
  }
}
