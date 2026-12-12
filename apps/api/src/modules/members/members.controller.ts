import { Body, Controller, Delete, Get, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { OrganizationRole } from '@collabflow/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { MembersService } from './members.service';

class UpdateRoleDto {
  @IsEnum(OrganizationRole)
  role!: OrganizationRole;
}

@ApiTags('Members')
@ApiBearerAuth()
@Controller('organizations/:organizationId/members')
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Param('organizationId') organizationId: string,
  ) {
    return this.membersService.listOrgMembers(userId, organizationId);
  }

  @Patch(':memberId')
  updateRole(
    @CurrentUser('id') userId: string,
    @Param('organizationId') organizationId: string,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.membersService.updateMemberRole(userId, organizationId, memberId, dto.role);
  }

  @Delete(':memberId')
  remove(
    @CurrentUser('id') userId: string,
    @Param('organizationId') organizationId: string,
    @Param('memberId') memberId: string,
  ) {
    return this.membersService.removeMember(userId, organizationId, memberId);
  }
}
