import { Logger } from '@nestjs/common'
import { SyncTrigger } from '@prisma/client'
import { AppException } from '../errors/app.exception'
import { ExternalMovie } from '../movies/domain/movie'
import { MovieRepository } from '../movies/domain/movie.repository'
import { StarWarsClient } from './star-wars.client'
import { SyncLock } from './sync-lock'
import { SyncMoviesCommand, SyncMoviesHandler } from './sync-movies'
import { SyncRunRepository } from './sync-run.repository'

const films: ExternalMovie[] = [
  {
    externalId: 'https://swapi.test/films/1/',
    title: 'A New Hope',
    episodeId: 4,
    openingCrawl: 'crawl',
    director: 'George Lucas',
    producer: 'Gary Kurtz',
    releaseDate: new Date('1977-05-25'),
  },
]

function setup() {
  const client: jest.Mocked<StarWarsClient> = { fetchFilms: jest.fn() }
  const movies = { upsertByExternalId: jest.fn() }
  const runs: jest.Mocked<SyncRunRepository> = {
    start: jest.fn().mockResolvedValue({ id: 'run-1' }),
    complete: jest.fn(),
    fail: jest.fn(),
    list: jest.fn(),
  }
  const lock = new SyncLock()
  const handler = new SyncMoviesHandler(
    client,
    movies as unknown as MovieRepository,
    runs,
    lock,
  )
  return { client, movies, runs, lock, handler }
}

describe('SyncMoviesHandler', () => {
  afterEach(() => jest.restoreAllMocks())

  it('upserts the films and completes the run with the counts', async () => {
    const { client, movies, runs, handler } = setup()
    client.fetchFilms.mockResolvedValue(films)
    movies.upsertByExternalId.mockResolvedValue({ created: 1, updated: 0 })

    const result = await handler.execute(
      new SyncMoviesCommand(SyncTrigger.MANUAL),
    )

    expect(runs.start).toHaveBeenCalledWith(SyncTrigger.MANUAL)
    expect(movies.upsertByExternalId).toHaveBeenCalledWith(films)
    expect(runs.complete).toHaveBeenCalledWith('run-1', {
      created: 1,
      updated: 0,
    })
    expect(result).toEqual({ created: 1, updated: 0 })
  })

  it('records the trigger of a scheduled run', async () => {
    const { client, movies, runs, handler } = setup()
    client.fetchFilms.mockResolvedValue(films)
    movies.upsertByExternalId.mockResolvedValue({ created: 0, updated: 1 })

    await handler.execute(new SyncMoviesCommand(SyncTrigger.CRON))

    expect(runs.start).toHaveBeenCalledWith(SyncTrigger.CRON)
  })

  it('is idempotent: a second run only updates', async () => {
    const { client, movies, handler } = setup()
    client.fetchFilms.mockResolvedValue(films)
    movies.upsertByExternalId
      .mockResolvedValueOnce({ created: 1, updated: 0 })
      .mockResolvedValueOnce({ created: 0, updated: 1 })

    const first = await handler.execute(
      new SyncMoviesCommand(SyncTrigger.MANUAL),
    )
    const second = await handler.execute(
      new SyncMoviesCommand(SyncTrigger.MANUAL),
    )

    expect(first).toEqual({ created: 1, updated: 0 })
    expect(second).toEqual({ created: 0, updated: 1 })
  })

  it('answers SYNC_ALREADY_RUNNING without creating a run while another sync runs', async () => {
    const { client, runs, handler } = setup()
    let finish!: () => void
    client.fetchFilms.mockReturnValue(
      new Promise((resolve) => {
        finish = () => resolve(films)
      }),
    )
    const first = handler.execute(new SyncMoviesCommand(SyncTrigger.MANUAL))
    await Promise.resolve()

    await expect(
      handler.execute(new SyncMoviesCommand(SyncTrigger.CRON)),
    ).rejects.toMatchObject({ code: 'SYNC_ALREADY_RUNNING' })
    expect(runs.start).toHaveBeenCalledTimes(1)

    finish()
    await first
  })

  it('marks the run as failed with the error code and releases the lock', async () => {
    const { client, runs, lock, handler } = setup()
    client.fetchFilms.mockRejectedValue(new AppException('EXTERNAL_TIMEOUT'))

    await expect(
      handler.execute(new SyncMoviesCommand(SyncTrigger.MANUAL)),
    ).rejects.toMatchObject({ code: 'EXTERNAL_TIMEOUT' })

    expect(runs.fail).toHaveBeenCalledWith('run-1', 'EXTERNAL_TIMEOUT')
    expect(runs.complete).not.toHaveBeenCalled()
    expect(lock.tryAcquire()).toBe(true)
  })

  it('records INTERNAL_ERROR for an unexpected failure', async () => {
    const { client, runs, handler } = setup()
    client.fetchFilms.mockRejectedValue(new Error('boom'))

    await expect(
      handler.execute(new SyncMoviesCommand(SyncTrigger.MANUAL)),
    ).rejects.toThrow('boom')

    expect(runs.fail).toHaveBeenCalledWith('run-1', 'INTERNAL_ERROR')
  })

  it('still throws the original error if the run cannot be marked as failed', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation()
    const { client, runs, handler } = setup()
    client.fetchFilms.mockRejectedValue(
      new AppException('EXTERNAL_UNAVAILABLE'),
    )
    runs.fail.mockRejectedValue(new Error('db down'))

    await expect(
      handler.execute(new SyncMoviesCommand(SyncTrigger.MANUAL)),
    ).rejects.toMatchObject({ code: 'EXTERNAL_UNAVAILABLE' })
  })

  it('releases the lock when the run cannot even be created', async () => {
    const { runs, lock, handler } = setup()
    runs.start.mockRejectedValue(new Error('db down'))

    await expect(
      handler.execute(new SyncMoviesCommand(SyncTrigger.MANUAL)),
    ).rejects.toThrow('db down')

    expect(lock.tryAcquire()).toBe(true)
  })
})
