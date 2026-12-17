import { ConfigService } from '@nestjs/config'
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs'
import { JwtService } from '@nestjs/jwt'
import { AppException } from '../../errors/app.exception'
import { UserRepository } from '../../users/user.repository'
import { PasswordHasher } from '../password-hasher'
import { JwtPayload } from '../jwt.strategy'
import { LoginCommand } from './login.command'

export interface AccessToken {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
}

@CommandHandler(LoginCommand)
export class LoginHandler implements ICommandHandler<
  LoginCommand,
  AccessToken
> {
  private dummyHash?: Promise<string>

  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async execute({ email, password }: LoginCommand): Promise<AccessToken> {
    const user = await this.users.findByEmail(email)
    const passwordHash = user?.passwordHash ?? (await this.getDummyHash())
    const matches = await this.hasher.compare(password, passwordHash)

    if (!user || !matches) {
      throw new AppException('INVALID_CREDENTIALS')
    }

    const payload: JwtPayload = { sub: user.id, role: user.role }

    return {
      accessToken: await this.jwt.signAsync(payload),
      tokenType: 'Bearer',
      expiresIn: this.config.getOrThrow<number>('JWT_EXPIRES_IN_SECONDS'),
    }
  }

  /** Spends the same hashing time when the email is unknown, so timing does not reveal which emails exist. */
  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hasher.hash('timing-equalizer')
    return this.dummyHash
  }
}
