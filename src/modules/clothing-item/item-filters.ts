import type { Prisma } from '../../generated/prisma/client.js';
import type { ItemQueryDto } from './dto/item-query.dto.js';

// The `where` of the admin clothing item list.
export function buildItemListWhere(
  query: Pick<
    ItemQueryDto,
    'status' | 'category' | 'size' | 'condition' | 'search'
  >,
): Prisma.ClothingItemWhereInput {
  const { status, category, size, condition, search } = query;

  return {
    ...(status && { status }),
    ...(category && {
      category: {
        contains: category,
        mode: 'insensitive',
      },
    }),
    ...(size && {
      size: {
        equals: size,
        mode: 'insensitive',
      },
    }),
    ...(condition && { condition }),
    ...(search && {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { brand: { contains: search, mode: 'insensitive' } },
      ],
    }),
  };
}
