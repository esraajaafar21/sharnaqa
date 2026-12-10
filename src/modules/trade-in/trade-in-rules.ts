import { BadRequestException } from '@nestjs/common';

type TradeInDetails = {
  brand: string | null;
  category: string | null;
  color: string | null;
};

type ApproveChoice = {
  category?: string;
  color?: string;
};

export type ApprovedItemDetails = {
  brand: string | null;
  category: string;
  color: string | null;
};

// The catalog fields of the item an approval creates. The admin's
// choice wins; the parent's trade-in values fill what the admin left
// out. A category is needed from one of the two.
export function approvedItemDetails(
  tradeIn: TradeInDetails,
  dto: ApproveChoice,
): ApprovedItemDetails {
  const category = dto.category ?? tradeIn.category;

  if (!category) {
    throw new BadRequestException(
      'Category is required because this trade-in has none',
    );
  }

  return {
    brand: tradeIn.brand,
    category,
    color: dto.color ?? tradeIn.color,
  };
}
