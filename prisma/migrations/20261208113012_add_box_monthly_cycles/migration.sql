/*
  Warnings:

  - A unique constraint covering the columns `[subscriptionId,cycleNumber]` on the table `ClothingBox` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `cycleNumber` to the `ClothingBox` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ChildClothingSize" AS ENUM ('SIZE_0_3M', 'SIZE_3_6M', 'SIZE_6_9M', 'SIZE_9_12M', 'SIZE_12_18M', 'SIZE_18_24M', 'SIZE_2Y', 'SIZE_3Y', 'SIZE_4Y', 'SIZE_5Y', 'SIZE_6Y', 'SIZE_7Y', 'SIZE_8Y', 'SIZE_10Y', 'SIZE_12Y', 'SIZE_14Y', 'SIZE_16Y');

-- CreateEnum
CREATE TYPE "ClothingCondition" AS ENUM ('NEW', 'LIKE_NEW', 'GOOD', 'FAIR');

-- AlterTable
ALTER TABLE "ClothingBox" ADD COLUMN     "cycleNumber" INTEGER NOT NULL,
ADD COLUMN     "returnDueAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "TradeIn" ADD COLUMN     "condition" "ClothingCondition",
ADD COLUMN     "size" "ChildClothingSize";

-- CreateIndex
CREATE INDEX "ClothingBox_status_returnDueAt_idx" ON "ClothingBox"("status", "returnDueAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClothingBox_subscriptionId_cycleNumber_key" ON "ClothingBox"("subscriptionId", "cycleNumber");
