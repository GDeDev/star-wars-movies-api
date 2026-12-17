import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { validateEnv } from './config/env.validation'
import { AuthModule } from './auth/auth.module'
import { ErrorsModule } from './errors/errors.module'
import { HealthModule } from './health/health.module'
import { MoviesModule } from './movies/movies.module'
import { PrismaModule } from './prisma/prisma.module'
import { SecurityModule } from './security/security.module'
import { StarWarsSyncModule } from './star-wars-sync/star-wars-sync.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    SecurityModule,
    AuthModule,
    MoviesModule,
    StarWarsSyncModule,
    HealthModule,
    ErrorsModule,
  ],
})
export class AppModule {}
