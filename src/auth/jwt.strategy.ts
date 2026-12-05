
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';

import {
  ExtractJwt,
  Strategy,
} from 'passport-jwt';

import { PrismaService } from '../prisma/prismaService.js';

interface JwtPayload {
  sub: number;
  sid: number;
}

export interface AuthenticatedUser {
  userId: number;
  sessionId: number;
  role: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>(
        'ACCESS_TOKEN_SECRET',
      ),
    });
  }

  async validate(
    payload: JwtPayload,
  ): Promise<AuthenticatedUser> {
    if (
      !Number.isSafeInteger(payload.sub) ||
      payload.sub <= 0 ||
      !Number.isSafeInteger(payload.sid) ||
      payload.sid <= 0
    ) {
      throw new UnauthorizedException(
        'Invalid token payload',
      );
    }

    const session =
      await this.prisma.session.findFirst({
        where: {
          id: payload.sid,
          userId: payload.sub,
          revokedAt: null,
          expiresAt: {
            gt: new Date(),
          },
        },
        select: {
          id: true,
          userId: true,
          user: {
            select: {
              role: true,
            },
          },
        },
      });

    if (!session) {
      throw new UnauthorizedException(
        'Session is invalid or expired',
      );
    }

    return {
      userId: session.userId,
      sessionId: session.id,
      role: session.user.role,
    };
  }
}
