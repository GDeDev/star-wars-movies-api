import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { validateEnv } from './config/env.validation'
import { AuthModule } from './auth/auth.module'
import { ErrorsModule } from './errors/errors.module'
import { MoviesModule } from './movies/movies.module'
import { PrismaModule } from './prisma/prisma.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    AuthModule,
    MoviesModule,
    ErrorsModule,
  ],
})
export class AppModule {}
