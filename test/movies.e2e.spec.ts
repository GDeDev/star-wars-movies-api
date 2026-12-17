import { INestApplication } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { AuthModule } from '../src/auth/auth.module'
import { configureApp } from '../src/bootstrap/configure-app'
import { MovieRepository } from '../src/movies/domain/movie.repository'
import { MoviesModule } from '../src/movies/movies.module'
import { UserRepository } from '../src/users/user.repository'
import {
  InMemoryMovieRepository,
  InMemoryUserRepository,
} from './support/in-memory-repositories'

const ADMIN = { email: 'admin@example.com', password: 'admin-password' }
const USER = { email: 'regular@example.com', password: 'a-long-password' }
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'

const validMovie = {
  title: 'A New Hope',
  episodeId: 4,
  openingCrawl: 'It is a period of civil war...',
  director: 'George Lucas',
  producer: 'Gary Kurtz, Rick McCallum',
  releaseDate: '1977-05-25',
}

describe('Movies (HTTP)', () => {
  let app: INestApplication
  let userToken: string
  let adminToken: string
  let movieId: string

  const http = () => request(app.getHttpServer())
  const as = (token: string | undefined) => (token ? `Bearer ${token}` : '')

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
            }),
          ],
        }),
        AuthModule,
        MoviesModule,
      ],
    })
      .overrideProvider(UserRepository)
      .useValue(new InMemoryUserRepository())
      .overrideProvider(MovieRepository)
      .useValue(new InMemoryMovieRepository())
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

    const created = await http()
      .post('/api/v1/movies')
      .set('Authorization', as(adminToken))
      .send(validMovie)
    movieId = created.body.id
  })

  afterAll(() => app.close())

  describe('permission matrix', () => {
    type Case = {
      route: string
      send: (token?: string) => request.Test
      anonymous: number
      user: number
      admin: number
    }

    const withToken = (test: request.Test, token?: string) =>
      token ? test.set('Authorization', as(token)) : test

    const cases: Case[] = [
      {
        route: 'GET /movies',
        send: (token) => withToken(http().get('/api/v1/movies'), token),
        anonymous: 200,
        user: 200,
        admin: 200,
      },
      {
        route: 'GET /movies/:id',
        send: (token) =>
          withToken(http().get(`/api/v1/movies/${movieId}`), token),
        anonymous: 401,
        user: 200,
        admin: 403,
      },
      {
        route: 'POST /movies',
        send: (token) =>
          withToken(http().post('/api/v1/movies').send(validMovie), token),
        anonymous: 401,
        user: 403,
        admin: 201,
      },
      {
        route: 'PATCH /movies/:id',
        send: (token) =>
          withToken(
            http().patch(`/api/v1/movies/${movieId}`).send({ director: 'X' }),
            token,
          ),
        anonymous: 401,
        user: 403,
        admin: 200,
      },
      {
        route: 'DELETE /movies/:id',
        send: (token) =>
          withToken(http().delete(`/api/v1/movies/${UNKNOWN_ID}`), token),
        anonymous: 401,
        user: 403,
        admin: 404,
      },
    ]

    it.each(cases)('$route answers 401 to an anonymous caller', async (c) => {
      await c.send().expect(c.anonymous)
    })

    it.each(cases)('$route answers per role for a USER', async (c) => {
      await c.send(userToken).expect(c.user)
    })

    it.each(cases)('$route answers per role for an ADMIN', async (c) => {
      await c.send(adminToken).expect(c.admin)
    })
  })

  describe('GET /api/v1/movies', () => {
    beforeAll(async () => {
      for (const [title, episodeId, releaseDate] of [
        ['The Empire Strikes Back', 5, '1980-05-21'],
        ['Return of the Jedi', 6, '1983-05-25'],
        ['The Phantom Menace', 1, '1999-05-19'],
      ] as const) {
        await http()
          .post('/api/v1/movies')
          .set('Authorization', as(adminToken))
          .send({ ...validMovie, title, episodeId, releaseDate })
      }
    })

    it('paginates and reports metadata', async () => {
      const response = await http()
        .get('/api/v1/movies?page=2&limit=2')
        .expect(200)

      expect(response.body.data).toHaveLength(2)
      expect(response.body.meta).toMatchObject({
        page: 2,
        limit: 2,
        total: expect.any(Number),
      })
      expect(response.body.meta.totalPages).toBe(
        Math.ceil(response.body.meta.total / 2),
      )
    })

    it('searches by title ignoring case', async () => {
      const response = await http()
        .get('/api/v1/movies?search=JEDI')
        .expect(200)

      expect(response.body.data.map((m: { title: string }) => m.title)).toEqual(
        ['Return of the Jedi'],
      )
    })

    it('sorts by the requested field and order', async () => {
      const response = await http()
        .get('/api/v1/movies?sortBy=episodeId&order=desc')
        .expect(200)
      const episodes = response.body.data.map(
        (m: { episodeId: number }) => m.episodeId,
      )

      expect(episodes).toEqual([...episodes].sort((a, b) => b - a))
    })

    it.each([
      'page=0',
      'page=abc',
      'limit=0',
      'limit=101',
      'sortBy=password',
      'order=sideways',
      'unknown=1',
    ])('rejects the query %s with 400 VALIDATION_FAILED', async (query) => {
      const response = await http().get(`/api/v1/movies?${query}`).expect(400)

      expect(response.body.code).toBe('VALIDATION_FAILED')
    })
  })

  describe('GET /api/v1/movies/:id', () => {
    it('returns the movie to a USER', async () => {
      const response = await http()
        .get(`/api/v1/movies/${movieId}`)
        .set('Authorization', as(userToken))
        .expect(200)

      expect(response.body).toMatchObject({ id: movieId, title: 'A New Hope' })
    })

    it('answers 404 NOT_FOUND for an unknown id', async () => {
      const response = await http()
        .get(`/api/v1/movies/${UNKNOWN_ID}`)
        .set('Authorization', as(userToken))
        .expect(404)

      expect(response.body.code).toBe('NOT_FOUND')
    })

    it('answers 400 VALIDATION_FAILED for an id that is not a UUID', async () => {
      const response = await http()
        .get('/api/v1/movies/not-a-uuid')
        .set('Authorization', as(userToken))
        .expect(400)

      expect(response.body.code).toBe('VALIDATION_FAILED')
    })
  })

  describe('POST /api/v1/movies', () => {
    const create = (body: object) =>
      http()
        .post('/api/v1/movies')
        .set('Authorization', as(adminToken))
        .send(body)

    it('creates a movie without an external id', async () => {
      const response = await create(validMovie).expect(201)

      expect(response.body).toMatchObject({
        title: 'A New Hope',
        externalId: null,
        releaseDate: '1977-05-25T00:00:00.000Z',
      })
    })

    it.each([
      ['a missing title', { ...validMovie, title: undefined }],
      ['an empty title', { ...validMovie, title: '   ' }],
      ['a non numeric episode', { ...validMovie, episodeId: 'four' }],
      ['an episode below 1', { ...validMovie, episodeId: 0 }],
      ['an invalid release date', { ...validMovie, releaseDate: '1977-13-45' }],
      ['an external id from the client', { ...validMovie, externalId: 'x' }],
    ])('rejects %s with 400 VALIDATION_FAILED', async (_label, body) => {
      const response = await create(body).expect(400)

      expect(response.body.code).toBe('VALIDATION_FAILED')
    })
  })

  describe('PATCH /api/v1/movies/:id', () => {
    const patch = (id: string, body: object) =>
      http()
        .patch(`/api/v1/movies/${id}`)
        .set('Authorization', as(adminToken))
        .send(body)

    it('updates only the sent fields', async () => {
      const created = await http()
        .post('/api/v1/movies')
        .set('Authorization', as(adminToken))
        .send(validMovie)

      const response = await patch(created.body.id, {
        title: 'Star Wars: Episode IV',
        releaseDate: '1977-05-26',
      }).expect(200)

      expect(response.body).toMatchObject({
        title: 'Star Wars: Episode IV',
        director: 'George Lucas',
        releaseDate: '1977-05-26T00:00:00.000Z',
      })
    })

    it('answers 404 NOT_FOUND for an unknown id', async () => {
      await patch(UNKNOWN_ID, { title: 'x' }).expect(404)
    })

    it.each([
      ['an empty body', {}],
      ['an invalid field', { episodeId: -1 }],
      ['an unknown field', { externalId: 'x' }],
    ])('rejects %s with 400 VALIDATION_FAILED', async (_label, body) => {
      const response = await patch(movieId, body).expect(400)

      expect(response.body.code).toBe('VALIDATION_FAILED')
    })
  })

  describe('DELETE /api/v1/movies/:id', () => {
    it('deletes the movie and then answers 404', async () => {
      const created = await http()
        .post('/api/v1/movies')
        .set('Authorization', as(adminToken))
        .send(validMovie)
      const path = `/api/v1/movies/${created.body.id}`

      await http().delete(path).set('Authorization', as(adminToken)).expect(204)
      await http().delete(path).set('Authorization', as(adminToken)).expect(404)
    })
  })
})
