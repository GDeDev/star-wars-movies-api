import { INestApplication, Logger } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { SyncStatus, SyncTrigger } from '@prisma/client'
import request from 'supertest'
import { AuthModule } from '../src/auth/auth.module'
import { configureApp } from '../src/bootstrap/configure-app'
import { AppException } from '../src/errors/app.exception'
import { ExternalMovie, UpsertResult } from '../src/movies/domain/movie'
import { MovieRepository } from '../src/movies/domain/movie.repository'
import { MoviesModule } from '../src/movies/movies.module'
import { StarWarsClient } from '../src/star-wars-sync/star-wars.client'
import { StarWarsSyncModule } from '../src/star-wars-sync/star-wars-sync.module'
import {
  SyncRun,
  SyncRunRepository,
} from '../src/star-wars-sync/sync-run.repository'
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

  async list({ page, limit }: { page: number; limit: number }) {
    const newestFirst = this.runs
      .map((run, index): SyncRun => ({
        id: String(index),
        trigger: run.trigger,
        status: run.status as SyncStatus,
        errorCode: run.errorCode ?? null,
        created: run.result?.created ?? 0,
        updated: run.result?.updated ?? 0,
        startedAt: new Date(Date.UTC(2026, 0, 1, 0, index)),
        finishedAt:
          run.status === 'RUNNING'
            ? null
            : new Date(Date.UTC(2026, 0, 1, 0, index, 30)),
      }))
      .reverse()

    return {
      total: newestFirst.length,
      items: newestFirst.slice((page - 1) * limit, page * limit),
    }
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

  describe('GET /api/v1/movies/sync/history', () => {
    const history = (token?: string, query = '') => {
      const test = http().get(`/api/v1/movies/sync/history${query}`)
      return token ? test.set('Authorization', `Bearer ${token}`) : test
    }

    it('answers 401 without a token and 403 to a regular user', async () => {
      await history().expect(401)
      await history(userToken).expect(403)
    })

    it('lists runs newest first with origin, status, dates and counts', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation()
      await sync(adminToken).expect(200)
      client.behavior = async () => {
        throw new AppException('EXTERNAL_TIMEOUT')
      }
      await sync(adminToken).expect(504)
      await runs.start('CRON')

      const response = await history(adminToken).expect(200)

      expect(response.body.data).toEqual([
        expect.objectContaining({
          trigger: 'CRON',
          status: 'RUNNING',
          finishedAt: null,
        }),
        expect.objectContaining({
          trigger: 'MANUAL',
          status: 'FAILED',
          errorCode: 'EXTERNAL_TIMEOUT',
        }),
        {
          id: expect.any(String),
          trigger: 'MANUAL',
          status: 'COMPLETED',
          errorCode: null,
          created: 0,
          updated: 3,
          startedAt: expect.any(String),
          finishedAt: expect.any(String),
        },
      ])
      expect(response.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 3,
        totalPages: 1,
      })
    })

    it('paginates the history', async () => {
      for (let i = 0; i < 3; i++) await runs.start('CRON')

      const response = await history(adminToken, '?page=2&limit=2').expect(200)

      expect(response.body.data).toHaveLength(1)
      expect(response.body.meta).toMatchObject({ page: 2, limit: 2, total: 3 })
      expect(response.body.meta.totalPages).toBe(2)
    })

    it.each(['page=0', 'limit=101', 'limit=abc', 'unknown=1'])(
      'rejects the query %s with 400 VALIDATION_FAILED',
      async (query) => {
        const response = await history(adminToken, `?${query}`).expect(400)

        expect(response.body.code).toBe('VALIDATION_FAILED')
      },
    )
  })
})
