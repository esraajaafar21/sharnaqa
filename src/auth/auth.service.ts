import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { PrismaService } from '../prisma/prismaService.js';

const REFRESH_TOKEN_DAYS = 7;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  // =========================
  // REFRESH TOKEN HELPERS
  // =========================

  private generateRefreshToken(): string {
    return randomBytes(64).toString('hex');
  }

  private hashRefreshToken(token: string): string {
    return createHash('sha256')
      .update(token)
      .digest('hex');
  }

  private getRefreshExpiry(): Date {
    const expiresAt = new Date();

    expiresAt.setDate(
      expiresAt.getDate() + REFRESH_TOKEN_DAYS,
    );

    return expiresAt;
  }

  private async generateAccessToken(
  userId: number,
  sessionId: number,
): Promise<string> {
  const token = await this.jwtService.signAsync({
    sub: userId,
    sid: sessionId,
  });


  return token;
}

  private isUniqueConstraintError(
    error: unknown,
  ): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    );
  }

  // =========================
  // REGISTER
  // =========================

  async register(dto: RegisterDto) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException(
        'Passwords do not match',
      );
    }

    const email = dto.email.trim().toLowerCase();
    const phone = dto.phone.trim();

    const existingUser =await this.prisma.user.findFirst({
        where: {
          OR: [ { email },{ phone },],
        },
      });

    if (existingUser) {
      if (existingUser.email === email) {
        throw new ConflictException(
          'Email is already in use',
        );
      }

      if (existingUser.phone === phone) {
        throw new ConflictException(
          'Phone is already in use',
        );
      }
    }

    const hashedPassword =await bcrypt.hash(dto.password,12,);

    const refreshToken =this.generateRefreshToken();
    const tokenHash =this.hashRefreshToken(refreshToken,);
    const expiresAt =this.getRefreshExpiry();
    try {
      const result =await this.prisma.$transaction(
          async (tx) => {
            const user =
              await tx.user.create({
                data: {
                  name: dto.name.trim(),
                  email,
                  password: hashedPassword,
                  phone,
                  address:
                    dto.address?.trim() ||
                    null,
                  role: 'PARENT',
                },
              });

            const session =await tx.session.create({
                data: {
                  userId: user.id,
                  tokenHash,
                  expiresAt,
                },
              });

            return {
              user,
              session,
            };
          },
        );

      const accessToken =await this.generateAccessToken(
          result.user.id,result.session.id,);

      return {
        user: {
          id: result.user.id,
          name: result.user.name,
          email: result.user.email,
          phone: result.user.phone,
          address: result.user.address,
          role: result.user.role,
        },

        accessToken,
        refreshToken,
      };
    } catch (error) {
      if (
        this.isUniqueConstraintError(error,)
      ) {
        throw new ConflictException(
          'Email or phone is already in use',
        );
      }

      throw error;
    }
  }

  // =========================
  // LOGIN
  // =========================

  async login(dto: LoginDto) {
    const rawIdentifier =dto.identifier.trim();

    const identifier =rawIdentifier.toLowerCase();
const user = await this.prisma.user.findFirst({
  where: {
    OR: [
      { email: identifier },
      { phone: rawIdentifier },
    ],
  },
});


if (!user) {
  throw new UnauthorizedException('Invalid credentials');
}

const passwordMatches = await bcrypt.compare(
  dto.password,
  user.password,
);


if (!passwordMatches) {
  throw new UnauthorizedException('Invalid credentials');
}

    const refreshToken =this.generateRefreshToken();

    const tokenHash =this.hashRefreshToken(refreshToken,);

    const session =
      await this.prisma.session.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt:
            this.getRefreshExpiry(),
        },
      });

    const accessToken =await this.generateAccessToken(user.id,session.id,);
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        address: user.address,
        role: user.role,
      },

      accessToken,
      refreshToken,
    };
  }

  // =========================
  // REFRESH TOKEN
  // =========================

  async refresh(refreshToken: string,) {
    const oldHash =this.hashRefreshToken(refreshToken,);
    const now = new Date();

    const session =
      await this.prisma.session.findFirst({
        where: {
          tokenHash: oldHash,

          revokedAt: null,

          expiresAt: {
            gt: now,
          },
        },
      });

    if (!session) {
      throw new UnauthorizedException(
        'Invalid refresh token',
      );
    }

    const newRefreshToken =
      this.generateRefreshToken();

    const newHash =
      this.hashRefreshToken(
        newRefreshToken,
      );

    const newExpiry =
      this.getRefreshExpiry();

    const updatedSession =
      await this.prisma.session.updateMany({
        where: {
          id: session.id,
          userId: session.userId,
          tokenHash: oldHash,
          revokedAt: null,
          expiresAt: {
            gt: now,
          },
        },

        data: {
          tokenHash: newHash,
          expiresAt: newExpiry,
        },
      });

    if (
      updatedSession.count === 0
    ) {
      throw new UnauthorizedException(
        'Refresh token is invalid or has already been used',
      );
    }

    const accessToken =
      await this.generateAccessToken(
        session.userId,
        session.id,
      );

    return {
      accessToken,
      refreshToken:
        newRefreshToken,
    };
  }

  // =========================
  // LOGOUT ALL DEVICES
  // =========================

  async logoutAll(
    userId: number,
  ) {
    await this.prisma.session.updateMany({
      where: {
        userId,
        revokedAt: null,
      },

      data: {
        revokedAt: new Date(),
      },
    });

    return {
      message:
        'Logged out from all devices successfully',
    };
  }

  // =========================
  // LOGOUT OTHER DEVICES
  // =========================

  async logoutOthers(
    userId: number,
    currentSessionId: number,
  ) {
    await this.prisma.session.updateMany({
      where: {
        userId,

        id: {
          not: currentSessionId,
        },

        revokedAt: null,
      },

      data: {
        revokedAt: new Date(),
      },
    });

    return {
      message:
        'Logged out from other devices successfully',
    };
  }
}