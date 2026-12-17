import { CommandHandler, ICommandHandler } from '@nestjs/cqrs'
import { Role } from '@prisma/client'
import { UserRepository } from '../../users/user.repository'
import { PasswordHasher } from '../password-hasher'
import { SignUpCommand } from './sign-up.command'

export interface RegisteredUser {
  id: string
  email: string
  role: Role
  createdAt: Date
}

@CommandHandler(SignUpCommand)
export class SignUpHandler implements ICommandHandler<
  SignUpCommand,
  RegisteredUser
> {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async execute({ email, password }: SignUpCommand): Promise<RegisteredUser> {
    const user = await this.users.create({
      email,
      passwordHash: await this.hasher.hash(password),
      role: Role.USER,
    })

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    }
  }
}
