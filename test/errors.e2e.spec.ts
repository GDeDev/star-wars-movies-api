import {
  Body,
  Controller,
  Get,
  INestApplication,
  Logger,
  Post,
} from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { IsEmail } from 'class-validator'
import request from 'supertest'
import { configureApp } from '../src/bootstrap/configure-app'
import { ERROR_CODES } from '../src/errors/error-codes'
import { ErrorsModule } from '../src/errors/errors.module'

class SampleDto {
  @IsEmail()
  email!: string
}

@Controller('sample')
class SampleController {
  @Post()
  create(@Body() dto: SampleDto) {
    return dto
  }

  @Get('boom')
  boom(): never {
    throw new Error('connect ECONNREFUSED 10.0.0.5:5432')
  }
}

describe('API bootstrap', () => {
  let app: INestApplication

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ErrorsModule],
      controllers: [SampleController],
    }).compile()

    app = moduleRef.createNestApplication()
    configureApp(app)
    await app.init()
  })

  afterAll(() => app.close())

  describe('GET /api/v1/errors', () => {
    it('lists every code from the single source of truth', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/errors')
        .expect(200)

      expect(response.body).toHaveLength(Object.keys(ERROR_CODES).length)
      expect(response.body).toContainEqual({
        code: 'VALIDATION_FAILED',
        statusCode: 400,
        description: ERROR_CODES.VALIDATION_FAILED.description,
      })
    })

    it('is not served outside the versioned prefix', async () => {
      await request(app.getHttpServer()).get('/errors').expect(404)
    })
  })

  describe('trace id', () => {
    it('echoes a valid incoming X-Trace-Id in the header and error body', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/missing')
        .set('X-Trace-Id', 'trace-abc-12345')
        .expect(404)

      expect(response.headers['x-trace-id']).toBe('trace-abc-12345')
      expect(response.body.traceId).toBe('trace-abc-12345')
    })

    it('generates one when the incoming id is invalid', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/errors')
        .set('X-Trace-Id', 'bad id!')
        .expect(200)

      expect(response.headers['x-trace-id']).toMatch(/^[0-9a-f-]{36}$/)
    })
  })

  describe('uniform error body', () => {
    it('returns VALIDATION_FAILED with field details', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/sample')
        .send({ email: 'nope', role: 'ADMIN' })
        .expect(400)

      expect(response.body).toEqual({
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: ERROR_CODES.VALIDATION_FAILED.description,
        details: expect.arrayContaining([
          expect.objectContaining({ field: 'email' }),
          expect.objectContaining({ field: 'role' }),
        ]),
        traceId: expect.any(String),
      })
    })

    it('returns a generic 500 without leaking internals', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation()

      const response = await request(app.getHttpServer())
        .get('/api/v1/sample/boom')
        .expect(500)

      expect(response.body).toEqual({
        statusCode: 500,
        code: 'INTERNAL_ERROR',
        message: ERROR_CODES.INTERNAL_ERROR.description,
        traceId: expect.any(String),
      })
    })

    it('returns 404 NOT_FOUND for unknown routes', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/missing')
        .expect(404)

      expect(response.body.code).toBe('NOT_FOUND')
    })
  })
})
