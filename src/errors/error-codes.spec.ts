import { ERROR_CODES, errorCodeForStatus } from './error-codes'

describe('errorCodeForStatus', () => {
  it.each([
    [400, 'BAD_REQUEST'],
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [413, 'PAYLOAD_TOO_LARGE'],
    [429, 'RATE_LIMITED'],
    [503, 'SERVICE_UNAVAILABLE'],
    [500, 'INTERNAL_ERROR'],
  ])('maps status %i to %s', (status, code) => {
    expect(errorCodeForStatus(status)).toBe(code)
  })

  it('falls back to BAD_REQUEST for unmapped 4xx statuses', () => {
    expect(errorCodeForStatus(418)).toBe('BAD_REQUEST')
  })

  it('falls back to INTERNAL_ERROR for unmapped 5xx statuses', () => {
    expect(errorCodeForStatus(502)).toBe('INTERNAL_ERROR')
  })
})

describe('ERROR_CODES', () => {
  it('describes every code', () => {
    for (const { description } of Object.values(ERROR_CODES)) {
      expect(description.length).toBeGreaterThan(0)
    }
  })
})
