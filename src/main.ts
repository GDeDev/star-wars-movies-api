import { NestFactory } from '@nestjs/core'
import { ConfigService } from '@nestjs/config'
import { Logger } from '@nestjs/common'
import { AppModule } from './app.module'
import { configureApp, configureSwagger } from './bootstrap/configure-app'

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule)

  configureApp(app)
  configureSwagger(app)
  app.enableShutdownHooks()

  const port = app.get(ConfigService).getOrThrow<number>('PORT')
  await app.listen(port)
  new Logger('Bootstrap').log(`Listening on port ${port}`)
}

void bootstrap()
