import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../../common/services/email.service';

describe('AuthService', () => {
  let service: AuthService;
  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    session: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const mockJwt = {
    signAsync: jest.fn().mockResolvedValue('mock-access-token'),
  };

  const mockConfig = {
    get: jest.fn((_k: string, def: string) => def),
  };

  const mockEmail = {
    sendEmail: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwt },
        { provide: ConfigService, useValue: mockConfig },
        { provide: EmailService, useValue: mockEmail },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('registers a new user and issues tokens', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({
      id: 'user-1',
      email: 'alice@collabflow.dev',
      fullName: 'Alice Mercer',
    });

    const res = await service.register({
      fullName: 'Alice Mercer',
      email: 'alice@collabflow.dev',
      password: 'Password123!',
      confirmPassword: 'Password123!',
    });

    expect(res.user.email).toBe('alice@collabflow.dev');
    expect(res.accessToken).toBe('mock-access-token');
    expect(mockEmail.sendEmail).toHaveBeenCalledTimes(1);
    expect(mockPrisma.refreshToken.create).toHaveBeenCalledTimes(1);
  });

  it('rejects duplicate email registration', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'existing' });
    await expect(
      service.register({
        fullName: 'Alice',
        email: 'alice@collabflow.dev',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects invalid login password', async () => {
    const hash = await bcrypt.hash('CorrectPass1!', 10);
    mockPrisma.user.findFirst.mockResolvedValue({
      id: 'user-1',
      email: 'alice@collabflow.dev',
      passwordHash: hash,
    });

    await expect(
      service.login({ email: 'alice@collabflow.dev', password: 'WrongPassword!' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('detects refresh token reuse and revokes token family', async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      familyId: 'fam-1',
      userId: 'user-1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 10000),
      user: { id: 'user-1', email: 'alice@collabflow.dev' },
    });

    await expect(service.refresh('reused-token')).rejects.toThrow(UnauthorizedException);
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { familyId: 'fam-1', revokedAt: null },
      }),
    );
  });
});
