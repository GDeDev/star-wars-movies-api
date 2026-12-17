import { INestApplication, VersioningType } from '@nestjs/common'
import { NestExpressApplication } from '@nestjs/platform-express'
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger'
import { AllExceptionsFilter } from '../errors/all-exceptions.filter'
import { traceIdMiddleware } from '../errors/trace-id.middleware'
import { applyHardening, HardeningOptions } from './http-hardening'
import { createValidationPipe } from './validation.pipe'

export const API_PREFIX = 'api'
export const DEFAULT_API_VERSION = '1'
const UNVERSIONED_ROUTES = ['health']

export function configureApp(
  app: INestApplication,
  hardening: HardeningOptions = {},
): void {
  app.use(traceIdMiddleware)
  applyHardening(app as NestExpressApplication, hardening)
  app.setGlobalPrefix(API_PREFIX, { exclude: UNVERSIONED_ROUTES })
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: DEFAULT_API_VERSION,
  })
  app.useGlobalPipes(createValidationPipe())
  app.useGlobalFilters(new AllExceptionsFilter())
}

export function buildSwaggerConfig(): Omit<OpenAPIObject, 'paths'> {
  return new DocumentBuilder()
    .setTitle('Star Wars Movies API')
    .setDescription('API REST para gestionar películas de Star Wars.')
    .setVersion('1.0')
    .addBearerAuth()
    .build()
}

export function configureSwagger(app: INestApplication): void {
  SwaggerModule.setup(
    'docs',
    app,
    SwaggerModule.createDocument(app, buildSwaggerConfig()),
  )
}
