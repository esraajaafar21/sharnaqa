-- AlterTable
ALTER TABLE "ClothingBox" ADD COLUMN     "deliveredAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PickupRequest" ADD COLUMN     "scheduledAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "pausedAt" TIMESTAMP(3),
ALTER COLUMN "status" SET DEFAULT 'PENDING';
