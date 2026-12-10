-- AlterTable
ALTER TABLE "ClothingItem" ADD COLUMN     "brand" TEXT,
ADD COLUMN     "color" TEXT,
ADD COLUMN     "description" TEXT;

-- AlterTable
ALTER TABLE "Rental" ADD COLUMN     "notes" TEXT;
