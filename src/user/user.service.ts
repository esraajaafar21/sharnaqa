import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { PrismaService } from '../prisma/prismaService.js';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import type { Cache } from 'cache-manager';
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CACHE_MANAGER)
  private readonly cacheManager: Cache,
  ) {}

  // GET CURRENT USER PROFILE
  // GET CURRENT USER PROFILE
async getMe(userId: number) {
  const cacheKey = `user-profile-${userId}`;

  const cachedUser =await this.cacheManager.get(cacheKey);

  if (cachedUser) {
    return cachedUser;
  }

  const user =
    await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        address: true,
        role: true,
        walletBalance: true,
        createdAt: true,
        updatedAt: true,
      },
    });

  if (!user) {
    throw new NotFoundException('User not found');
  }

  await this.cacheManager.set(
    cacheKey,
    user,
    10_000,
  );

  return user;
}
  // UPDATE CURRENT USER PROFILE
  async updateMe(
    userId: number,
    dto: UpdateUserDto,
  ) {
    const user =
      await this.prisma.user.findUnique({
        where: { id: userId },
      });

    if (!user) {
      throw new NotFoundException(
        'User not found',
      );
    }

    const updatedUser =
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          ...(dto.name !== undefined && {
            name: dto.name,
          }),

          ...(dto.phone !== undefined && {
            phone: dto.phone,
          }),

          ...(dto.address !== undefined && {
            address: dto.address,
          }),
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          address: true,
          role: true,
          walletBalance: true,
          createdAt: true,
          updatedAt: true,
        },
      });
await this.cacheManager.del(
  `user-profile-${userId}`,
);

await this.cacheManager.del(
  `user-wallet-${userId}`,
);
    return updatedUser;
  }

  // CHANGE PASSWORD
  async changePassword(
    userId: number,
    dto: ChangePasswordDto,
  ) {
    const user =
      await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          password: true,
        },
      });

    if (!user) {
      throw new NotFoundException(
        'User not found',
      );
    }

    const isCurrentPasswordValid =
      await bcrypt.compare(
        dto.currentPassword,
        user.password,
      );

    if (!isCurrentPasswordValid) {
      throw new UnauthorizedException(
        'Current password is incorrect',
      );
    }

    const hashedPassword =
      await bcrypt.hash(
        dto.newPassword,
        12,
      );

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
      },
    });

    return {
      message: 'Password changed successfully',
    };
  }

 async getWalletBalance(userId: number) {
  const user = await this.prisma.user.findUnique({
    where: { id: userId },
    select: {
      walletBalance: true,
    },
  });

  if (!user) {
    throw new NotFoundException('User not found');
  }

  return {
    walletBalance: user.walletBalance,
  };
}}