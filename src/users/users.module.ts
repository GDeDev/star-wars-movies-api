import { Module } from '@nestjs/common'
import { PrismaUserRepository } from './prisma-user.repository'
import { UserRepository } from './user.repository'

@Module({
  providers: [{ provide: UserRepository, useClass: PrismaUserRepository }],
  exports: [UserRepository],
})
export class UsersModule {}
