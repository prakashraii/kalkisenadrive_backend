ALTER TABLE "Clinic" ADD COLUMN "publicId" TEXT;
ALTER TABLE "Clinic" ADD COLUMN "email" TEXT;
ALTER TABLE "Clinic" ADD COLUMN "mapUrl" TEXT;

WITH numbered AS (
  SELECT id, 'ID' || LPAD(ROW_NUMBER() OVER (ORDER BY "createdAt")::text, 3, '0') AS pid
  FROM "Clinic"
)
UPDATE "Clinic" c
SET "publicId" = n.pid
FROM numbered n
WHERE c.id = n.id;

ALTER TABLE "Clinic" ALTER COLUMN "publicId" SET NOT NULL;
CREATE UNIQUE INDEX "Clinic_publicId_key" ON "Clinic"("publicId");
