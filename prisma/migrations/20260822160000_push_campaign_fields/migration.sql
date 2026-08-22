ALTER TABLE "PushCampaign" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';
ALTER TABLE "PushCampaign" ADD COLUMN "linkType" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "PushCampaign" ADD COLUMN "linkTarget" TEXT;
ALTER TABLE "PushCampaign" ADD COLUMN "imageUrl" TEXT;
ALTER TABLE "PushCampaign" ADD COLUMN "scheduledAt" TIMESTAMP(3);
