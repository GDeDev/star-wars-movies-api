import { NestExpressApplication } from '@nestjs/platform-express'
import { NextFunction, Request, Response } from 'express'
import helmet from 'helmet'

export const DEFAULT_BODY_LIMIT = '100kb'

export interface HardeningOptions {
  bodyLimit?: string
  corsOrigins?: string[]
}

const apiHeaders = helmet()

/** Swagger UI needs inline scripts and styles, so only /docs gets a looser CSP. */
const docsHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'script-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:', 'https:'],
    },
  },
})

function securityHeaders(req: Request, res: Response, next: NextFunction) {
  const isDocs = req.path === '/docs' || req.path.startsWith('/docs/')
  return (isDocs ? docsHeaders : apiHeaders)(req, res, next)
}

export function parseOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

export function applyHardening(
  app: NestExpressApplication,
  { bodyLimit = DEFAULT_BODY_LIMIT, corsOrigins = [] }: HardeningOptions,
): void {
  app.use(securityHeaders)
  app.useBodyParser('json', { limit: bodyLimit })
  app.useBodyParser('urlencoded', { limit: bodyLimit, extended: true })

  if (corsOrigins.length > 0) {
    app.enableCors({ origin: corsOrigins })
  }
}
