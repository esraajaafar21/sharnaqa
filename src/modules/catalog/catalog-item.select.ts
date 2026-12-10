import type { Prisma } from '../../generated/prisma/client.js';

// The public `Item` shape of the API contract.
export const CATALOG_ITEM_SELECT = {
  id: true,
  name: true,
  description: true,
  brand: true,
  color: true,
  category: true,
  size: true,
  condition: true,
  salePrice: true,
  rentPrice: true,
  status: true,
  createdAt: true,
  images: {
    select: {
      id: true,
      imageUrl: true,
    },
    orderBy: {
      id: 'asc',
    },
  },
} satisfies Prisma.ClothingItemSelect;
