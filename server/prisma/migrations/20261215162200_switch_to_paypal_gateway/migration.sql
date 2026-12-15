-- Rename Stripe-specific columns to generic payment gateway columns (lossless)
ALTER TABLE "Order" RENAME COLUMN "stripeSessionId" TO "paymentSessionId";
ALTER TABLE "Order" RENAME COLUMN "stripePaymentIntentId" TO "paymentCaptureId";

-- Rename unique index to match Prisma naming convention
ALTER INDEX "Order_stripeSessionId_key" RENAME TO "Order_paymentSessionId_key";
