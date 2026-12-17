import { SyncStatus, SyncTrigger } from '@prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { PrismaSyncRunRepository } from './prisma-sync-run.repository'

function setup() {
  const syncRun = {
    create: jest.fn().mockResolvedValue({ id: 'run-1' }),
    update: jest.fn(),
    count: jest.fn().mockResolvedValue(7),
    findMany: jest.fn().mockResolvedValue([{ id: 'run-1' }]),
  }
  const prisma = {
    syncRun,
    $transaction: jest.fn((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    ),
  }
  return {
    syncRun,
    repository: new PrismaSyncRunRepository(prisma as unknown as PrismaService),
  }
}

describe('PrismaSyncRunRepository', () => {
  it('starts a run in RUNNING state with its trigger', async () => {
    const { syncRun, repository } = setup()

    await expect(repository.start(SyncTrigger.CRON)).resolves.toEqual({
      id: 'run-1',
    })
    expect(syncRun.create).toHaveBeenCalledWith({
      data: { trigger: SyncTrigger.CRON, status: SyncStatus.RUNNING },
      select: { id: true },
    })
  })

  it('completes a run with its counts and finish date', async () => {
    const { syncRun, repository } = setup()

    await repository.complete('run-1', { created: 2, updated: 4 })

    expect(syncRun.update).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      data: {
        status: SyncStatus.COMPLETED,
        created: 2,
        updated: 4,
        finishedAt: expect.any(Date),
      },
    })
  })

  it('fails a run with its error code and finish date', async () => {
    const { syncRun, repository } = setup()

    await repository.fail('run-1', 'EXTERNAL_TIMEOUT')

    expect(syncRun.update).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      data: {
        status: SyncStatus.FAILED,
        errorCode: 'EXTERNAL_TIMEOUT',
        finishedAt: expect.any(Date),
      },
    })
  })

  it('lists the newest runs first with a stable tie-breaker', async () => {
    const { syncRun, repository } = setup()

    const result = await repository.list({ page: 3, limit: 5 })

    expect(syncRun.findMany).toHaveBeenCalledWith({
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      skip: 10,
      take: 5,
    })
    expect(result).toEqual({ total: 7, items: [{ id: 'run-1' }] })
  })
})
