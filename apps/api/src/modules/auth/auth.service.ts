import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../../common/services/email.service';
import { USER_PUBLIC_SELECT } from '../users/users.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './dto/auth.dto';

export interface AuthContextMeta {
  userAgent?: string;
  ipAddress?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
  ) {}

  private hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  private async issueTokenPair(
    userId: string,
    email: string,
    familyId: string,
    rememberMe = false,
    meta: AuthContextMeta = {},
  ) {
    const accessToken = await this.jwtService.signAsync(
      { sub: userId, email },
      {
        secret: this.configService.get<string>(
          'JWT_ACCESS_SECRET',
          'dev-access-secret-change-in-production-32chars',
        ),
        expiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
      },
    );

    const rawRefreshToken = randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(rawRefreshToken);
    const ttlDays = rememberMe ? 30 : 7;
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        tokenHash,
        familyId,
        userId,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt,
      },
    });

    return { accessToken, refreshToken: rawRefreshToken, refreshExpiresAt: expiresAt };
  }

  async register(dto: RegisterDto, meta: AuthContextMeta = {}) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    const email = dto.email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const rawVerifyToken = randomBytes(32).toString('hex');
    const emailVerifyToken = this.hashToken(rawVerifyToken);

    const user = await this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName.trim(),
        passwordHash,
        emailVerifyToken,
      },
      select: USER_PUBLIC_SELECT,
    });

    const appUrl = this.configService.get<string>('APP_URL', 'http://localhost:3000');
    await this.emailService.sendEmail({
      to: user.email,
      subject: 'Verify your CollabFlow email',
      html: `<p>Welcome to CollabFlow, ${user.fullName}!</p><p>Verify your email: <a href="${appUrl}/verify-email?token=${rawVerifyToken}">Verify Email</a></p>`,
      text: `Verify your CollabFlow email: ${appUrl}/verify-email?token=${rawVerifyToken}`,
    });

    const familyId = uuidv4();
    const tokens = await this.issueTokenPair(user.id, user.email, familyId, false, meta);

    await this.prisma.session.create({
      data: {
        userId: user.id,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt: tokens.refreshExpiresAt,
      },
    });

    return { user, ...tokens };
  }

  async login(dto: LoginDto, meta: AuthContextMeta = {}) {
    const email = dto.email.toLowerCase().trim();
    const userRecord = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
    });

    if (!userRecord) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordValid = await bcrypt.compare(dto.password, userRecord.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.prisma.user.update({
      where: { id: userRecord.id },
      data: { lastActiveAt: new Date() },
    });

    const familyId = uuidv4();
    const tokens = await this.issueTokenPair(
      userRecord.id,
      userRecord.email,
      familyId,
      dto.rememberMe,
      meta,
    );

    await this.prisma.session.create({
      data: {
        userId: userRecord.id,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt: tokens.refreshExpiresAt,
      },
    });

    const user = await this.prisma.user.findUnique({
      where: { id: userRecord.id },
      select: USER_PUBLIC_SELECT,
    });

    return { user, ...tokens };
  }

  async refresh(rawRefreshToken: string, meta: AuthContextMeta = {}) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is missing');
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: { select: USER_PUBLIC_SELECT } },
    });

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Reuse detection: if token was already revoked, revoke entire family
    if (existing.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected. Please log in again.');
    }

    if (existing.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const nextTokens = await this.issueTokenPair(
      existing.userId,
      existing.user.email,
      existing.familyId,
      false,
      meta,
    );

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: {
        revokedAt: new Date(),
        replacedBy: this.hashToken(nextTokens.refreshToken),
      },
    });

    return { user: existing.user, ...nextTokens };
  }

  async logout(rawRefreshToken?: string) {
    if (rawRefreshToken) {
      const tokenHash = this.hashToken(rawRefreshToken);
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { message: 'Logged out successfully' };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findFirst({ where: { email, deletedAt: null } });

    if (user) {
      const rawToken = randomBytes(32).toString('hex');
      const passwordResetToken = this.hashToken(rawToken);
      const passwordResetExpiry = new Date(Date.now() + 60 * 60 * 1000);

      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordResetToken, passwordResetExpiry },
      });

      const appUrl = this.configService.get<string>('APP_URL', 'http://localhost:3000');
      await this.emailService.sendEmail({
        to: user.email,
        subject: 'Reset your CollabFlow password',
        html: `<p>Click to reset your password: <a href="${appUrl}/reset-password?token=${rawToken}">Reset Password</a></p>`,
        text: `Reset your CollabFlow password: ${appUrl}/reset-password?token=${rawToken}`,
      });
    }

    return {
      message: 'If an account with that email exists, a password reset link has been sent.',
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    const tokenHash = this.hashToken(dto.token);
    const user = await this.prisma.user.findFirst({
      where: {
        passwordResetToken: tokenHash,
        passwordResetExpiry: { gt: new Date() },
        deletedAt: null,
      },
    });

    if (!user) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          passwordResetToken: null,
          passwordResetExpiry: null,
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { message: 'Password has been reset successfully' };
  }

  async verifyEmail(rawToken: string) {
    const tokenHash = this.hashToken(rawToken);
    const user = await this.prisma.user.findFirst({
      where: { emailVerifyToken: tokenHash },
    });

    if (!user) {
      throw new BadRequestException('Invalid verification token');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerifyToken: null },
    });

    return { message: 'Email verified successfully' };
  }
}
