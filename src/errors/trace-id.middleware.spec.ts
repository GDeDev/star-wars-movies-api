import { Request, Response } from 'express'
import { TRACE_ID_HEADER, traceIdMiddleware } from './trace-id.middleware'

function run(incoming?: string) {
  const req = { header: () => incoming } as unknown as Request
  const setHeader = jest.fn()
  const res = { setHeader } as unknown as Response
  const next = jest.fn()

  traceIdMiddleware(req, res, next)

  return { setHeader, next }
}

describe('traceIdMiddleware', () => {
  it('accepts a valid incoming trace id', () => {
    const { setHeader, next } = run('abc-12345-xyz')

    expect(setHeader).toHaveBeenCalledWith(TRACE_ID_HEADER, 'abc-12345-xyz')
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('generates a trace id when none is sent', () => {
    const { setHeader } = run()

    expect(setHeader).toHaveBeenCalledWith(
      TRACE_ID_HEADER,
      expect.stringMatching(/^[0-9a-f-]{36}$/),
    )
  })

  it.each(['short', 'has spaces in it!', 'x'.repeat(65), 'a\r\nb-injected'])(
    'replaces the invalid incoming trace id %j',
    (invalid) => {
      const { setHeader } = run(invalid)

      expect(setHeader).toHaveBeenCalledWith(
        TRACE_ID_HEADER,
        expect.not.stringContaining(invalid),
      )
    },
  )
})
