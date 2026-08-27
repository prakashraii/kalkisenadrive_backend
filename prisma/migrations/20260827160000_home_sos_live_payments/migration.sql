-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'ESEWA';
ALTER TYPE "PaymentMethod" ADD VALUE 'KHALTI';

-- AlterEnum
ALTER TYPE "PaymentPurpose" ADD VALUE 'WALLET_TOPUP';

-- AlterEnum
ALTER TYPE "MembershipStatus" ADD VALUE 'PENDING';

-- CreateEnum
CREATE TYPE "BookOfferKind" AS ENUM ('NONE', 'VALLEY_CLINIC', 'SPONSOR_GENZ');

-- CreateEnum
CREATE TYPE "SosAlertStatus" AS ENUM ('OPEN', 'ACKED', 'CLOSED');

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "provider" TEXT;
ALTER TABLE "Payment" ADD COLUMN "checkoutUrl" TEXT;
ALTER TABLE "Payment" ADD COLUMN "returnPayload" JSONB;

CREATE UNIQUE INDEX "Payment_providerRef_key" ON "Payment"("providerRef");

-- AlterTable
ALTER TABLE "Book" ADD COLUMN "offerKind" "BookOfferKind" NOT NULL DEFAULT 'NONE';
CREATE INDEX "Book_offerKind_idx" ON "Book"("offerKind");

-- AlterTable
ALTER TABLE "Video" ADD COLUMN "isFeatured" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "SosAlert" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "accuracy" DOUBLE PRECISION,
    "note" TEXT,
    "status" "SosAlertStatus" NOT NULL DEFAULT 'OPEN',
    "ackedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SosAlert_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SosAlert_status_idx" ON "SosAlert"("status");
CREATE INDEX "SosAlert_userId_idx" ON "SosAlert"("userId");
CREATE INDEX "SosAlert_createdAt_idx" ON "SosAlert"("createdAt");

ALTER TABLE "SosAlert" ADD CONSTRAINT "SosAlert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
