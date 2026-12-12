import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AttachmentsService } from './attachments.service';

@ApiTags('Attachments')
@ApiBearerAuth()
@Controller()
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post('tasks/:taskId/attachments')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  upload(
    @CurrentUser('id') userId: string,
    @Param('taskId') taskId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.attachmentsService.upload(userId, taskId, file);
  }

  @Get('tasks/:taskId/attachments')
  list(@CurrentUser('id') userId: string, @Param('taskId') taskId: string) {
    return this.attachmentsService.list(userId, taskId);
  }

  @Get('attachments/:id/download')
  download(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.attachmentsService.getDownloadUrl(userId, id);
  }

  @Delete('attachments/:id')
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.attachmentsService.remove(userId, id);
  }
}
