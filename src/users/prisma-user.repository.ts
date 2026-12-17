import { Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { AppException } from '../errors/app.exception'
import { PrismaService } from '../prisma/prisma.service'
import { NewUser, User, UserRepository } from './user.repository'

const UNIQUE_CONSTRAINT_VIOLATION = 'P2002'

@Injectable()
export class PrismaUserRepository extends UserRepository {
  constructor(private readonly prisma: PrismaService) {
    super()
  }

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } })
  }

  async create(user: NewUser): Promise<User> {
    try {
      return await this.prisma.user.create({ data: user })
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_CONSTRAINT_VIOLATION
      ) {
        throw new AppException('EMAIL_ALREADY_EXISTS')
      }
      throw error
    }
  }
}
