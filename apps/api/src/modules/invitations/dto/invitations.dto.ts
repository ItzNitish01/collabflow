import { IsEmail, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrganizationRole } from '@collabflow/shared';

export class CreateInvitationDto {
  @ApiProperty()
  @IsUUID()
  organizationId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  workspaceId?: string;

  @ApiProperty({ example: 'newmember@collabflow.dev' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ enum: OrganizationRole, default: OrganizationRole.MEMBER })
  @IsOptional()
  @IsEnum(OrganizationRole)
  role?: OrganizationRole = OrganizationRole.MEMBER;
}
