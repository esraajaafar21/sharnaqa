import { basename, join } from 'node:path';

const ITEM_IMAGE_PREFIX = '/uploads/clothing-item/';

// The file on disk behind an item image URL, or null when the URL is not
// a plain file in `uploads/clothing-item/`. Images copied from a trade-in
// live in `uploads/trade-in/` and belong to the trade-in, so they are
// never deleted from here.
export function itemImageFilePath(
  imageUrl: string,
  root: string = process.cwd(),
): string | null {
  if (!imageUrl.startsWith(ITEM_IMAGE_PREFIX)) {
    return null;
  }

  const fileName = imageUrl.slice(ITEM_IMAGE_PREFIX.length);

  if (!fileName || fileName !== basename(fileName)) {
    return null;
  }

  return join(root, 'uploads', 'clothing-item', fileName);
}
