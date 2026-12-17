import { IQueryHandler, QueryHandler } from '@nestjs/cqrs'
import { Movie, MovieListQuery, Page } from '../../domain/movie'
import { MovieRepository } from '../../domain/movie.repository'

export class ListMoviesQuery {
  constructor(readonly options: MovieListQuery) {}
}

@QueryHandler(ListMoviesQuery)
export class ListMoviesHandler implements IQueryHandler<
  ListMoviesQuery,
  Page<Movie>
> {
  constructor(private readonly movies: MovieRepository) {}

  async execute({ options }: ListMoviesQuery): Promise<Page<Movie>> {
    const { items, total } = await this.movies.list(options)

    return {
      data: items,
      meta: {
        page: options.page,
        limit: options.limit,
        total,
        totalPages: Math.ceil(total / options.limit),
      },
    }
  }
}
