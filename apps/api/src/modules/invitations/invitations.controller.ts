import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { CreateInvitationDto } from './dto/invitations.dto';
import { InvitationsService } from './invitations.service';

@ApiTags('Invitations')
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitationsService: InvitationsService) {}

  @ApiBearerAuth()
  @Post()
  create(@CurrentUser('id') userId: string, @Body() dto: CreateInvitationDto) {
    return this.invitationsService.create(userId, dto);
  }

  @ApiBearerAuth()
  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Query('organizationId') organizationId: string,
  ) {
    return this.invitationsService.list(userId, organizationId);
  }

  @Public()
  @Get(':token/preview')
  preview(@Param('token') token: string) {
    return this.invitationsService.getByToken(token);
  }

  @ApiBearerAuth()
  @Post(':token/accept')
  accept(@CurrentUser('id') userId: string, @Param('token') token: string) {
    return this.invitationsService.accept(userId, token);
  }

  @ApiBearerAuth()
  @Post(':token/reject')
  reject(@CurrentUser('id') userId: string, @Param('token') token: string) {
    return this.invitationsService.reject(userId, token);
  }

  @ApiBearerAuth()
  @Post(':id/resend')
  resend(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.invitationsService.resend(userId, id);
  }

  @ApiBearerAuth()
  @Delete(':id')
  revoke(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.invitationsService.revoke(userId, id);
  }
}
