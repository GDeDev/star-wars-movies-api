import { Injectable, Logger, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { CommandBus } from '@nestjs/cqrs'
import { SchedulerRegistry } from '@nestjs/schedule'
import { SyncTrigger } from '@prisma/client'
import { CronJob } from 'cron'
import { AppException } from '../errors/app.exception'
import { SyncMoviesCommand } from './sync-movies'
import { UpsertResult } from '../movies/domain/movie'

export const SYNC_JOB_NAME = 'star-wars-sync'

@Injectable()
export class SyncScheduler implements OnModuleInit {
  private readonly logger = new Logger(SyncScheduler.name)

  constructor(
    private readonly config: ConfigService,
    private readonly registry: SchedulerRegistry,
    private readonly commands: CommandBus,
  ) {}

  onModuleInit(): void {
    const expression = this.config.getOrThrow<string>('SYNC_CRON')
    if (!expression) {
      this.logger.log('Scheduled sync is disabled')
      return
    }

    const job = CronJob.from({
      cronTime: expression,
      onTick: () => void this.run(),
      start: false,
    })
    this.registry.addCronJob(SYNC_JOB_NAME, job)
    job.start()
    this.logger.log(`Scheduled sync enabled (${expression})`)
  }

  async run(): Promise<void> {
    try {
      const { created, updated }: UpsertResult = await this.commands.execute(
        new SyncMoviesCommand(SyncTrigger.CRON),
      )
      this.logger.log(
        `Scheduled sync finished: created=${created} updated=${updated}`,
      )
    } catch (error) {
      const code = error instanceof AppException ? error.code : 'INTERNAL_ERROR'
      this.logger.warn(`Scheduled sync failed: ${code}`)
    }
  }
}
