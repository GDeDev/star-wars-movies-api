import { HttpModule } from '@nestjs/axios'
import { Module } from '@nestjs/common'
import { CqrsModule } from '@nestjs/cqrs'
import { ScheduleModule } from '@nestjs/schedule'
import { MoviesModule } from '../movies/movies.module'
import { HttpStarWarsClient } from './http-star-wars.client'
import { ListSyncRunsHandler } from './list-sync-runs'
import { PrismaSyncRunRepository } from './prisma-sync-run.repository'
import { StarWarsClient } from './star-wars.client'
import { SyncLock } from './sync-lock'
import { SyncMoviesHandler } from './sync-movies'
import { SyncRunRepository } from './sync-run.repository'
import { SyncController } from './sync.controller'
import { SyncScheduler } from './sync.scheduler'

@Module({
  imports: [CqrsModule, HttpModule, ScheduleModule.forRoot(), MoviesModule],
  controllers: [SyncController],
  providers: [
    SyncMoviesHandler,
    ListSyncRunsHandler,
    SyncScheduler,
    SyncLock,
    { provide: StarWarsClient, useClass: HttpStarWarsClient },
    { provide: SyncRunRepository, useClass: PrismaSyncRunRepository },
  ],
})
export class StarWarsSyncModule {}
