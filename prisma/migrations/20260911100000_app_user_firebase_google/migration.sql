-- AlterTable
ALTER TABLE "AppUser" ADD COLUMN "firebaseUid" TEXT;

CREATE UNIQUE INDEX "AppUser_firebaseUid_key" ON "AppUser"("firebaseUid");
