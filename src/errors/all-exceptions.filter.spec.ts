import {
  ArgumentsHost,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { AllExceptionsFilter } from './all-exceptions.filter'
import { AppException } from './app.exception'

function setup() {
  const json = jest.fn()
  const status = jest.fn().mockReturnValue({ json })
  const response = { status, getHeader: () => 'trace-1234' }
  const request = { method: 'GET', path: '/api/v1/things' }
  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost

  return { host, status, json }
}

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError('internal sql detail', {
    code,
    clientVersion: 'test',
  })
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter()
  let logError: jest.SpyInstance

  beforeEach(() => {
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation()
  })

  afterEach(() => jest.restoreAllMocks())

  it('renders an AppException with its code, message and details', () => {
    const { host, status, json } = setup()

    filter.catch(
      new AppException('VALIDATION_FAILED', 'Invalid body', [
        { field: 'email' },
      ]),
      host,
    )

    expect(status).toHaveBeenCalledWith(400)
    expect(json).toHaveBeenCalledWith({
      statusCode: 400,
      code: 'VALIDATION_FAILED',
      message: 'Invalid body',
      details: [{ field: 'email' }],
      traceId: 'trace-1234',
    })
  })

  it('omits details when there are none', () => {
    const { host, json } = setup()

    filter.catch(new AppException('CONFLICT'), host)

    expect(json.mock.calls[0][0]).not.toHaveProperty('details')
  })

  it('maps a Nest HttpException by status and keeps its message', () => {
    const { host, status, json } = setup()

    filter.catch(new NotFoundException('Cannot GET /nope'), host)

    expect(status).toHaveBeenCalledWith(404)
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'NOT_FOUND',
        message: 'Cannot GET /nope',
      }),
    )
  })

  it('translates the throttler 429 to RATE_LIMITED', () => {
    const { host, status, json } = setup()

    filter.catch(new AppException('RATE_LIMITED'), host)

    expect(status).toHaveBeenCalledWith(429)
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'RATE_LIMITED' }),
    )
  })

  it('translates a Prisma unique violation (P2002) to 409 CONFLICT', () => {
    const { host, status, json } = setup()

    filter.catch(prismaError('P2002'), host)

    expect(status).toHaveBeenCalledWith(409)
    expect(JSON.stringify(json.mock.calls[0][0])).not.toContain('sql')
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'CONFLICT' }),
    )
  })

  it('translates a Prisma record not found (P2025) to 404 NOT_FOUND', () => {
    const { host, status } = setup()

    filter.catch(prismaError('P2025'), host)

    expect(status).toHaveBeenCalledWith(404)
  })

  it('treats an unknown Prisma error as a generic 500', () => {
    const { host, status } = setup()

    filter.catch(prismaError('P1001'), host)

    expect(status).toHaveBeenCalledWith(500)
  })

  it('translates a client error raised outside Nest (body parser) by its status', () => {
    const { host, status, json } = setup()

    filter.catch({ status: 413, message: 'request entity too large' }, host)

    expect(status).toHaveBeenCalledWith(413)
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'PAYLOAD_TOO_LARGE' }),
    )
  })

  it('hides internal details of unexpected errors behind a generic 500', () => {
    const { host, status, json } = setup()

    filter.catch(new Error('connect ECONNREFUSED 10.0.0.5:5432'), host)

    expect(status).toHaveBeenCalledWith(500)
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
      traceId: 'trace-1234',
    })
  })

  it('does not leak the message of a 5xx HttpException', () => {
    const { host, json } = setup()

    filter.catch(new ServiceUnavailableException('upstream secret.host'), host)

    expect(JSON.stringify(json.mock.calls[0][0])).not.toContain('secret.host')
  })

  it('keeps the catalog message and drops details for a 5xx AppException', () => {
    const { host, status, json } = setup()

    filter.catch(
      new AppException(
        'EXTERNAL_UNAVAILABLE',
        'connect ECONNREFUSED 10.0.0.9',
        {
          host: 'swapi.internal',
        },
      ),
      host,
    )

    expect(status).toHaveBeenCalledWith(503)
    expect(json).toHaveBeenCalledWith({
      statusCode: 503,
      code: 'EXTERNAL_UNAVAILABLE',
      message: 'The Star Wars API is unavailable.',
      traceId: 'trace-1234',
    })
  })

  it('logs 5xx errors with the trace id and 4xx errors not at all', () => {
    filter.catch(new Error('boom'), setup().host)
    filter.catch(new NotFoundException(), setup().host)

    expect(logError).toHaveBeenCalledTimes(1)
    expect(logError.mock.calls[0][0]).toContain('traceId=trace-1234')
  })
})
