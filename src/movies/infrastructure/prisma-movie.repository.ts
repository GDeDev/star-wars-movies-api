import { Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { Movie, MovieChanges, MovieListQuery, NewMovie } from '../domain/movie'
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

  private isNotFound(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === RECORD_NOT_FOUND
    )
  }
}
