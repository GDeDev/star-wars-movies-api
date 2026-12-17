import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { Role } from '@prisma/client'
import { AppException } from '../../errors/app.exception'
import { User, UserRepository } from '../../users/user.repository'
import { PasswordHasher } from '../password-hasher'
import { LoginCommand } from './login.command'
import { LoginHandler } from './login.handler'
import { SignUpCommand } from './sign-up.command'
import { SignUpHandler } from './sign-up.handler'

const hasher = new PasswordHasher()

function createUsers(existing?: User): jest.Mocked<UserRepository> {
  return {
    findByEmail: jest.fn().mockResolvedValue(existing ?? null),
    create: jest.fn(),
  }
}

describe('SignUpHandler', () => {
  it('creates a USER with a hashed password and does not return the hash', async () => {
    const users = createUsers()
    users.create.mockImplementation(async (user) => ({
      id: 'user-1',
      createdAt: new Date('2026-01-01'),
      ...user,
    }))

    const result = await new SignUpHandler(users, hasher).execute(
      new SignUpCommand('ana@example.com', 'a-long-password'),
    )

    const saved = users.create.mock.calls[0][0]
    expect(saved.role).toBe(Role.USER)
    expect(saved.passwordHash).not.toBe('a-long-password')
    await expect(
      hasher.compare('a-long-password', saved.passwordHash),
    ).resolves.toBe(true)
    expect(result).toEqual({
      id: 'user-1',
      email: 'ana@example.com',
      role: Role.USER,
      createdAt: new Date('2026-01-01'),
    })
    expect(result).not.toHaveProperty('passwordHash')
  })

  it('propagates EMAIL_ALREADY_EXISTS from the repository', async () => {
    const users = createUsers()
    users.create.mockRejectedValue(new AppException('EMAIL_ALREADY_EXISTS'))

    await expect(
      new SignUpHandler(users, hasher).execute(
        new SignUpCommand('ana@example.com', 'a-long-password'),
      ),
    ).rejects.toMatchObject({ code: 'EMAIL_ALREADY_EXISTS' })
  })
})

describe('LoginHandler', () => {
  const jwt = new JwtService({ secret: 'x'.repeat(32) })
  const config = {
    getOrThrow: () => 3600,
  } as unknown as ConfigService

  async function existingUser(role: Role = Role.USER): Promise<User> {
    return {
      id: 'user-1',
      email: 'ana@example.com',
      passwordHash: await hasher.hash('a-long-password'),
      role,
      createdAt: new Date(),
    }
  }

  it('returns a signed token carrying the user id and role', async () => {
    const users = createUsers(await existingUser(Role.ADMIN))

    const result = await new LoginHandler(users, hasher, jwt, config).execute(
      new LoginCommand('ana@example.com', 'a-long-password'),
    )

    expect(result).toMatchObject({ tokenType: 'Bearer', expiresIn: 3600 })
    expect(jwt.verify(result.accessToken)).toMatchObject({
      sub: 'user-1',
      role: Role.ADMIN,
    })
  })

  it('rejects a wrong password with INVALID_CREDENTIALS', async () => {
    const users = createUsers(await existingUser())

    await expect(
      new LoginHandler(users, hasher, jwt, config).execute(
        new LoginCommand('ana@example.com', 'wrong-password'),
      ),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
  })

  it('rejects an unknown email with the same error as a wrong password', async () => {
    const wrongPassword = new LoginHandler(
      createUsers(await existingUser()),
      hasher,
      jwt,
      config,
    ).execute(new LoginCommand('ana@example.com', 'wrong-password'))
    const unknownEmail = new LoginHandler(
      createUsers(),
      hasher,
      jwt,
      config,
    ).execute(new LoginCommand('nobody@example.com', 'whatever-password'))

    const [first, second] = await Promise.allSettled([
      wrongPassword,
      unknownEmail,
    ])

    expect(first.status).toBe('rejected')
    expect(second.status).toBe('rejected')
    expect((first as PromiseRejectedResult).reason).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: (second as PromiseRejectedResult).reason.message,
    })
  })
})
