import { IQueryHandler, QueryHandler } from '@nestjs/cqrs'
import { Page } from '../movies/domain/movie'
import { SyncRun, SyncRunRepository } from './sync-run.repository'

export class ListSyncRunsQuery {
  constructor(
    readonly page: number,
    readonly limit: number,
  ) {}
}

@QueryHandler(ListSyncRunsQuery)
export class ListSyncRunsHandler implements IQueryHandler<
  ListSyncRunsQuery,
  Page<SyncRun>
> {
  constructor(private readonly runs: SyncRunRepository) {}

  async execute({ page, limit }: ListSyncRunsQuery): Promise<Page<SyncRun>> {
    const { items, total } = await this.runs.list({ page, limit })

    return {
      data: items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    }
  }
}
