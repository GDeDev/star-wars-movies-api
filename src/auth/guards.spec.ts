import { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { Role } from '@prisma/client'
import { IS_PUBLIC_KEY, ROLES_KEY } from './decorators'
import { JwtAuthGuard } from './jwt-auth.guard'
import { RolesGuard } from './roles.guard'

function contextFor(user?: { id: string; role: Role }): ExecutionContext {
  return {
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext
}

function reflectorWith(metadata: Record<string, unknown>): Reflector {
  return {
    getAllAndOverride: (key: string) => metadata[key],
  } as unknown as Reflector
}

describe('RolesGuard', () => {
  it('allows any request when the route requires no role', () => {
    const guard = new RolesGuard(reflectorWith({}))

    expect(guard.canActivate(contextFor())).toBe(true)
  })

  it('allows a public route even if it requires a role', () => {
    const guard = new RolesGuard(
      reflectorWith({ [IS_PUBLIC_KEY]: true, [ROLES_KEY]: [Role.ADMIN] }),
    )

    expect(guard.canActivate(contextFor())).toBe(true)
  })

  it('allows a user whose role is in the required list', () => {
    const guard = new RolesGuard(reflectorWith({ [ROLES_KEY]: [Role.ADMIN] }))

    expect(guard.canActivate(contextFor({ id: '1', role: Role.ADMIN }))).toBe(
      true,
    )
  })

  it('answers 403 FORBIDDEN when the role is not allowed', () => {
    const guard = new RolesGuard(reflectorWith({ [ROLES_KEY]: [Role.ADMIN] }))

    expect(() =>
      guard.canActivate(contextFor({ id: '1', role: Role.USER })),
    ).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }))
  })

  it('answers 401 UNAUTHORIZED when there is no authenticated user', () => {
    const guard = new RolesGuard(reflectorWith({ [ROLES_KEY]: [Role.USER] }))

    expect(() => guard.canActivate(contextFor())).toThrow(
      expect.objectContaining({ code: 'UNAUTHORIZED' }),
    )
  })
})

describe('JwtAuthGuard', () => {
  it('skips authentication on public routes', () => {
    const guard = new JwtAuthGuard(reflectorWith({ [IS_PUBLIC_KEY]: true }))

    expect(guard.canActivate(contextFor())).toBe(true)
  })

  it.each([
    ['an authentication error', new Error('jwt malformed'), false],
    ['a missing user', null, false],
  ])('answers 401 UNAUTHORIZED on %s', (_label, error, user) => {
    const guard = new JwtAuthGuard(reflectorWith({}))

    expect(() => guard.handleRequest(error, user)).toThrow(
      expect.objectContaining({ code: 'UNAUTHORIZED' }),
    )
  })

  it('returns the authenticated user', () => {
    const guard = new JwtAuthGuard(reflectorWith({}))
    const user = { id: '1', role: Role.USER }

    expect(guard.handleRequest(null, user)).toBe(user)
  })
})
