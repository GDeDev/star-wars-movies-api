import { INestApplication, Logger } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { SyncTrigger } from '@prisma/client'
import request from 'supertest'
import { AuthModule } from '../src/auth/auth.module'
import { configureApp } from '../src/bootstrap/configure-app'
import { AppException } from '../src/errors/app.exception'
import { ExternalMovie, UpsertResult } from '../src/movies/domain/movie'
import { MovieRepository } from '../src/movies/domain/movie.repository'
import { MoviesModule } from '../src/movies/movies.module'
import { StarWarsClient } from '../src/star-wars-sync/star-wars.client'
import { StarWarsSyncModule } from '../src/star-wars-sync/star-wars-sync.module'
import { SyncRunRepository } from '../src/star-wars-sync/sync-run.repository'
import { UserRepository } from '../src/users/user.repository'
import {
  InMemoryMovieRepository,
  InMemoryUserRepository,
} from './support/in-memory-repositories'

const ADMIN = { email: 'admin@example.com', password: 'admin-password' }
const USER = { email: 'regular@example.com', password: 'a-long-password' }

const films: ExternalMovie[] = [4, 5, 6].map((episodeId) => ({
  externalId: `https://swapi.test/api/films/${episodeId}/`,
  title: `Episode ${episodeId}`,
  episodeId,
  openingCrawl: 'crawl',
  director: 'George Lucas',
  producer: 'Gary Kurtz',
  releaseDate: new Date('1977-05-25'),
}))

class StubStarWarsClient extends StarWarsClient {
  calls = 0
  behavior: () => Promise<ExternalMovie[]> = async () => films

  fetchFilms(): Promise<ExternalMovie[]> {
    this.calls++
    return this.behavior()
  }
}

class RecordingSyncRuns extends SyncRunRepository {
  runs: {
    trigger: SyncTrigger
    status: string
    errorCode?: string
    result?: UpsertResult
  }[] = []

  async start(trigger: SyncTrigger) {
    this.runs.push({ trigger, status: 'RUNNING' })
    return { id: String(this.runs.length - 1) }
  }

  async complete(id: string, result: UpsertResult) {
    Object.assign(this.runs[Number(id)], { status: 'COMPLETED', result })
  }

  async fail(id: string, errorCode: string) {
    Object.assign(this.runs[Number(id)], { status: 'FAILED', errorCode })
  }
}

describe('POST /api/v1/movies/sync (HTTP)', () => {
  let app: INestApplication
  let userToken: string
  let adminToken: string
  const client = new StubStarWarsClient()
  const runs = new RecordingSyncRuns()

  const http = () => request(app.getHttpServer())
  const sync = (token?: string) => {
    const test = http().post('/api/v1/movies/sync')
    return token ? test.set('Authorization', `Bearer ${token}`) : test
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              JWT_SECRET: 's'.repeat(32),
              JWT_EXPIRES_IN_SECONDS: 3600,
              AUTH_RATE_LIMIT: 1000,
              AUTH_RATE_WINDOW_SECONDS: 60,
              ADMIN_EMAIL: ADMIN.email,
              ADMIN_PASSWORD: ADMIN.password,
              SWAPI_BASE_URL: 'https://swapi.test/api',
              SWAPI_TIMEOUT_MS: 1000,
              SYNC_CRON: '',
            }),
          ],
        }),
        AuthModule,
        MoviesModule,
        StarWarsSyncModule,
      ],
    })
      .overrideProvider(UserRepository)
      .useValue(new InMemoryUserRepository())
      .overrideProvider(MovieRepository)
      .useValue(new InMemoryMovieRepository())
      .overrideProvider(StarWarsClient)
      .useValue(client)
      .overrideProvider(SyncRunRepository)
      .useValue(runs)
      .compile()

    app = moduleRef.createNestApplication()
    configureApp(app)
    await app.init()

    await http().post('/api/v1/auth/sign-up').send(USER)
    const login = async (credentials: typeof USER) =>
      (await http().post('/api/v1/auth/login').send(credentials)).body
        .accessToken as string
    userToken = await login(USER)
    adminToken = await login(ADMIN)
  })

  beforeEach(() => {
    client.calls = 0
    client.behavior = async () => films
    runs.runs = []
  })

  afterAll(() => app.close())

  describe('permissions', () => {
    it('answers 401 without a token', async () => {
      await sync().expect(401)
    })

    it('answers 403 to a regular user', async () => {
      await sync(userToken).expect(403)
      expect(client.calls).toBe(0)
    })
  })

  describe('synchronization', () => {
    it('is idempotent: the second run creates nothing and leaves no duplicates', async () => {
      const first = await sync(adminToken).expect(200)
      const second = await sync(adminToken).expect(200)
      const list = await http().get('/api/v1/movies?limit=100')

      expect(first.body).toEqual({ created: 3, updated: 0 })
      expect(second.body).toEqual({ created: 0, updated: 3 })
      expect(list.body.meta.total).toBe(3)
    })

    it('records each manual run as completed with its counts', async () => {
      await sync(adminToken).expect(200)

      expect(runs.runs).toEqual([
        {
          trigger: 'MANUAL',
          status: 'COMPLETED',
          result: { created: 0, updated: 3 },
        },
      ])
    })

    it('answers 409 SYNC_ALREADY_RUNNING while another sync is in progress', async () => {
      let finish!: () => void
      client.behavior = () =>
        new Promise((resolve) => {
          finish = () => resolve(films)
        })

      const running = sync(adminToken).then((response) => response)
      while (client.calls === 0) await new Promise((r) => setTimeout(r, 5))

      const rejected = await sync(adminToken).expect(409)
      finish()
      await running

      expect(rejected.body.code).toBe('SYNC_ALREADY_RUNNING')
      expect(runs.runs).toHaveLength(1)
    })

    it('accepts a new sync once the previous one finished', async () => {
      await sync(adminToken).expect(200)
      await sync(adminToken).expect(200)
    })
  })

  describe('failures of the Star Wars API', () => {
    beforeEach(() => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation()
    })

    afterEach(() => jest.restoreAllMocks())

    it.each([
      ['EXTERNAL_BAD_RESPONSE', 502],
      ['EXTERNAL_UNAVAILABLE', 503],
      ['EXTERNAL_TIMEOUT', 504],
    ] as const)(
      'answers %s with %i and a generic body',
      async (code, status) => {
        client.behavior = async () => {
          throw new AppException(
            code,
            'connect ECONNREFUSED swapi.internal:443',
          )
        }

        const response = await sync(adminToken).expect(status)

        expect(response.body).toEqual({
          statusCode: status,
          code,
          message: expect.not.stringContaining('swapi.internal'),
          traceId: expect.any(String),
        })
        expect(runs.runs).toEqual([
          { trigger: 'MANUAL', status: 'FAILED', errorCode: code },
        ])
      },
    )

    it('can sync again after a failure', async () => {
      client.behavior = async () => {
        throw new AppException('EXTERNAL_TIMEOUT')
      }
      await sync(adminToken).expect(504)

      client.behavior = async () => films
      await sync(adminToken).expect(200)
    })
  })
})
