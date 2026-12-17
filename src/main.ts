import { Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'
import { configureApp, configureSwagger } from './bootstrap/configure-app'
import { parseOrigins } from './bootstrap/http-hardening'

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule)
  const config = app.get(ConfigService)

  configureApp(app, {
    bodyLimit: config.getOrThrow<string>('BODY_LIMIT'),
    corsOrigins: parseOrigins(config.get<string>('CORS_ORIGINS')),
  })
  configureSwagger(app)
  app.enableShutdownHooks()

  const port = config.getOrThrow<number>('PORT')
  await app.listen(port)
  new Logger('Bootstrap').log(`Listening on port ${port}`)
}

void bootstrap()
