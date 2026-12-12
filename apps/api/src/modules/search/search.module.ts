import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { USER_PUBLIC_SELECT } from '../users/users.service';
import { Module } from '@nestjs/common';

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async globalSearch(userId: string, query: string) {
    const q = query?.trim();
    if (!q || q.length < 2) {
      return { projects: [], tasks: [], workspaces: [], members: [] };
    }

    const [projects, tasks, workspaces, members] = await Promise.all([
      this.prisma.project.findMany({
        where: {
          deletedAt: null,
          workspace: {
            deletedAt: null,
            organization: { deletedAt: null, members: { some: { userId } } },
          },
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { key: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: { id: true, name: true, key: true, workspaceId: true, status: true },
        take: 8,
      }),
      this.prisma.task.findMany({
        where: {
          deletedAt: null,
          project: {
            deletedAt: null,
            workspace: {
              deletedAt: null,
              organization: { deletedAt: null, members: { some: { userId } } },
            },
          },
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { taskKey: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: {
          id: true,
          taskKey: true,
          title: true,
          status: true,
          priority: true,
          projectId: true,
        },
        take: 10,
      }),
      this.prisma.workspace.findMany({
        where: {
          deletedAt: null,
          organization: { deletedAt: null, members: { some: { userId } } },
          name: { contains: q, mode: 'insensitive' },
        },
        select: { id: true, name: true, slug: true, organizationId: true },
        take: 6,
      }),
      this.prisma.user.findMany({
        where: {
          deletedAt: null,
          organizationMembers: {
            some: {
              organization: { members: { some: { userId } } },
            },
          },
          OR: [
            { fullName: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: USER_PUBLIC_SELECT,
        take: 8,
      }),
    ]);

    return { projects, tasks, workspaces, members };
  }
}

@ApiTags('Search')
@ApiBearerAuth()
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  search(@CurrentUser('id') userId: string, @Query('q') q: string) {
    return this.searchService.globalSearch(userId, q);
  }
}

@Module({
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
