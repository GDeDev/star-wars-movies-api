import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { Role } from '@prisma/client'
import { Request } from 'express'
import { AppException } from '../errors/app.exception'
import { AuthenticatedUser, IS_PUBLIC_KEY, ROLES_KEY } from './decorators'

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()]

    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true
    }

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      targets,
    )
    if (!roles || roles.length === 0) {
      return true
    }

    const { user } = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>()
    if (!user) {
      throw new AppException('UNAUTHORIZED')
    }
    if (!roles.includes(user.role)) {
      throw new AppException('FORBIDDEN')
    }
    return true
  }
}
