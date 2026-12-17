import 'reflect-metadata'
import { NodeEnv, validateEnv } from './env.validation'

const validConfig = { DATABASE_URL: 'postgresql://user:pass@localhost:5432/db' }

describe('validateEnv', () => {
  it('applies defaults for NODE_ENV and PORT', () => {
    const env = validateEnv(validConfig)

    expect(env.NODE_ENV).toBe(NodeEnv.Development)
    expect(env.PORT).toBe(3000)
  })

  it('converts PORT from string to number', () => {
    const env = validateEnv({ ...validConfig, PORT: '8080' })

    expect(env.PORT).toBe(8080)
  })

  it('fails when DATABASE_URL is missing', () => {
    expect(() => validateEnv({})).toThrow('DATABASE_URL')
  })

  it('fails when NODE_ENV is not a known value', () => {
    expect(() => validateEnv({ ...validConfig, NODE_ENV: 'staging' })).toThrow(
      'NODE_ENV',
    )
  })

  it('fails when PORT is out of range', () => {
    expect(() => validateEnv({ ...validConfig, PORT: '70000' })).toThrow('PORT')
  })
})
