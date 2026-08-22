-- CreateEnum
CREATE TYPE "DriverDocumentKind" AS ENUM (
  'PROFILE_PHOTO',
  'CITIZENSHIP_FRONT',
  'CITIZENSHIP_BACK',
  'LICENSE_PHOTO',
  'VEHICLE_FRONT',
  'VEHICLE_BACK',
  'VEHICLE_SIDE',
  'VEHICLE_RC',
  'DOC_CITIZENSHIP',
  'DOC_LICENSE',
  'DOC_BLUEBOOK',
  'DOC_INSURANCE',
  'DOC_PHOTO',
  'DOC_ADDRESS',
  'DOC_PAN',
  'DOC_FITNESS'
);

-- AlterTable
ALTER TABLE "DriverRegistration" ADD COLUMN "vehicleModel" TEXT;
ALTER TABLE "DriverRegistration" ADD COLUMN "vehicleColor" TEXT;
ALTER TABLE "DriverRegistration" ADD COLUMN "vehicleYear" TEXT;
ALTER TABLE "DriverRegistration" ADD COLUMN "insuranceNumber" TEXT;

-- CreateTable
CREATE TABLE "DriverDocument" (
    "id" TEXT NOT NULL,
    "driverRegistrationId" TEXT NOT NULL,
    "kind" "DriverDocumentKind" NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DriverDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DriverDocument_driverRegistrationId_kind_key" ON "DriverDocument"("driverRegistrationId", "kind");

-- CreateIndex
CREATE INDEX "DriverDocument_driverRegistrationId_idx" ON "DriverDocument"("driverRegistrationId");

-- AddForeignKey
ALTER TABLE "DriverDocument" ADD CONSTRAINT "DriverDocument_driverRegistrationId_fkey" FOREIGN KEY ("driverRegistrationId") REFERENCES "DriverRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
