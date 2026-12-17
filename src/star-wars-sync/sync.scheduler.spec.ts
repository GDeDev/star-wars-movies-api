import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { CommandBus } from '@nestjs/cqrs'
import { SchedulerRegistry } from '@nestjs/schedule'
import { SyncTrigger } from '@prisma/client'
import { AppException } from '../errors/app.exception'
import { SyncMoviesCommand } from './sync-movies'
import { SYNC_JOB_NAME, SyncScheduler } from './sync.scheduler'

function setup(cron: string) {
  const registry = new SchedulerRegistry()
  const execute = jest.fn()
  const scheduler = new SyncScheduler(
    { getOrThrow: () => cron } as unknown as ConfigService,
    registry,
    { execute } as unknown as CommandBus,
  )
  return { registry, execute, scheduler }
}

describe('SyncScheduler', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation()
  })

  afterEach(() => jest.restoreAllMocks())

  it('registers and starts a cron job for the configured expression', () => {
    const { registry, scheduler } = setup('0 3 * * *')

    scheduler.onModuleInit()

    const job = registry.getCronJob(SYNC_JOB_NAME)
    expect(job.isActive).toBe(true)
    job.stop()
  })

  it('does not register a job when the expression is empty', () => {
    const { registry, scheduler } = setup('')

    scheduler.onModuleInit()

    expect(registry.doesExist('cron', SYNC_JOB_NAME)).toBe(false)
  })

  it('fails startup on an invalid cron expression', () => {
    const { scheduler } = setup('not a cron')

    expect(() => scheduler.onModuleInit()).toThrow()
  })

  it('runs the same sync command with the CRON trigger', async () => {
    const { execute, scheduler } = setup('0 3 * * *')
    execute.mockResolvedValue({ created: 1, updated: 2 })

    await scheduler.run()

    expect(execute).toHaveBeenCalledWith(
      new SyncMoviesCommand(SyncTrigger.CRON),
    )
  })

  it.each([
    ['a domain error', new AppException('SYNC_ALREADY_RUNNING')],
    ['an unexpected error', new Error('boom')],
  ])('logs %s without throwing', async (_label, error) => {
    const { execute, scheduler } = setup('0 3 * * *')
    execute.mockRejectedValue(error)

    await expect(scheduler.run()).resolves.toBeUndefined()
  })
})
