import { Controller, Get, INestApplication } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import { Role } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { AuthModule } from '../src/auth/auth.module'
import { Roles } from '../src/auth/decorators'
import { configureApp } from '../src/bootstrap/configure-app'
import { AppException } from '../src/errors/app.exception'
import { ErrorsModule } from '../src/errors/errors.module'
import { NewUser, User, UserRepository } from '../src/users/user.repository'

const JWT_SECRET = 's'.repeat(32)
const ADMIN = { email: 'admin@example.com', password: 'admin-password' }
const PASSWORD = 'a-long-password'

class InMemoryUserRepository extends UserRepository {
  private readonly users = new Map<string, User>()

  async findByEmail(email: string): Promise<User | null> {
    return this.users.get(email) ?? null
  }

  async create(user: NewUser): Promise<User> {
    if (this.users.has(user.email)) {
      throw new AppException('EMAIL_ALREADY_EXISTS')
    }
    const created = { id: randomUUID(), createdAt: new Date(), ...user }
    this.users.set(user.email, created)
    return created
  }
}

@Controller('protected')
class ProtectedController {
  @Get('any-authenticated')
  anyAuthenticated() {
    return { ok: true }
  }

  @Roles(Role.USER)
  @Get('user-only')
  userOnly() {
    return { ok: true }
  }

  @Roles(Role.ADMIN)
  @Get('admin-only')
  adminOnly() {
    return { ok: true }
  }
}

async function createApp(rateLimit = 1000): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            JWT_SECRET,
            JWT_EXPIRES_IN_SECONDS: 3600,
            AUTH_RATE_LIMIT: rateLimit,
            AUTH_RATE_WINDOW_SECONDS: 60,
            ADMIN_EMAIL: ADMIN.email,
            ADMIN_PASSWORD: ADMIN.password,
          }),
        ],
      }),
      AuthModule,
      ErrorsModule,
    ],
    controllers: [ProtectedController],
  })
    .overrideProvider(UserRepository)
    .useValue(new InMemoryUserRepository())
    .compile()

  const app = moduleRef.createNestApplication()
  configureApp(app)
  await app.init()
  return app
}

