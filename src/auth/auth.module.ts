import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { CqrsModule } from '@nestjs/cqrs'
import { JwtModule } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { ThrottlerModule } from '@nestjs/throttler'
import { UsersModule } from '../users/users.module'
import { AdminSeeder } from './admin-seeder'
import { AuthController } from './auth.controller'
import { LoginHandler } from './commands/login.handler'
import { SignUpHandler } from './commands/sign-up.handler'
import { JwtAuthGuard } from './jwt-auth.guard'
import { JwtStrategy } from './jwt.strategy'
import { PasswordHasher } from './password-hasher'
import { RolesGuard } from './roles.guard'

@Module({
  imports: [
    CqrsModule,
    UsersModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          algorithm: 'HS256',
          expiresIn: config.getOrThrow<number>('JWT_EXPIRES_IN_SECONDS'),
        },
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          limit: config.getOrThrow<number>('AUTH_RATE_LIMIT'),
          ttl: config.getOrThrow<number>('AUTH_RATE_WINDOW_SECONDS') * 1000,
        },
      ],
    }),
  ],
  controllers: [AuthController],
  providers: [
    SignUpHandler,
    LoginHandler,
    JwtStrategy,
    PasswordHasher,
    AdminSeeder,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
