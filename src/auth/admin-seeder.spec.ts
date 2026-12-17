import { ConfigService } from '@nestjs/config'
import { Role } from '@prisma/client'
import { AppException } from '../errors/app.exception'
import { User, UserRepository } from '../users/user.repository'
import { AdminSeeder } from './admin-seeder'
import { PasswordHasher } from './password-hasher'

const hasher = new PasswordHasher()

function setup(env: Record<string, string | undefined>, existing?: User) {
  const users: jest.Mocked<UserRepository> = {
    findByEmail: jest.fn().mockResolvedValue(existing ?? null),
    create: jest.fn(),
  }
  const config = { get: (key: string) => env[key] } as unknown as ConfigService
  return { users, seeder: new AdminSeeder(config, users, hasher) }
}

describe('AdminSeeder', () => {
  it('creates the admin with a hashed password when it does not exist', async () => {
    const { users, seeder } = setup({
      ADMIN_EMAIL: ' Admin@Example.com ',
      ADMIN_PASSWORD: 'admin-password',
    })

    await seeder.onApplicationBootstrap()

    const saved = users.create.mock.calls[0][0]
    expect(saved).toMatchObject({
      email: 'admin@example.com',
      role: Role.ADMIN,
    })
    await expect(
      hasher.compare('admin-password', saved.passwordHash),
    ).resolves.toBe(true)
  })

  it('is idempotent: does nothing when the admin already exists', async () => {
    const existing = {
      id: '1',
      email: 'admin@example.com',
      passwordHash: 'hash',
      role: Role.ADMIN,
      createdAt: new Date(),
    }
    const { users, seeder } = setup(
      { ADMIN_EMAIL: 'admin@example.com', ADMIN_PASSWORD: 'admin-password' },
      existing,
    )

    await seeder.onApplicationBootstrap()

    expect(users.create).not.toHaveBeenCalled()
  })

  it('keeps starting when another instance created the admin first', async () => {
    const { users, seeder } = setup({
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: 'admin-password',
    })
    users.create.mockRejectedValue(new AppException('EMAIL_ALREADY_EXISTS'))

    await expect(seeder.onApplicationBootstrap()).resolves.toBeUndefined()
  })

  it('fails startup on any other error', async () => {
    const { users, seeder } = setup({
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: 'admin-password',
    })
    users.create.mockRejectedValue(new Error('database down'))

    await expect(seeder.onApplicationBootstrap()).rejects.toThrow(
      'database down',
    )
  })

  it('does nothing when the admin variables are not configured', async () => {
    const { users, seeder } = setup({})

    await seeder.onApplicationBootstrap()

    expect(users.findByEmail).not.toHaveBeenCalled()
    expect(users.create).not.toHaveBeenCalled()
  })
})
