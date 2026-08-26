-- AlterEnum
ALTER TYPE "OtpPurpose" ADD VALUE 'EMAIL_VERIFY';
ALTER TYPE "OtpPurpose" ADD VALUE 'PASSWORD_RESET';

-- Normalize empty emails so a unique index can be added
UPDATE "AppUser" SET "email" = NULL WHERE "email" = '';

-- Keep the oldest row for duplicate emails; clear the rest
UPDATE "AppUser" u
SET "email" = NULL
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY email ORDER BY "createdAt" ASC) AS rn
  FROM "AppUser"
  WHERE email IS NOT NULL
) d
WHERE u.id = d.id AND d.rn > 1;

-- AlterTable AppUser
ALTER TABLE "AppUser" ADD COLUMN "passwordHash" TEXT;
ALTER TABLE "AppUser" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "AppUser_email_key" ON "AppUser"("email");

-- AlterTable OtpChallenge
ALTER TABLE "OtpChallenge" ALTER COLUMN "phone" DROP NOT NULL;
ALTER TABLE "OtpChallenge" ADD COLUMN "email" TEXT;

CREATE INDEX "OtpChallenge_email_purpose_idx" ON "OtpChallenge"("email", "purpose");

-- CreateTable PasswordResetToken
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId");
CREATE INDEX "PasswordResetToken_tokenHash_idx" ON "PasswordResetToken"("tokenHash");

ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
