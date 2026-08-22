-- CreateEnum
CREATE TYPE "BookType" AS ENUM ('PHYSICAL', 'DIGITAL');

-- AlterTable
ALTER TABLE "Book" ADD COLUMN "type" "BookType" NOT NULL DEFAULT 'PHYSICAL';
ALTER TABLE "Book" ADD COLUMN "description" TEXT;
ALTER TABLE "Book" ADD COLUMN "shortDetails" TEXT;
ALTER TABLE "Book" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';

-- CreateTable
CREATE TABLE "BookChapter" (
    "id" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "chapterNo" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT,
    "contentUrl" TEXT,
    "language" TEXT NOT NULL DEFAULT 'en',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookChapter_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "BookOrder" ADD COLUMN "membershipGrantedAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "BookChapter_bookId_chapterNo_key" ON "BookChapter"("bookId", "chapterNo");
CREATE INDEX "BookChapter_bookId_idx" ON "BookChapter"("bookId");
CREATE INDEX "Book_type_idx" ON "Book"("type");

-- AddForeignKey
ALTER TABLE "BookChapter" ADD CONSTRAINT "BookChapter_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;
