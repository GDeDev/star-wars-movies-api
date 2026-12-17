import { INestApplication, VersioningType } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { AllExceptionsFilter } from '../errors/all-exceptions.filter'
import { traceIdMiddleware } from '../errors/trace-id.middleware'
import { createValidationPipe } from './validation.pipe'

export const API_PREFIX = 'api'
export const DEFAULT_API_VERSION = '1'

export function configureApp(app: INestApplication): void {
  app.use(traceIdMiddleware)
  app.setGlobalPrefix(API_PREFIX)
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: DEFAULT_API_VERSION,
  })
  app.useGlobalPipes(createValidationPipe())
  app.useGlobalFilters(new AllExceptionsFilter())
}

export function configureSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Star Wars Movies API')
    .setDescription('API REST para gestionar películas de Star Wars.')
    .setVersion('1.0')
    .addBearerAuth()
    .build()

  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, config))
}
