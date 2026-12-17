import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Role } from '@prisma/client'
import { AppException } from '../errors/app.exception'
import { UserRepository } from '../users/user.repository'
import { PasswordHasher } from './password-hasher'

@Injectable()
export class AdminSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminSeeder.name)

  constructor(
    private readonly config: ConfigService,
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const email = this.config.get<string>('ADMIN_EMAIL')?.trim().toLowerCase()
    const password = this.config.get<string>('ADMIN_PASSWORD')
    if (!email || !password) return

    if (await this.users.findByEmail(email)) return

    try {
      await this.users.create({
        email,
        passwordHash: await this.hasher.hash(password),
        role: Role.ADMIN,
      })
      this.logger.log('Initial admin user created')
    } catch (error) {
      const lostRace =
        error instanceof AppException && error.code === 'EMAIL_ALREADY_EXISTS'
      if (!lostRace) throw error
    }
  }
}
