import { describe, it, expect, vi, beforeEach } from 'vitest';
import { join } from 'node:path';
import { NotFoundException } from '@nestjs/common';

import type { PrismaService } from '../src/prisma/prismaService.js';

const unlink = vi.fn().mockResolvedValue(undefined);
vi.mock('node:fs/promises', () => ({ unlink }));

const { itemImageFilePath } = await import(
  '../src/modules/clothing-item/item-images.js'
);
const { ClothingItemService } = await import(
  '../src/modules/clothing-item/clothing-item.service.js'
);

describe('itemImageFilePath', () => {
  it('maps an item image URL to its file', () => {
    expect(itemImageFilePath('/uploads/clothing-item/a.png', '/srv')).toBe(
      join('/srv', 'uploads', 'clothing-item', 'a.png'),
    );
  });

  it.each([
    '/uploads/trade-in/a.png',
    '/uploads/clothing-item/',
    '/uploads/clothing-item/../trade-in/a.png',
    'https://example.com/a.png',
  ])('refuses %s', (url) => {
    expect(itemImageFilePath(url, '/srv')).toBeNull();
  });
});

describe('ClothingItemService.removeImage', () => {
  const image = { id: 5, imageUrl: '/uploads/clothing-item/a.png' };
  const item = { id: 1, images: [] };

  const createService = (otherItemRefs: number, tradeInRefs: number) => {
    const prisma = {
      clothingItemImage: {
        findFirst: vi.fn().mockResolvedValue(image),
        delete: vi.fn().mockResolvedValue(image),
        count: vi.fn().mockResolvedValue(otherItemRefs),
      },
      tradeInImage: {
        count: vi.fn().mockResolvedValue(tradeInRefs),
      },
      clothingItem: {
        findUnique: vi.fn().mockResolvedValue(item),
      },
    };

    return {
      service: new ClothingItemService(prisma as unknown as PrismaService),
      prisma,
    };
  };

  beforeEach(() => unlink.mockClear());

  it('deletes the row and the unused file, then returns the item', async () => {
    const { service, prisma } = createService(0, 0);

    await expect(service.removeImage(1, 5)).resolves.toBe(item);
    expect(prisma.clothingItemImage.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 5, clothingItemId: 1 } }),
    );
    expect(prisma.clothingItemImage.delete).toHaveBeenCalledWith({
      where: { id: 5 },
    });
    expect(unlink).toHaveBeenCalledTimes(1);
  });

  it('keeps the file when another item still uses it', async () => {
    const { service } = createService(1, 0);

    await service.removeImage(1, 5);
    expect(unlink).not.toHaveBeenCalled();
  });

  it('keeps the file when a trade-in still uses it', async () => {
    const { service } = createService(0, 1);

    await service.removeImage(1, 5);
    expect(unlink).not.toHaveBeenCalled();
  });

  it('returns 404 for an image of another item', async () => {
    const { service, prisma } = createService(0, 0);
    prisma.clothingItemImage.findFirst.mockResolvedValue(null);

    await expect(service.removeImage(1, 99)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.clothingItemImage.delete).not.toHaveBeenCalled();
  });
});
