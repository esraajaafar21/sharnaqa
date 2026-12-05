-- CreateTable
CREATE TABLE "TradeInImage" (
    "id" SERIAL NOT NULL,
    "tradeInId" INTEGER NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TradeInImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TradeInImage_tradeInId_idx" ON "TradeInImage"("tradeInId");

-- AddForeignKey
ALTER TABLE "TradeInImage" ADD CONSTRAINT "TradeInImage_tradeInId_fkey" FOREIGN KEY ("tradeInId") REFERENCES "TradeIn"("id") ON DELETE CASCADE ON UPDATE CASCADE;
