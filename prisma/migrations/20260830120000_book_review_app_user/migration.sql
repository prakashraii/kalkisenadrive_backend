-- Drop admin-authored reviews; ratings now belong to app users
DELETE FROM "BookReview";

-- AlterTable
ALTER TABLE "BookReview" DROP COLUMN "sortOrder",
ADD COLUMN "userId" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "BookReview_userId_idx" ON "BookReview"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BookReview_bookId_userId_key" ON "BookReview"("bookId", "userId");

-- AddForeignKey
ALTER TABLE "BookReview" ADD CONSTRAINT "BookReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
