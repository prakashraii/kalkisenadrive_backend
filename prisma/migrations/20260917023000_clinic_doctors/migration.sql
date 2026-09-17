-- AlterEnum
ALTER TYPE "SubjectType" ADD VALUE 'DOCTOR';

-- CreateTable
CREATE TABLE "Doctor" (
    "id" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "phone" TEXT,
    "avatarUrl" TEXT,
    "clinicId" TEXT NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Doctor_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Doctor_publicId_key" ON "Doctor"("publicId");
CREATE UNIQUE INDEX "Doctor_email_key" ON "Doctor"("email");
CREATE INDEX "Doctor_clinicId_idx" ON "Doctor"("clinicId");
CREATE INDEX "Doctor_status_idx" ON "Doctor"("status");

ALTER TABLE "Doctor" ADD CONSTRAINT "Doctor_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rebuild MembershipScan around doctors
DELETE FROM "MembershipScan";

ALTER TABLE "MembershipScan" DROP CONSTRAINT IF EXISTS "MembershipScan_scannedById_fkey";
DROP INDEX IF EXISTS "MembershipScan_scannedById_idx";
ALTER TABLE "MembershipScan" DROP COLUMN IF EXISTS "scannedById";

ALTER TABLE "MembershipScan" ADD COLUMN "scannedByDoctorId" TEXT NOT NULL;

CREATE INDEX "MembershipScan_scannedByDoctorId_idx" ON "MembershipScan"("scannedByDoctorId");

ALTER TABLE "MembershipScan" ADD CONSTRAINT "MembershipScan_scannedByDoctorId_fkey" FOREIGN KEY ("scannedByDoctorId") REFERENCES "Doctor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
