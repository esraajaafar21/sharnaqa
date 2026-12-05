
import { describe, it, expect, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { JwtStrategy } from '../src/auth/jwt.strategy.js';
import { PrismaService } from '../src/prisma/prismaService.js';

describe('JwtStrategy', () => {
  const createStrategy = () => {
    const prisma = {
      session: {
        findFirst: vi.fn(),
      },
    };

    const configService = {
      getOrThrow: vi.fn().mockReturnValue('test-secret'),
    };

    const strategy = new JwtStrategy(
      configService as unknown as ConfigService,
      prisma as unknown as PrismaService,
    );

    return { strategy, prisma };
  };

  it('should validate a valid session', async () => {
    const { strategy, prisma } = createStrategy();

    prisma.session.findFirst.mockResolvedValue({
      id: 10,
      userId: 5,
      user: {
        role: 'PARENT',
      },
    });

    await expect(
      strategy.validate({
        sub: 5,
        sid: 10,
      }),
    ).resolves.toEqual({
      userId: 5,
      sessionId: 10,
      role: 'PARENT',
    });

    expect(prisma.session.findFirst).toHaveBeenCalledOnce();
  });

  it('should reject when session does not exist', async () => {
    const { strategy, prisma } = createStrategy();

    prisma.session.findFirst.mockResolvedValue(null);

    await expect(
      strategy.validate({
        sub: 5,
        sid: 10,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should reject invalid user ID', async () => {
    const { strategy, prisma } = createStrategy();

    await expect(
      strategy.validate({
        sub: 0,
        sid: 10,
      }),
    ).rejects.toThrow('Invalid token payload');

    expect(prisma.session.findFirst).not.toHaveBeenCalled();
  });

  it('should reject invalid session ID', async () => {
    const { strategy, prisma } = createStrategy();

    await expect(
      strategy.validate({
        sub: 5,
        sid: -1,
      }),
    ).rejects.toThrow('Invalid token payload');

    expect(prisma.session.findFirst).not.toHaveBeenCalled();
  });
});

