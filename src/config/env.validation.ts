import { plainToInstance, Transform } from 'class-transformer'
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsUrl,
  Matches,
  IsString,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator'

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

const emptyToUndefined = Transform(({ value }) =>
  value === '' ? undefined : value,
)

export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string

  @IsString()
  @MinLength(32)
  JWT_SECRET!: string

  @IsInt()
  @Min(1)
  JWT_EXPIRES_IN_SECONDS: number = 3600

  @IsInt()
  @Min(1)
  AUTH_RATE_LIMIT: number = 5

  @IsInt()
  @Min(1)
  AUTH_RATE_WINDOW_SECONDS: number = 60

  @IsInt()
  @Min(1)
  RATE_LIMIT: number = 100

  @IsInt()
  @Min(1)
  RATE_WINDOW_SECONDS: number = 60

  @Matches(/^\d+(b|kb|mb)$/i)
  BODY_LIMIT: string = '100kb'

  /** Comma separated list of allowed origins. CORS stays off when empty. */
  @emptyToUndefined
  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string

  @IsUrl({ require_tld: false, protocols: ['http', 'https'] })
  SWAPI_BASE_URL: string = 'https://swapi.dev/api'

  @IsInt()
  @Min(100)
  SWAPI_TIMEOUT_MS: number = 5000

  /** Cron expression for the scheduled sync. An empty value disables it. */
  @IsString()
  SYNC_CRON: string = '0 3 * * *'

  @emptyToUndefined
  @IsOptional()
  @IsEmail()
  ADMIN_EMAIL?: string

  @emptyToUndefined
  @IsOptional()
  @IsString()
  @MinLength(8)
  ADMIN_PASSWORD?: string
}

export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  })
  const errors = validateSync(env)

  if (errors.length > 0) {
    const problems = errors
      .map((error) => Object.values(error.constraints ?? {}).join(', '))
      .join('; ')
    throw new Error(`Invalid environment configuration: ${problems}`)
  }

  if (Boolean(env.ADMIN_EMAIL) !== Boolean(env.ADMIN_PASSWORD)) {
    throw new Error(
      'Invalid environment configuration: ADMIN_EMAIL and ADMIN_PASSWORD must be set together',
    )
  }

  return env
}
