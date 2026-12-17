import { Controller, Get, INestApplication, Post } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { AuthModule } from '../src/auth/auth.module'
import { configureApp, configureSwagger } from '../src/bootstrap/configure-app'
import { HardeningOptions } from '../src/bootstrap/http-hardening'
import { HealthModule } from '../src/health/health.module'
import { PrismaModule } from '../src/prisma/prisma.module'
import { PrismaService } from '../src/prisma/prisma.service'
import { SecurityModule } from '../src/security/security.module'
import { UserRepository } from '../src/users/user.repository'
import { InMemoryUserRepository } from './support/in-memory-repositories'

@Controller('echo')
class EchoController {
  @Get()
  read() {
    return { ok: true }
  }

  @Post()
  write() {
    return { ok: true }
  }
}

const baseConfig = {
  JWT_SECRET: 's'.repeat(32),
  JWT_EXPIRES_IN_SECONDS: 3600,
  AUTH_RATE_LIMIT: 1000,
  AUTH_RATE_WINDOW_SECONDS: 60,
  RATE_LIMIT: 1000,
  RATE_WINDOW_SECONDS: 60,
}

async function createApp(
  config: Record<string, unknown> = {},
  hardening: HardeningOptions = {},
  databaseUp = true,
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ ...baseConfig, ...config })],
      }),
      PrismaModule,
      SecurityModule,
      AuthModule,
      HealthModule,
    ],
    controllers: [EchoController],
  })
    .overrideProvider(UserRepository)
    .useValue(new InMemoryUserRepository())
    .overrideProvider(PrismaService)
    .useValue({
      $queryRaw: databaseUp
        ? jest.fn().mockResolvedValue([{ '?column?': 1 }])
        : jest
            .fn()
            .mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5')),
    })
    .compile()

  const app = moduleRef.createNestApplication()
  configureApp(app, hardening)
  configureSwagger(app)
  await app.init()
  return app
}

describe('Security headers', () => {
  let app: INestApplication

  beforeAll(async () => {
    app = await createApp()
  })

  afterAll(() => app.close())

  it('sets Helmet headers on API responses', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/echo')
      .expect(401)

    expect(response.headers['x-content-type-options']).toBe('nosniff')
    expect(response.headers['content-security-policy']).toContain(
      "default-src 'self'",
    )
    expect(response.headers['x-powered-by']).toBeUndefined()
  })

  it('allows the inline scripts Swagger UI needs only under /docs', async () => {
    const docs = await request(app.getHttpServer()).get('/docs').redirects(1)
    const api = await request(app.getHttpServer()).get('/api/v1/echo')

    expect(docs.headers['content-security-policy']).toContain(
      "script-src 'self' 'unsafe-inline'",
    )
    expect(api.headers['content-security-policy']).not.toContain(
      "'unsafe-inline'; ",
    )
    expect(api.headers['content-security-policy']).toContain(
      "script-src 'self';",
    )
  })
})

describe('Request body limit', () => {
  let app: INestApplication

  beforeAll(async () => {
    app = await createApp({}, { bodyLimit: '1kb' })
  })

  afterAll(() => app.close())

  it('answers 413 PAYLOAD_TOO_LARGE when the body exceeds the limit', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'a@example.com', password: 'x'.repeat(2000) })
      .expect(413)

    expect(response.body).toEqual({
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'The request body exceeds the allowed size.',
      traceId: expect.any(String),
    })
  })

  it('still accepts a body under the limit', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'a@example.com', password: 'short-one' })
      .expect(401)
  })
})

describe('CORS', () => {
  it('is off unless origins are configured', async () => {
    const app = await createApp()

    const response = await request(app.getHttpServer())
      .options('/api/v1/echo')
      .set('Origin', 'https://app.example.com')
      .set('Access-Control-Request-Method', 'GET')

    expect(response.headers['access-control-allow-origin']).toBeUndefined()
    await app.close()
  })

  it('allows only the configured origins', async () => {
    const app = await createApp(
      {},
      { corsOrigins: ['https://app.example.com'] },
    )
    const preflight = (origin: string) =>
      request(app.getHttpServer())
        .options('/api/v1/echo')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'GET')

    const allowed = await preflight('https://app.example.com')
    const denied = await preflight('https://evil.example.com')

    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://app.example.com',
    )
    expect(denied.headers['access-control-allow-origin']).toBeUndefined()
    await app.close()
  })
})

describe('Global rate limit', () => {
  let app: INestApplication

  beforeAll(async () => {
    app = await createApp({ RATE_LIMIT: 3 })
  })

  afterAll(() => app.close())

  it('answers 429 RATE_LIMITED with Retry-After once the limit is exceeded, before authentication', async () => {
    const attempt = () => request(app.getHttpServer()).get('/api/v1/echo')

    await attempt().expect(401)
    await attempt().expect(401)
    await attempt().expect(401)
    const response = await attempt().expect(429)

    expect(response.body).toEqual({
      statusCode: 429,
      code: 'RATE_LIMITED',
      message: 'Too many requests. Retry later.',
      traceId: expect.any(String),
    })
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0)
  })

  it('does not rate limit the health check', async () => {
    for (let i = 0; i < 6; i++) {
      await request(app.getHttpServer()).get('/health').expect(200)
    }
  })
})

describe('GET /health', () => {
  it('reports the app and the database as up without authentication', async () => {
    const app = await createApp()

    const response = await request(app.getHttpServer())
      .get('/health')
      .expect(200)

    expect(response.body).toMatchObject({
      status: 'ok',
      info: { database: { status: 'up' } },
    })
    await app.close()
  })

  it('is not served under the versioned prefix', async () => {
    const app = await createApp()

    await request(app.getHttpServer()).get('/api/v1/health').expect(404)
    await app.close()
  })

  it('answers 503 SERVICE_UNAVAILABLE without leaking details when the database is down', async () => {
    const app = await createApp({}, {}, false)

    const response = await request(app.getHttpServer())
      .get('/health')
      .expect(503)

    expect(response.body).toEqual({
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'The service is not ready to handle requests.',
      traceId: expect.any(String),
    })
    expect(JSON.stringify(response.body)).not.toContain('10.0.0.5')
    await app.close()
  })
})
