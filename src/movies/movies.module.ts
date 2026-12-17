import { Module } from '@nestjs/common'
import { CqrsModule } from '@nestjs/cqrs'
import { CreateMovieHandler } from './application/commands/create-movie'
import { DeleteMovieHandler } from './application/commands/delete-movie'
import { UpdateMovieHandler } from './application/commands/update-movie'
import { GetMovieHandler } from './application/queries/get-movie'
import { ListMoviesHandler } from './application/queries/list-movies'
import { MovieRepository } from './domain/movie.repository'
import { MoviesController } from './infrastructure/http/movies.controller'
import { PrismaMovieRepository } from './infrastructure/prisma-movie.repository'

@Module({
  imports: [CqrsModule],
  controllers: [MoviesController],
  providers: [
    CreateMovieHandler,
    UpdateMovieHandler,
    DeleteMovieHandler,
    GetMovieHandler,
    ListMoviesHandler,
    { provide: MovieRepository, useClass: PrismaMovieRepository },
  ],
  exports: [MovieRepository],
})
export class MoviesModule {}
