// Shared catalog values. These strings are part of the API contract.

export const CLOTHING_CATEGORIES = [
  'girls',
  'boys',
  'newborn',
  'shoes',
  'accessories',
  'occasion',
] as const;

export const CLOTHING_COLORS = [
  'white',
  'black',
  'pink',
  'blue',
  'green',
  'beige',
  'red',
  'yellow',
  'multi',
] as const;

// Same order as the ChildClothingSize enum in prisma/schema.prisma.
export const CLOTHING_SIZES = [
  'SIZE_0_3M',
  'SIZE_3_6M',
  'SIZE_6_9M',
  'SIZE_9_12M',
  'SIZE_12_18M',
  'SIZE_18_24M',
  'SIZE_2Y',
  'SIZE_3Y',
  'SIZE_4Y',
  'SIZE_5Y',
  'SIZE_6Y',
  'SIZE_7Y',
  'SIZE_8Y',
  'SIZE_10Y',
  'SIZE_12Y',
  'SIZE_14Y',
  'SIZE_16Y',
] as const;

// Same order as the ClothingCondition enum in prisma/schema.prisma.
export const CLOTHING_CONDITIONS = [
  'NEW',
  'LIKE_NEW',
  'GOOD',
  'FAIR',
] as const;

export const CATALOG_MODES = ['buy', 'rent'] as const;
export const CATALOG_SORTS = ['newest', 'price_asc', 'price_desc'] as const;

export type ClothingCategory = (typeof CLOTHING_CATEGORIES)[number];
export type ClothingColor = (typeof CLOTHING_COLORS)[number];
export type CatalogMode = (typeof CATALOG_MODES)[number];
export type CatalogSort = (typeof CATALOG_SORTS)[number];
