import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { validateEnv } from './config/env.validation'
import { AuthModule } from './auth/auth.module'
import { ErrorsModule } from './errors/errors.module'
import { MoviesModule } from './movies/movies.module'
import { PrismaModule } from './prisma/prisma.module'
import { StarWarsSyncModule } from './star-wars-sync/star-wars-sync.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    AuthModule,
    MoviesModule,
    StarWarsSyncModule,
    ErrorsModule,
  ],
})
export class AppModule {}
