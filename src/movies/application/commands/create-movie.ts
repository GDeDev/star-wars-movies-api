import { CommandHandler, ICommandHandler } from '@nestjs/cqrs'
import { Movie, NewMovie } from '../../domain/movie'
import { MovieRepository } from '../../domain/movie.repository'

export class CreateMovieCommand {
  constructor(readonly movie: NewMovie) {}
}

@CommandHandler(CreateMovieCommand)
export class CreateMovieHandler implements ICommandHandler<
  CreateMovieCommand,
  Movie
> {
  constructor(private readonly movies: MovieRepository) {}

  execute({ movie }: CreateMovieCommand): Promise<Movie> {
    return this.movies.create(movie)
  }
}
