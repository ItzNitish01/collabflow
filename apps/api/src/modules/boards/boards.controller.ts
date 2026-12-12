import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  BoardsService,
  CreateColumnDto,
  UpdateColumnDto,
} from './boards.service';

@ApiTags('Boards')
@ApiBearerAuth()
@Controller('boards')
export class BoardsController {
  constructor(private readonly boardsService: BoardsService) {}

  @Get(':boardId')
  getBoard(@CurrentUser('id') userId: string, @Param('boardId') boardId: string) {
    return this.boardsService.getBoard(userId, boardId);
  }

  @Post(':boardId/columns')
  createColumn(
    @CurrentUser('id') userId: string,
    @Param('boardId') boardId: string,
    @Body() dto: CreateColumnDto,
  ) {
    return this.boardsService.createColumn(userId, boardId, dto);
  }

  @Patch('columns/:columnId')
  updateColumn(
    @CurrentUser('id') userId: string,
    @Param('columnId') columnId: string,
    @Body() dto: UpdateColumnDto,
  ) {
    return this.boardsService.updateColumn(userId, columnId, dto);
  }

  @Delete('columns/:columnId')
  deleteColumn(
    @CurrentUser('id') userId: string,
    @Param('columnId') columnId: string,
  ) {
    return this.boardsService.deleteColumn(userId, columnId);
  }
}
