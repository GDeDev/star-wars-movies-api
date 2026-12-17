import { CommandHandler, ICommandHandler } from '@nestjs/cqrs'
import { MovieRepository } from '../../domain/movie.repository'
import { movieNotFound } from '../movie-not-found'

export class DeleteMovieCommand {
  constructor(readonly id: string) {}
}

@CommandHandler(DeleteMovieCommand)
export class DeleteMovieHandler implements ICommandHandler<
  DeleteMovieCommand,
  void
> {
  constructor(private readonly movies: MovieRepository) {}

  async execute({ id }: DeleteMovieCommand): Promise<void> {
    if (!(await this.movies.delete(id))) throw movieNotFound()
  }
}
