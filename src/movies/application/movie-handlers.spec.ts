import { Movie, NewMovie } from '../domain/movie'
import { MovieRepository } from '../domain/movie.repository'
import { CreateMovieCommand, CreateMovieHandler } from './commands/create-movie'
import { DeleteMovieCommand, DeleteMovieHandler } from './commands/delete-movie'
import { UpdateMovieCommand, UpdateMovieHandler } from './commands/update-movie'
import { GetMovieHandler, GetMovieQuery } from './queries/get-movie'
import { ListMoviesHandler, ListMoviesQuery } from './queries/list-movies'

const newMovie: NewMovie = {
  title: 'A New Hope',
  episodeId: 4,
  openingCrawl: 'It is a period of civil war...',
  director: 'George Lucas',
  producer: 'Gary Kurtz',
  releaseDate: new Date('1977-05-25'),
}

const movie: Movie = {
  id: 'movie-1',
  externalId: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  ...newMovie,
}

function createRepository(): jest.Mocked<MovieRepository> {
  return {
    list: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    upsertByExternalId: jest.fn(),
  }
}

describe('CreateMovieHandler', () => {
  it('stores the movie and returns it', async () => {
    const movies = createRepository()
    movies.create.mockResolvedValue(movie)

    const result = await new CreateMovieHandler(movies).execute(
      new CreateMovieCommand(newMovie),
    )

    expect(movies.create).toHaveBeenCalledWith(newMovie)
    expect(result).toBe(movie)
  })
})

describe('UpdateMovieHandler', () => {
  it('applies the changes and returns the updated movie', async () => {
    const movies = createRepository()
    movies.update.mockResolvedValue({ ...movie, title: 'Episode IV' })

    const result = await new UpdateMovieHandler(movies).execute(
      new UpdateMovieCommand('movie-1', { title: 'Episode IV' }),
    )

    expect(movies.update).toHaveBeenCalledWith('movie-1', {
      title: 'Episode IV',
    })
    expect(result.title).toBe('Episode IV')
  })

  it('answers 404 NOT_FOUND when the movie does not exist', async () => {
    const movies = createRepository()
    movies.update.mockResolvedValue(null)

    await expect(
      new UpdateMovieHandler(movies).execute(
        new UpdateMovieCommand('missing', { title: 'x' }),
      ),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it.each([[{}], [{ title: undefined }]])(
    'rejects an update without changes (%j) with VALIDATION_FAILED',
    async (changes) => {
      const movies = createRepository()

      await expect(
        new UpdateMovieHandler(movies).execute(
          new UpdateMovieCommand('movie-1', changes),
        ),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' })
      expect(movies.update).not.toHaveBeenCalled()
    },
  )
})

describe('DeleteMovieHandler', () => {
  it('deletes an existing movie', async () => {
    const movies = createRepository()
    movies.delete.mockResolvedValue(true)

    await expect(
      new DeleteMovieHandler(movies).execute(new DeleteMovieCommand('movie-1')),
    ).resolves.toBeUndefined()
  })

  it('answers 404 NOT_FOUND when the movie does not exist', async () => {
    const movies = createRepository()
    movies.delete.mockResolvedValue(false)

    await expect(
      new DeleteMovieHandler(movies).execute(new DeleteMovieCommand('missing')),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})

describe('GetMovieHandler', () => {
  it('returns the movie', async () => {
    const movies = createRepository()
    movies.findById.mockResolvedValue(movie)

    await expect(
      new GetMovieHandler(movies).execute(new GetMovieQuery('movie-1')),
    ).resolves.toBe(movie)
  })

  it('answers 404 NOT_FOUND when the movie does not exist', async () => {
    const movies = createRepository()
    movies.findById.mockResolvedValue(null)

    await expect(
      new GetMovieHandler(movies).execute(new GetMovieQuery('missing')),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})

describe('ListMoviesHandler', () => {
  const options = {
    page: 2,
    limit: 5,
    sortBy: 'title' as const,
    order: 'desc' as const,
  }

  it('wraps the items with pagination metadata', async () => {
    const movies = createRepository()
    movies.list.mockResolvedValue({ items: [movie], total: 11 })

    const result = await new ListMoviesHandler(movies).execute(
      new ListMoviesQuery(options),
    )

    expect(movies.list).toHaveBeenCalledWith(options)
    expect(result).toEqual({
      data: [movie],
      meta: { page: 2, limit: 5, total: 11, totalPages: 3 },
    })
  })

  it('reports zero pages for an empty result', async () => {
    const movies = createRepository()
    movies.list.mockResolvedValue({ items: [], total: 0 })

    const result = await new ListMoviesHandler(movies).execute(
      new ListMoviesQuery(options),
    )

    expect(result.meta.totalPages).toBe(0)
  })
})
