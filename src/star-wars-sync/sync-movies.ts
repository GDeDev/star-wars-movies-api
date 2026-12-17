import { Logger } from '@nestjs/common'
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs'
import { SyncTrigger } from '@prisma/client'
import { AppException } from '../errors/app.exception'
import { UpsertResult } from '../movies/domain/movie'
import { MovieRepository } from '../movies/domain/movie.repository'
import { StarWarsClient } from './star-wars.client'
import { SyncLock } from './sync-lock'
import { SyncRunRepository } from './sync-run.repository'

export class SyncMoviesCommand {
  constructor(readonly trigger: SyncTrigger) {}
}

@CommandHandler(SyncMoviesCommand)
export class SyncMoviesHandler implements ICommandHandler<
  SyncMoviesCommand,
  UpsertResult
> {
  private readonly logger = new Logger(SyncMoviesHandler.name)

  constructor(
    private readonly client: StarWarsClient,
    private readonly movies: MovieRepository,
    private readonly runs: SyncRunRepository,
    private readonly lock: SyncLock,
  ) {}

  async execute({ trigger }: SyncMoviesCommand): Promise<UpsertResult> {
    if (!this.lock.tryAcquire()) {
      throw new AppException('SYNC_ALREADY_RUNNING')
    }

    try {
      const run = await this.runs.start(trigger)
      try {
        const films = await this.client.fetchFilms()
        const result = await this.movies.upsertByExternalId(films)
        await this.runs.complete(run.id, result)
        return result
      } catch (error) {
        await this.recordFailure(run.id, error)
        throw error
      }
    } finally {
      this.lock.release()
    }
  }

  private async recordFailure(runId: string, error: unknown): Promise<void> {
    const code = error instanceof AppException ? error.code : 'INTERNAL_ERROR'
    try {
      await this.runs.fail(runId, code)
    } catch {
      this.logger.error(`Could not mark sync run ${runId} as failed`)
    }
  }
}
