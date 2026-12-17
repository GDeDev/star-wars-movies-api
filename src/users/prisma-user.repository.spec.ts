import { Prisma } from '@prisma/client'
import { AppException } from '../errors/app.exception'
import { PrismaService } from '../prisma/prisma.service'
import { PrismaUserRepository } from './prisma-user.repository'

const newUser = {
  email: 'ana@example.com',
  passwordHash: 'hash',
  role: 'USER' as const,
}

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError('db detail', {
    code,
    clientVersion: 'test',
  })
}

function setup(create: jest.Mock) {
  const prisma = { user: { create, findUnique: jest.fn() } }
  return {
    prisma,
    repository: new PrismaUserRepository(prisma as unknown as PrismaService),
  }
}

describe('PrismaUserRepository', () => {
  it('looks a user up by email', async () => {
    const { prisma, repository } = setup(jest.fn())
    prisma.user.findUnique.mockResolvedValue(null)

    await expect(repository.findByEmail('ana@example.com')).resolves.toBeNull()
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'ana@example.com' },
    })
  })

  it('creates a user', async () => {
    const created = { id: '1', createdAt: new Date(), ...newUser }
    const { repository } = setup(jest.fn().mockResolvedValue(created))

    await expect(repository.create(newUser)).resolves.toBe(created)
  })

  it('translates a unique violation into EMAIL_ALREADY_EXISTS', async () => {
    const { repository } = setup(
      jest.fn().mockRejectedValue(prismaError('P2002')),
    )

    await expect(repository.create(newUser)).rejects.toMatchObject({
      constructor: AppException,
      code: 'EMAIL_ALREADY_EXISTS',
    })
  })

  it('rethrows any other database error', async () => {
    const error = prismaError('P1001')
    const { repository } = setup(jest.fn().mockRejectedValue(error))

    await expect(repository.create(newUser)).rejects.toBe(error)
  })
})
