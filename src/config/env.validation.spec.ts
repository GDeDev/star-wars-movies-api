import 'reflect-metadata'
import { NodeEnv, validateEnv } from './env.validation'

const validConfig = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
}

describe('validateEnv', () => {
  it('applies defaults for optional settings', () => {
    const env = validateEnv(validConfig)

    expect(env.NODE_ENV).toBe(NodeEnv.Development)
    expect(env.PORT).toBe(3000)
    expect(env.JWT_EXPIRES_IN_SECONDS).toBe(3600)
    expect(env.AUTH_RATE_LIMIT).toBe(5)
    expect(env.AUTH_RATE_WINDOW_SECONDS).toBe(60)
    expect(env.SWAPI_BASE_URL).toBe('https://swapi.dev/api')
    expect(env.SWAPI_TIMEOUT_MS).toBe(5000)
    expect(env.SYNC_CRON).toBe('0 3 * * *')
  })

  it('applies defaults for the global rate limit, body limit and CORS', () => {
    const env = validateEnv(validConfig)

    expect(env.RATE_LIMIT).toBe(100)
    expect(env.RATE_WINDOW_SECONDS).toBe(60)
    expect(env.BODY_LIMIT).toBe('100kb')
    expect(env.CORS_ORIGINS).toBeUndefined()
  })

  it('treats an empty CORS_ORIGINS as not configured', () => {
    const env = validateEnv({ ...validConfig, CORS_ORIGINS: '' })

    expect(env.CORS_ORIGINS).toBeUndefined()
  })

  it.each(['100', 'big', '10gb', '-1kb'])(
    'fails when BODY_LIMIT is %s',
    (value) => {
      expect(() => validateEnv({ ...validConfig, BODY_LIMIT: value })).toThrow(
        'BODY_LIMIT',
      )
    },
  )

  it('lets an empty SYNC_CRON disable the scheduled sync', () => {
    expect(validateEnv({ ...validConfig, SYNC_CRON: '' }).SYNC_CRON).toBe('')
  })

  it('fails when SWAPI_BASE_URL is not an http(s) URL', () => {
    expect(() =>
      validateEnv({ ...validConfig, SWAPI_BASE_URL: 'ftp://swapi.dev' }),
    ).toThrow('SWAPI_BASE_URL')
  })

  it('fails when SWAPI_TIMEOUT_MS is too small', () => {
    expect(() =>
      validateEnv({ ...validConfig, SWAPI_TIMEOUT_MS: '5' }),
    ).toThrow('SWAPI_TIMEOUT_MS')
  })

  it('converts PORT from string to number', () => {
    const env = validateEnv({ ...validConfig, PORT: '8080' })

    expect(env.PORT).toBe(8080)
  })

  it('fails when DATABASE_URL is missing', () => {
    expect(() => validateEnv({ ...validConfig, DATABASE_URL: '' })).toThrow(
      'DATABASE_URL',
    )
  })

  it('fails when NODE_ENV is not a known value', () => {
    expect(() => validateEnv({ ...validConfig, NODE_ENV: 'staging' })).toThrow(
      'NODE_ENV',
    )
  })

  it('fails when PORT is out of range', () => {
    expect(() => validateEnv({ ...validConfig, PORT: '70000' })).toThrow('PORT')
  })

  it('fails when JWT_SECRET is missing or shorter than 32 characters', () => {
    expect(() =>
      validateEnv({ DATABASE_URL: validConfig.DATABASE_URL }),
    ).toThrow('JWT_SECRET')
    expect(() => validateEnv({ ...validConfig, JWT_SECRET: 'short' })).toThrow(
      'JWT_SECRET',
    )
  })

  describe('admin seed', () => {
    it('accepts a valid email and password pair', () => {
      const env = validateEnv({
        ...validConfig,
        ADMIN_EMAIL: 'admin@example.com',
        ADMIN_PASSWORD: 'longenough',
      })

      expect(env.ADMIN_EMAIL).toBe('admin@example.com')
    })

    it('treats empty values as not configured', () => {
      const env = validateEnv({
        ...validConfig,
        ADMIN_EMAIL: '',
        ADMIN_PASSWORD: '',
      })

      expect(env.ADMIN_EMAIL).toBeUndefined()
      expect(env.ADMIN_PASSWORD).toBeUndefined()
    })

    it('fails when only one of email and password is set', () => {
      expect(() =>
        validateEnv({ ...validConfig, ADMIN_EMAIL: 'admin@example.com' }),
      ).toThrow('must be set together')
    })

    it('fails when the admin password is too short', () => {
      expect(() =>
        validateEnv({
          ...validConfig,
          ADMIN_EMAIL: 'admin@example.com',
          ADMIN_PASSWORD: 'short',
        }),
      ).toThrow('ADMIN_PASSWORD')
    })
  })
})
