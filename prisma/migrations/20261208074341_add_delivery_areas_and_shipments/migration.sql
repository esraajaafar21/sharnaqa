-- AlterTable
ALTER TABLE "Checkout" ADD COLUMN     "deliveryAreaId" INTEGER;

-- CreateTable
CREATE TABLE "DeliveryArea" (
    "id" SERIAL NOT NULL,
    "governorate" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "shippingFee" DECIMAL(10,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryArea_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DeliveryArea_governorate_isActive_idx" ON "DeliveryArea"("governorate", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryArea_governorate_area_key" ON "DeliveryArea"("governorate", "area");

-- AddForeignKey
ALTER TABLE "Checkout" ADD CONSTRAINT "Checkout_deliveryAreaId_fkey" FOREIGN KEY ("deliveryAreaId") REFERENCES "DeliveryArea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
