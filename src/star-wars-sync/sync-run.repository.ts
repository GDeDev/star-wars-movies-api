import { SyncStatus, SyncTrigger } from '@prisma/client'
import { UpsertResult } from '../movies/domain/movie'

export interface SyncRun {
  id: string
  trigger: SyncTrigger
  status: SyncStatus
  errorCode: string | null
  created: number
  updated: number
  startedAt: Date
  finishedAt: Date | null
}

export abstract class SyncRunRepository {
  abstract start(trigger: SyncTrigger): Promise<{ id: string }>
  abstract complete(id: string, result: UpsertResult): Promise<void>
  abstract fail(id: string, errorCode: string): Promise<void>
  /** Newest runs first. */
  abstract list(options: {
    page: number
    limit: number
  }): Promise<{ items: SyncRun[]; total: number }>
}
