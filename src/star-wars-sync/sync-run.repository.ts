import { SyncTrigger } from '@prisma/client'
import { UpsertResult } from '../movies/domain/movie'

export abstract class SyncRunRepository {
  abstract start(trigger: SyncTrigger): Promise<{ id: string }>
  abstract complete(id: string, result: UpsertResult): Promise<void>
  abstract fail(id: string, errorCode: string): Promise<void>
}
