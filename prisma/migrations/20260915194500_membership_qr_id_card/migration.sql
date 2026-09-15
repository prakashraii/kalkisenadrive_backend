-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- AlterTable
ALTER TABLE "AppUser" ADD COLUMN "firstName" TEXT;
ALTER TABLE "AppUser" ADD COLUMN "lastName" TEXT;
ALTER TABLE "AppUser" ADD COLUMN "dateOfBirth" DATE;
ALTER TABLE "AppUser" ADD COLUMN "gender" "Gender";

UPDATE "AppUser"
SET
  "firstName" = CASE
    WHEN position(' ' in btrim("name")) = 0 THEN btrim("name")
    ELSE left(btrim("name"), position(' ' in btrim("name")) - 1)
  END,
  "lastName" = CASE
    WHEN position(' ' in btrim("name")) = 0 THEN NULL
    ELSE nullif(btrim(substring(btrim("name") from position(' ' in btrim("name")) + 1)), '')
  END
WHERE "firstName" IS NULL;

-- AlterTable
ALTER TABLE "Membership" ADD COLUMN "qrToken" TEXT;

CREATE UNIQUE INDEX "Membership_qrToken_key" ON "Membership"("qrToken");

CREATE EXTENSION IF NOT EXISTS pgcrypto;

UPDATE "Membership"
SET "qrToken" = gen_random_uuid()::text
WHERE status = 'ACTIVE' AND "qrToken" IS NULL;

-- CreateTable
CREATE TABLE "MembershipScan" (
    "id" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "scannedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MembershipScan_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MembershipScan_membershipId_idx" ON "MembershipScan"("membershipId");
CREATE INDEX "MembershipScan_scannedById_idx" ON "MembershipScan"("scannedById");
CREATE INDEX "MembershipScan_createdAt_idx" ON "MembershipScan"("createdAt");

ALTER TABLE "MembershipScan" ADD CONSTRAINT "MembershipScan_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MembershipScan" ADD CONSTRAINT "MembershipScan_scannedById_fkey" FOREIGN KEY ("scannedById") REFERENCES "AppUser"("id") ON UPDATE CASCADE ON DELETE RESTRICT;
