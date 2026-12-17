import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common'
import { CommandBus } from '@nestjs/cqrs'
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { ErrorResponseDto } from '../errors/error-response.dto'
import { AuthThrottlerGuard } from './auth-throttler.guard'
import { LoginCommand } from './commands/login.command'
import { AccessToken } from './commands/login.handler'
import { SignUpCommand } from './commands/sign-up.command'
import { RegisteredUser } from './commands/sign-up.handler'
import { Public } from './decorators'
import { AccessTokenDto, RegisteredUserDto } from './dto/auth-responses.dto'
import { LoginDto, SignUpDto } from './dto/credentials.dto'

@ApiTags('auth')
@ApiTooManyRequestsResponse({
  type: ErrorResponseDto,
  description:
    'RATE_LIMITED. Too many attempts from this IP; see the Retry-After header.',
})
@Public()
@UseGuards(AuthThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(private readonly commands: CommandBus) {}

  @Post('sign-up')
  @ApiOperation({
    summary: 'Register a new user',
    description:
      'Always creates a user with the USER role. The role cannot be chosen in the request.',
  })
  @ApiCreatedResponse({ type: RegisteredUserDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description:
      'VALIDATION_FAILED. Invalid email, short password or unknown field.',
  })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'EMAIL_ALREADY_EXISTS.',
  })
  signUp(@Body() dto: SignUpDto): Promise<RegisteredUser> {
    return this.commands.execute(new SignUpCommand(dto.email, dto.password))
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Log in and get an access token' })
  @ApiOkResponse({ type: AccessTokenDto })
  @ApiBadRequestResponse({
    type: ErrorResponseDto,
    description: 'VALIDATION_FAILED.',
  })
  @ApiUnauthorizedResponse({
    type: ErrorResponseDto,
    description:
      'INVALID_CREDENTIALS. The same response is returned whether the email exists or not.',
  })
  login(@Body() dto: LoginDto): Promise<AccessToken> {
    return this.commands.execute(new LoginCommand(dto.email, dto.password))
  }
}
