-- CreateTable
CREATE TABLE "ClothingItemImage" (
    "id" SERIAL NOT NULL,
    "clothingItemId" INTEGER NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClothingItemImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClothingItemImage_clothingItemId_idx" ON "ClothingItemImage"("clothingItemId");

-- AddForeignKey
ALTER TABLE "ClothingItemImage" ADD CONSTRAINT "ClothingItemImage_clothingItemId_fkey" FOREIGN KEY ("clothingItemId") REFERENCES "ClothingItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
