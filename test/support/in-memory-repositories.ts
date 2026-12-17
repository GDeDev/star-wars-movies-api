import { randomUUID } from 'node:crypto'
import { AppException } from '../../src/errors/app.exception'
import {
  ExternalMovie,
  Movie,
  MovieChanges,
  MovieListQuery,
  NewMovie,
  UpsertResult,
} from '../../src/movies/domain/movie'
import { MovieRepository } from '../../src/movies/domain/movie.repository'
import { NewUser, User, UserRepository } from '../../src/users/user.repository'

export class InMemoryUserRepository extends UserRepository {
  private readonly users = new Map<string, User>()

  async findByEmail(email: string): Promise<User | null> {
    return this.users.get(email) ?? null
  }

  async create(user: NewUser): Promise<User> {
    if (this.users.has(user.email)) {
      throw new AppException('EMAIL_ALREADY_EXISTS')
    }
    const created = { id: randomUUID(), createdAt: new Date(), ...user }
    this.users.set(user.email, created)
    return created
  }
}

export class InMemoryMovieRepository extends MovieRepository {
  private readonly movies = new Map<string, Movie>()

  async list({
    page,
    limit,
    search,
    sortBy,
    order,
  }: MovieListQuery): Promise<{ items: Movie[]; total: number }> {
    const direction = order === 'asc' ? 1 : -1
    const matches = [...this.movies.values()]
      .filter(
        (movie) =>
          !search || movie.title.toLowerCase().includes(search.toLowerCase()),
      )
      .sort((a, b) => {
        const left = a[sortBy]
        const right = b[sortBy]
        return left < right ? -direction : left > right ? direction : 0
      })

    return {
      total: matches.length,
      items: matches.slice((page - 1) * limit, page * limit),
    }
  }

  async findById(id: string): Promise<Movie | null> {
    return this.movies.get(id) ?? null
  }

  async create(movie: NewMovie): Promise<Movie> {
    const now = new Date()
    const created: Movie = {
      id: randomUUID(),
      externalId: null,
      createdAt: now,
      updatedAt: now,
      ...movie,
    }
    this.movies.set(created.id, created)
    return created
  }

  async update(id: string, changes: MovieChanges): Promise<Movie | null> {
    const current = this.movies.get(id)
    if (!current) return null
    const defined = Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== undefined),
    )
    const updated = { ...current, ...defined, updatedAt: new Date() }
    this.movies.set(id, updated)
    return updated
  }

  async delete(id: string): Promise<boolean> {
    return this.movies.delete(id)
  }

  async upsertByExternalId(movies: ExternalMovie[]): Promise<UpsertResult> {
    const result = { created: 0, updated: 0 }

    for (const incoming of movies) {
      const existing = [...this.movies.values()].find(
        (movie) => movie.externalId === incoming.externalId,
      )
      if (existing) {
        this.movies.set(existing.id, {
          ...existing,
          ...incoming,
          updatedAt: new Date(),
        })
        result.updated++
      } else {
        const now = new Date()
        const created: Movie = {
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
          ...incoming,
        }
        this.movies.set(created.id, created)
        result.created++
      }
    }

    return result
  }
}
