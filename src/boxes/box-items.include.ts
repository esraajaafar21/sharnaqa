import type { Prisma } from '../generated/prisma/client.js';

// Box items with their clothing item and its images, in the same
// `{ id, imageUrl }` shape the catalog returns.
export const BOX_ITEMS_INCLUDE = {
  include: {
    clothingItem: {
      include: {
        images: {
          select: {
            id: true,
            imageUrl: true,
          },
          orderBy: {
            id: 'asc',
          },
        },
      },
    },
  },
} satisfies Prisma.ClothingBox$boxItemsArgs;
