UPDATE "Book" SET "offerKind" = 'VALLEY_CLINIC' WHERE title = 'Bhagavad Gita' AND "offerKind" = 'NONE';
UPDATE "Book" SET "offerKind" = 'SPONSOR_GENZ' WHERE title = 'Kalki Purana' AND "offerKind" = 'NONE';

UPDATE "Video"
SET "isFeatured" = true
WHERE id = (
  SELECT id FROM "Video"
  WHERE "deletedAt" IS NULL AND published = true
  ORDER BY "sortOrder" ASC, "createdAt" DESC
  LIMIT 1
);
