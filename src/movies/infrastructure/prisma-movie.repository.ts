import { Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import {
  ExternalMovie,
  Movie,
  MovieChanges,
  MovieListQuery,
  NewMovie,
  UpsertResult,
} from '../domain/movie'
import { MovieRepository } from '../domain/movie.repository'

const RECORD_NOT_FOUND = 'P2025'

@Injectable()
export class PrismaMovieRepository extends MovieRepository {
  constructor(private readonly prisma: PrismaService) {
    super()
  }

  async list({
    page,
    limit,
    search,
    sortBy,
    order,
  }: MovieListQuery): Promise<{ items: Movie[]; total: number }> {
    const where: Prisma.MovieWhereInput = search
      ? { title: { contains: search, mode: 'insensitive' } }
      : {}

    const [total, items] = await this.prisma.$transaction([
      this.prisma.movie.count({ where }),
      this.prisma.movie.findMany({
        where,
        orderBy: [{ [sortBy]: order }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ])

    return { items, total }
  }

  findById(id: string): Promise<Movie | null> {
    return this.prisma.movie.findUnique({ where: { id } })
  }

  create(movie: NewMovie): Promise<Movie> {
    return this.prisma.movie.create({ data: movie })
  }

  async update(id: string, changes: MovieChanges): Promise<Movie | null> {
    try {
      return await this.prisma.movie.update({ where: { id }, data: changes })
    } catch (error) {
      if (this.isNotFound(error)) return null
      throw error
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      await this.prisma.movie.delete({ where: { id } })
      return true
    } catch (error) {
      if (this.isNotFound(error)) return false
      throw error
    }
  }

  async upsertByExternalId(movies: ExternalMovie[]): Promise<UpsertResult> {
    const existing = await this.prisma.movie.findMany({
      where: { externalId: { in: movies.map((movie) => movie.externalId) } },
      select: { externalId: true },
    })
    const known = new Set(existing.map((movie) => movie.externalId))

    await this.prisma.$transaction(
      movies.map((movie) =>
        this.prisma.movie.upsert({
          where: { externalId: movie.externalId },
          create: movie,
          update: movie,
        }),
      ),
    )

    const updated = movies.filter((movie) => known.has(movie.externalId)).length
    return { created: movies.length - updated, updated }
  }

  private isNotFound(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === RECORD_NOT_FOUND
    )
  }
}
