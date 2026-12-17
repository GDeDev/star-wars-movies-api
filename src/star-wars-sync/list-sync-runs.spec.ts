import { ListSyncRunsHandler, ListSyncRunsQuery } from './list-sync-runs'
import { SyncRunRepository } from './sync-run.repository'

function setup(total: number) {
  const runs: jest.Mocked<SyncRunRepository> = {
    start: jest.fn(),
    complete: jest.fn(),
    fail: jest.fn(),
    list: jest.fn().mockResolvedValue({ items: [], total }),
  }
  return { runs, handler: new ListSyncRunsHandler(runs) }
}

describe('ListSyncRunsHandler', () => {
  it('asks the repository for the requested page and adds the metadata', async () => {
    const { runs, handler } = setup(23)

    const result = await handler.execute(new ListSyncRunsQuery(2, 10))

    expect(runs.list).toHaveBeenCalledWith({ page: 2, limit: 10 })
    expect(result).toEqual({
      data: [],
      meta: { page: 2, limit: 10, total: 23, totalPages: 3 },
    })
  })

  it('reports zero pages when there are no runs', async () => {
    const { handler } = setup(0)

    const result = await handler.execute(new ListSyncRunsQuery(1, 10))

    expect(result.meta.totalPages).toBe(0)
  })
})