describe('Auth (HTTP)', () => {
  let app: INestApplication
  const http = () => request(app.getHttpServer())

  beforeAll(async () => {
    app = await createApp()
  })

  afterAll(() => app.close())

  const login = (email: string, password: string) =>
    http().post('/api/v1/auth/login').send({ email, password })

  const tokenFor = async (email: string, password: string) =>
    (await login(email, password).then((res) => res.body.accessToken)) as string

  describe('POST /api/v1/auth/sign-up', () => {
    it('creates a USER and never returns the password', async () => {
      const response = await http()
        .post('/api/v1/auth/sign-up')
        .send({ email: 'new@example.com', password: PASSWORD })
        .expect(201)

      expect(response.body).toEqual({
        id: expect.any(String),
        email: 'new@example.com',
        role: 'USER',
        createdAt: expect.any(String),
      })
    })

    it('ignores letter case and spaces in the email when detecting duplicates', async () => {
      await http()
        .post('/api/v1/auth/sign-up')
        .send({ email: 'dup@example.com', password: PASSWORD })
        .expect(201)

      const response = await http()
        .post('/api/v1/auth/sign-up')
        .send({ email: '  DUP@example.com ', password: PASSWORD })
        .expect(409)

      expect(response.body.code).toBe('EMAIL_ALREADY_EXISTS')
    })

    it.each([
      ['an invalid email', { email: 'nope', password: PASSWORD }],
      ['a short password', { email: 'a@example.com', password: 'short' }],
      [
        'a password over 72 characters',
        { email: 'a@example.com', password: 'x'.repeat(73) },
      ],
      ['a missing password', { email: 'a@example.com' }],
    ])('rejects %s with 400 VALIDATION_FAILED', async (_label, body) => {
      const response = await http()
        .post('/api/v1/auth/sign-up')
        .send(body)
        .expect(400)

      expect(response.body.code).toBe('VALIDATION_FAILED')
    })

    it('rejects a role in the body, so nobody can self-assign ADMIN', async () => {
      const response = await http()
        .post('/api/v1/auth/sign-up')
        .send({
          email: 'sneaky@example.com',
          password: PASSWORD,
          role: 'ADMIN',
        })
        .expect(400)

      expect(response.body.details).toContainEqual(
        expect.objectContaining({ field: 'role' }),
      )
    })
  })

  describe('POST /api/v1/auth/login', () => {
    beforeAll(async () => {
      await http()
        .post('/api/v1/auth/sign-up')
        .send({ email: 'login@example.com', password: PASSWORD })
    })

    it('returns a Bearer token with valid credentials', async () => {
      const response = await login('login@example.com', PASSWORD).expect(200)

      expect(response.body).toEqual({
        accessToken: expect.any(String),
        tokenType: 'Bearer',
        expiresIn: 3600,
      })
    })

    it('answers the same 401 for a wrong password and an unknown email', async () => {
      const wrongPassword = await login(
        'login@example.com',
        'wrong-password',
      ).expect(401)
      const unknownEmail = await login(
        'ghost@example.com',
        'wrong-password',
      ).expect(401)

      expect(wrongPassword.body.code).toBe('INVALID_CREDENTIALS')
      expect({ ...unknownEmail.body, traceId: '' }).toEqual({
        ...wrongPassword.body,
        traceId: '',
      })
    })
  })

  describe('route protection', () => {
    let userToken: string
    let adminToken: string

    beforeAll(async () => {
      await http()
        .post('/api/v1/auth/sign-up')
        .send({ email: 'regular@example.com', password: PASSWORD })
      userToken = await tokenFor('regular@example.com', PASSWORD)
      adminToken = await tokenFor(ADMIN.email, ADMIN.password)
    })

    it('seeds the admin from the environment', () => {
      expect(adminToken).toEqual(expect.any(String))
    })

    it('keeps public routes open without a token', async () => {
      await http().get('/api/v1/errors').expect(200)
    })

    describe.each([
      ['any-authenticated', { USER: 200, ADMIN: 200 }],
      ['user-only', { USER: 200, ADMIN: 403 }],
      ['admin-only', { USER: 403, ADMIN: 200 }],
    ])('GET /api/v1/protected/%s', (route, expected) => {
      const path = `/api/v1/protected/${route}`

      it('answers 401 without a token', async () => {
        const response = await http().get(path).expect(401)

        expect(response.body.code).toBe('UNAUTHORIZED')
      })

      it('answers 401 with an invalid token', async () => {
        await http()
          .get(path)
          .set('Authorization', 'Bearer not-a-jwt')
          .expect(401)
      })

      it('answers 401 with a token signed by another secret', async () => {
        const forged = new JwtService({ secret: 'z'.repeat(32) }).sign({
          sub: 'x',
          role: 'ADMIN',
        })

        await http()
          .get(path)
          .set('Authorization', `Bearer ${forged}`)
          .expect(401)
      })

      it('answers 401 with an expired token', async () => {
        const expired = new JwtService({ secret: JWT_SECRET }).sign(
          { sub: 'x', role: 'USER' },
          { expiresIn: -10 },
        )

        await http()
          .get(path)
          .set('Authorization', `Bearer ${expired}`)
          .expect(401)
      })

      it(`answers ${expected.USER} for a USER`, async () => {
        await http()
          .get(path)
          .set('Authorization', `Bearer ${userToken}`)
          .expect(expected.USER)
      })

      it(`answers ${expected.ADMIN} for an ADMIN`, async () => {
        await http()
          .get(path)
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(expected.ADMIN)
      })
    })

    it('answers FORBIDDEN with the stable error code', async () => {
      const response = await http()
        .get('/api/v1/protected/admin-only')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403)

      expect(response.body.code).toBe('FORBIDDEN')
    })
  })
})

describe('Auth rate limiting (HTTP)', () => {
  let app: INestApplication

  beforeAll(async () => {
    app = await createApp(2)
  })

  afterAll(() => app.close())

  it('answers 429 RATE_LIMITED with Retry-After once the limit is exceeded', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'a@example.com', password: 'whatever' })

    await attempt().expect(401)
    await attempt().expect(401)
    const response = await attempt().expect(429)

    expect(response.body.code).toBe('RATE_LIMITED')
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0)
  })

  it('limits sign-up as well', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post('/api/v1/auth/sign-up')
        .send({ email: 'b@example.com', password: 'a-long-password' })

    const statuses = [
      (await attempt()).status,
      (await attempt()).status,
      (await attempt()).status,
    ]

    expect(statuses).toContain(429)
  })
})
