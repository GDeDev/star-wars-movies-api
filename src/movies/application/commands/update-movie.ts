import { CommandHandler, ICommandHandler } from '@nestjs/cqrs'
import { AppException } from '../../../errors/app.exception'
import { Movie, MovieChanges } from '../../domain/movie'
import { MovieRepository } from '../../domain/movie.repository'
import { movieNotFound } from '../movie-not-found'

export class UpdateMovieCommand {
  constructor(
    readonly id: string,
    readonly changes: MovieChanges,
  ) {}
}

@CommandHandler(UpdateMovieCommand)
export class UpdateMovieHandler implements ICommandHandler<
  UpdateMovieCommand,
  Movie
> {
  constructor(private readonly movies: MovieRepository) {}

  async execute({ id, changes }: UpdateMovieCommand): Promise<Movie> {
    if (Object.values(changes).every((value) => value === undefined)) {
      throw new AppException(
        'VALIDATION_FAILED',
        'At least one field is required.',
      )
    }

    const updated = await this.movies.update(id, changes)
    if (!updated) throw movieNotFound()
    return updated
  }
}
