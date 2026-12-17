import { HealthIndicatorService } from '@nestjs/terminus'
import { PrismaService } from '../prisma/prisma.service'
import { DatabaseHealthIndicator } from './database.health-indicator'

function setup(queryRaw: jest.Mock) {
  return new DatabaseHealthIndicator(new HealthIndicatorService(), {
    $queryRaw: queryRaw,
  } as unknown as PrismaService)
}

describe('DatabaseHealthIndicator', () => {
  it('reports up when the database answers', async () => {
    const indicator = setup(jest.fn().mockResolvedValue([{ '?column?': 1 }]))

    await expect(indicator.check('database')).resolves.toEqual({
      database: { status: 'up' },
    })
  })

  it('reports down when the query fails', async () => {
    const indicator = setup(jest.fn().mockRejectedValue(new Error('refused')))

    await expect(indicator.check('database')).resolves.toEqual({
      database: { status: 'down' },
    })
  })

  it('reports down when the database does not answer in time', async () => {
    const indicator = setup(jest.fn().mockReturnValue(new Promise(() => {})))

    await expect(indicator.check('database', 20)).resolves.toEqual({
      database: { status: 'down' },
    })
  })
})
