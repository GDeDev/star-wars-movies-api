import { randomUUID } from 'node:crypto'
import { NextFunction, Request, Response } from 'express'

export const TRACE_ID_HEADER = 'X-Trace-Id'

const VALID_TRACE_ID = /^[A-Za-z0-9-]{8,64}$/

export function traceIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.header(TRACE_ID_HEADER)
  const traceId =
    incoming && VALID_TRACE_ID.test(incoming) ? incoming : randomUUID()

  res.setHeader(TRACE_ID_HEADER, traceId)
  next()
}
