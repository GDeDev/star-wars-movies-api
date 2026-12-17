import { Prisma } from '@prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { PrismaMovieRepository } from './prisma-movie.repository'

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError('db detail', {
    code,
    clientVersion: 'test',
  })
}

function setup() {
  const movie = {
    count: jest.fn().mockResolvedValue(3),
    findMany: jest.fn().mockResolvedValue([{ id: '1' }]),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    upsert: jest.fn((args: unknown) => args),
  }
  const prisma = {
    movie,
    $transaction: jest.fn((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    ),
  }
  return {
    movie,
    repository: new PrismaMovieRepository(prisma as unknown as PrismaService),
  }
}

describe('PrismaMovieRepository', () => {
  describe('list', () => {
    it('paginates and sorts with a stable tie-breaker', async () => {
      const { movie, repository } = setup()

      const result = await repository.list({
        page: 3,
        limit: 10,
        sortBy: 'title',
        order: 'desc',
      })

      expect(movie.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: [{ title: 'desc' }, { id: 'asc' }],
        skip: 20,
        take: 10,
      })
      expect(result).toEqual({ total: 3, items: [{ id: '1' }] })
    })

    it('filters by title ignoring case and counts with the same filter', async () => {
      const { movie, repository } = setup()

      await repository.list({
        page: 1,
        limit: 10,
        search: 'hope',
        sortBy: 'releaseDate',
        order: 'asc',
      })

      const where = { title: { contains: 'hope', mode: 'insensitive' } }
      expect(movie.count).toHaveBeenCalledWith({ where })
      expect(movie.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where }),
      )
    })
  })

  describe('upsertByExternalId', () => {
    const film = (externalId: string) => ({
      externalId,
      title: `Film ${externalId}`,
      episodeId: 1,
      openingCrawl: 'crawl',
      director: 'director',
      producer: 'producer',
      releaseDate: new Date('1977-05-25'),
    })

    it('upserts every movie by its external id and counts created and updated', async () => {
      const { movie, repository } = setup()
      movie.findMany.mockResolvedValue([{ externalId: 'a' }])

      const result = await repository.upsertByExternalId([
        film('a'),
        film('b'),
        film('c'),
      ])

      expect(movie.findMany).toHaveBeenCalledWith({
        where: { externalId: { in: ['a', 'b', 'c'] } },
        select: { externalId: true },
      })
      expect(movie.upsert).toHaveBeenCalledTimes(3)
      expect(movie.upsert).toHaveBeenCalledWith({
        where: { externalId: 'b' },
        create: film('b'),
        update: film('b'),
      })
      expect(result).toEqual({ created: 2, updated: 1 })
    })
  })

  describe('update', () => {
    it('returns null when the record does not exist', async () => {
      const { movie, repository } = setup()
      movie.update.mockRejectedValue(prismaError('P2025'))

      await expect(repository.update('x', { title: 'y' })).resolves.toBeNull()
    })

    it('rethrows other database errors', async () => {
      const { movie, repository } = setup()
      const error = prismaError('P1001')
      movie.update.mockRejectedValue(error)

      await expect(repository.update('x', { title: 'y' })).rejects.toBe(error)
    })
  })

  describe('delete', () => {
    it('returns true when the record was deleted', async () => {
      const { movie, repository } = setup()
      movie.delete.mockResolvedValue({})

      await expect(repository.delete('x')).resolves.toBe(true)
    })

    it('returns false when the record does not exist', async () => {
      const { movie, repository } = setup()
      movie.delete.mockRejectedValue(prismaError('P2025'))

      await expect(repository.delete('x')).resolves.toBe(false)
    })

    it('rethrows other database errors', async () => {
      const { movie, repository } = setup()
      const error = prismaError('P1001')
      movie.delete.mockRejectedValue(error)

      await expect(repository.delete('x')).rejects.toBe(error)
    })
  })
})
