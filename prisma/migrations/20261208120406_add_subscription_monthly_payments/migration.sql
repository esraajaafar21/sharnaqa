/*
  Warnings:

  - A unique constraint covering the columns `[subscriptionMonthlyPaymentId]` on the table `WalletTransaction` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `durationMonths` to the `SubscriptionPlan` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "SubscriptionMonthlyPaymentStatus" AS ENUM ('PENDING', 'PAID');

-- AlterTable
ALTER TABLE "SubscriptionPlan" ADD COLUMN     "durationMonths" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "WalletTransaction" ADD COLUMN     "subscriptionMonthlyPaymentId" INTEGER;

-- CreateTable
CREATE TABLE "SubscriptionMonthlyPayment" (
    "id" SERIAL NOT NULL,
    "subscriptionId" INTEGER NOT NULL,
    "cycleNumber" INTEGER NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "dueAt" DATE NOT NULL,
    "status" "SubscriptionMonthlyPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SubscriptionMonthlyPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubscriptionMonthlyPayment_subscriptionId_status_idx" ON "SubscriptionMonthlyPayment"("subscriptionId", "status");

-- CreateIndex
CREATE INDEX "SubscriptionMonthlyPayment_status_dueAt_idx" ON "SubscriptionMonthlyPayment"("status", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionMonthlyPayment_subscriptionId_cycleNumber_key" ON "SubscriptionMonthlyPayment"("subscriptionId", "cycleNumber");

-- CreateIndex
CREATE UNIQUE INDEX "WalletTransaction_subscriptionMonthlyPaymentId_key" ON "WalletTransaction"("subscriptionMonthlyPaymentId");

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_subscriptionMonthlyPaymentId_fkey" FOREIGN KEY ("subscriptionMonthlyPaymentId") REFERENCES "SubscriptionMonthlyPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionMonthlyPayment" ADD CONSTRAINT "SubscriptionMonthlyPayment_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;
