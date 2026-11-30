-- CreateEnum
CREATE TYPE "SessionKind" AS ENUM ('ADMIN', 'CUSTOMER');

-- CreateEnum
CREATE TYPE "AttributeType" AS ENUM ('select', 'text', 'textarea', 'date', 'file');

-- CreateEnum
CREATE TYPE "CouponType" AS ENUM ('percent', 'fixed', 'free_delivery');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('placed', 'proof_sent', 'proof_approved', 'confirmed', 'processing', 'ready', 'shipped', 'delivered', 'cancelled');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('razorpay', 'cod', 'upi', 'bank', 'shop');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('pending', 'paid', 'failed', 'refunded');

-- CreateEnum
CREATE TYPE "DeliveryMethod" AS ENUM ('pickup', 'local', 'courier');

-- CreateEnum
CREATE TYPE "ProofStatus" AS ENUM ('pending', 'approved', 'changes_requested');

-- CreateEnum
CREATE TYPE "QuoteStatus" AS ENUM ('new', 'contacted', 'quoted', 'won', 'lost');

-- CreateEnum
CREATE TYPE "NewsletterSubscriberStatus" AS ENUM ('SUBSCRIBED', 'UNSUBSCRIBED');

-- CreateEnum
CREATE TYPE "WhatsAppConsent" AS ENUM ('unknown', 'opted_in', 'opted_out');

-- CreateEnum
CREATE TYPE "WhatsAppCampaignStatus" AS ENUM ('draft', 'scheduled', 'sending', 'paused', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "WhatsAppRecipientStatus" AS ENUM ('pending', 'queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'skipped', 'unknown');

-- CreateTable
CREATE TABLE "roles" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "isOwner" BOOLEAN NOT NULL DEFAULT false,
    "permissions" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admins" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(191) NOT NULL,
    "phone" VARCHAR(15),
    "passwordHash" VARCHAR(255) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "roleId" INTEGER NOT NULL,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" SERIAL NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "kind" "SessionKind" NOT NULL,
    "adminId" INTEGER,
    "customerId" INTEGER,
    "ip" VARCHAR(45),
    "userAgent" VARCHAR(500),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_tokens" (
    "id" SERIAL NOT NULL,
    "adminId" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" SERIAL NOT NULL,
    "kind" "SessionKind" NOT NULL,
    "email" VARCHAR(191) NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_codes" (
    "id" SERIAL NOT NULL,
    "phone" VARCHAR(15) NOT NULL,
    "codeHash" VARCHAR(255) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "otp_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mobile_pairing_codes" (
    "id" SERIAL NOT NULL,
    "adminId" INTEGER NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mobile_pairing_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_tokens" (
    "id" SERIAL NOT NULL,
    "adminId" INTEGER NOT NULL,
    "token" VARCHAR(500) NOT NULL,
    "platform" VARCHAR(20),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "device_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_notifications" (
    "id" SERIAL NOT NULL,
    "adminId" INTEGER NOT NULL,
    "title" VARCHAR(191) NOT NULL,
    "body" VARCHAR(500),
    "icon" VARCHAR(20) NOT NULL DEFAULT 'order',
    "url" VARCHAR(255),
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(191),
    "phone" VARCHAR(15),
    "company" VARCHAR(191),
    "gstin" VARCHAR(20),
    "passwordHash" VARCHAR(255),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "emailVerifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "addresses" (
    "id" SERIAL NOT NULL,
    "customerId" INTEGER NOT NULL,
    "label" VARCHAR(40) NOT NULL DEFAULT 'Home',
    "name" VARCHAR(120),
    "phone" VARCHAR(15),
    "line" VARCHAR(500) NOT NULL,
    "city" VARCHAR(80),
    "state" VARCHAR(80),
    "pincode" VARCHAR(6) NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" SERIAL NOT NULL,
    "slug" VARCHAR(191) NOT NULL,
    "name" VARCHAR(191) NOT NULL,
    "blurb" VARCHAR(500),
    "image" VARCHAR(500),
    "translations" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" SERIAL NOT NULL,
    "categoryId" INTEGER NOT NULL,
    "slug" VARCHAR(191) NOT NULL,
    "name" VARCHAR(191) NOT NULL,
    "description" TEXT,
    "translations" JSONB,
    "minPrice" DECIMAL(10,2),
    "maxPrice" DECIMAL(10,2),
    "quantityDiscounts" JSONB,
    "image" VARCHAR(500),
    "gallery" JSONB,
    "options" JSONB,
    "customOptions" JSONB,
    "isQuote" BOOLEAN NOT NULL DEFAULT false,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "requiresShipping" BOOLEAN NOT NULL DEFAULT true,
    "allowsDesign" BOOLEAN NOT NULL DEFAULT false,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "hsnCode" VARCHAR(8),
    "gstRate" DECIMAL(5,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variants" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "sku" VARCHAR(64),
    "options" JSONB NOT NULL,
    "price" DECIMAL(10,2),
    "mrp" DECIMAL(10,2),
    "stockQty" INTEGER,
    "weightGrams" INTEGER,
    "image" VARCHAR(500),
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_combos" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "comboProductId" INTEGER NOT NULL,
    "discount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_combos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attributes" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "type" "AttributeType" NOT NULL DEFAULT 'select',
    "multiple" BOOLEAN NOT NULL DEFAULT false,
    "values" JSONB,
    "translations" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attributes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "carts" (
    "id" SERIAL NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "customerId" INTEGER,
    "items" JSONB NOT NULL,
    "couponCode" VARCHAR(40),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "carts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupons" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "description" VARCHAR(191),
    "type" "CouponType" NOT NULL,
    "value" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "maxDiscount" DECIMAL(10,2),
    "minOrder" DECIMAL(10,2),
    "categoryIds" JSONB,
    "firstOrderOnly" BOOLEAN NOT NULL DEFAULT false,
    "perCustomer" INTEGER,
    "usageLimit" INTEGER,
    "startsAt" DATE,
    "expiresAt" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" SERIAL NOT NULL,
    "number" VARCHAR(20) NOT NULL,
    "customerId" INTEGER,
    "customerName" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(15) NOT NULL,
    "email" VARCHAR(191),
    "company" VARCHAR(191),
    "gstin" VARCHAR(20),
    "status" "OrderStatus" NOT NULL DEFAULT 'placed',
    "subtotal" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "couponCode" VARCHAR(40),
    "discount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "deliveryMethod" "DeliveryMethod" NOT NULL,
    "deliveryFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "codFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "designFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "hasQuote" BOOLEAN NOT NULL DEFAULT false,
    "address" JSONB,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'pending',
    "paymentReference" VARCHAR(191),
    "razorpayOrderId" VARCHAR(191),
    "paidAt" TIMESTAMP(3),
    "courierProvider" VARCHAR(30),
    "courierOrderRef" VARCHAR(60),
    "courierShipmentRef" VARCHAR(60),
    "courierAwb" VARCHAR(60),
    "courierName" VARCHAR(120),
    "courierStatus" VARCHAR(120),
    "courierCharge" DECIMAL(10,2),
    "courierLabelUrl" VARCHAR(500),
    "courierTrackingUrl" VARCHAR(500),
    "courierAttempts" INTEGER NOT NULL DEFAULT 0,
    "source" VARCHAR(20) NOT NULL DEFAULT 'web',
    "adminNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "productId" INTEGER,
    "variantId" INTEGER,
    "name" VARCHAR(191) NOT NULL,
    "sku" VARCHAR(64),
    "summary" VARCHAR(1000),
    "notes" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(10,2),
    "price" DECIMAL(10,2),
    "gstRate" DECIMAL(5,2),
    "hsnCode" VARCHAR(8),
    "config" JSONB,
    "files" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_status_histories" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "status" "OrderStatus" NOT NULL,
    "note" VARCHAR(500),
    "by" VARCHAR(80),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_proofs" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "filePath" VARCHAR(500) NOT NULL,
    "note" VARCHAR(500),
    "status" "ProofStatus" NOT NULL DEFAULT 'pending',
    "customerComment" TEXT,
    "respondedAt" TIMESTAMP(3),
    "uploadedBy" VARCHAR(80),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_requests" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(15),
    "email" VARCHAR(191),
    "categoryId" INTEGER,
    "productId" INTEGER,
    "subject" VARCHAR(191),
    "quantity" VARCHAR(60),
    "neededBy" DATE,
    "details" TEXT,
    "status" "QuoteStatus" NOT NULL DEFAULT 'new',
    "source" VARCHAR(20) NOT NULL DEFAULT 'web',
    "socialContactId" INTEGER,
    "quotedAmount" DECIMAL(10,2),
    "adminNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quote_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "testimonials" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "location" VARCHAR(120),
    "message" TEXT NOT NULL,
    "rating" INTEGER NOT NULL DEFAULT 5,
    "photo" VARCHAR(500),
    "givenOn" DATE,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "testimonials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "newsletter_subscribers" (
    "id" SERIAL NOT NULL,
    "email" VARCHAR(191) NOT NULL,
    "status" "NewsletterSubscriberStatus" NOT NULL DEFAULT 'SUBSCRIBED',
    "consentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unsubscribedAt" TIMESTAMP(3),
    "source" VARCHAR(32) NOT NULL DEFAULT 'website_footer',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "newsletter_subscribers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "key" VARCHAR(100) NOT NULL,
    "value" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "social_channels" (
    "id" SERIAL NOT NULL,
    "source" VARCHAR(20) NOT NULL,
    "providerAccountId" VARCHAR(191),
    "webhookId" VARCHAR(191),
    "name" VARCHAR(191),
    "username" VARCHAR(191),
    "accessToken" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "status" VARCHAR(20) NOT NULL DEFAULT 'disconnected',
    "metadata" JSONB,
    "lastError" VARCHAR(1000),
    "lastWebhookAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_media" (
    "id" SERIAL NOT NULL,
    "channelId" INTEGER NOT NULL,
    "providerMediaId" VARCHAR(191) NOT NULL,
    "mediaType" VARCHAR(30),
    "caption" TEXT,
    "mediaUrl" TEXT,
    "thumbnailUrl" TEXT,
    "permalink" VARCHAR(500),
    "postedAt" TIMESTAMP(3),
    "productId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_contacts" (
    "id" SERIAL NOT NULL,
    "channelId" INTEGER NOT NULL,
    "providerUserId" VARCHAR(191) NOT NULL,
    "name" VARCHAR(191),
    "username" VARCHAR(191),
    "profilePic" TEXT,
    "customerId" INTEGER,
    "phone" VARCHAR(15),
    "botPausedUntil" TIMESTAMP(3),
    "optedOut" BOOLEAN NOT NULL DEFAULT false,
    "isStarred" BOOLEAN NOT NULL DEFAULT false,
    "isDone" BOOLEAN NOT NULL DEFAULT false,
    "tags" JSONB,
    "notes" TEXT,
    "lastInboundAt" TIMESTAMP(3),
    "lastMessageAt" TIMESTAMP(3),
    "unreadCount" INTEGER NOT NULL DEFAULT 0,
    "lastMessagePreview" VARCHAR(200),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_messages" (
    "id" SERIAL NOT NULL,
    "contactId" INTEGER NOT NULL,
    "direction" VARCHAR(3) NOT NULL,
    "mid" VARCHAR(191),
    "text" TEXT,
    "payload" JSONB,
    "sentBy" VARCHAR(40),
    "status" VARCHAR(20) NOT NULL DEFAULT 'sent',
    "error" VARCHAR(1000),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_comments" (
    "id" SERIAL NOT NULL,
    "channelId" INTEGER NOT NULL,
    "contactId" INTEGER,
    "providerCommentId" VARCHAR(191) NOT NULL,
    "providerMediaId" VARCHAR(191),
    "fromName" VARCHAR(191),
    "text" TEXT,
    "status" VARCHAR(20) NOT NULL DEFAULT 'new',
    "replyText" TEXT,
    "dmSent" BOOLEAN NOT NULL DEFAULT false,
    "repliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automations" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(191) NOT NULL,
    "trigger" VARCHAR(20) NOT NULL,
    "channel" VARCHAR(20) NOT NULL DEFAULT 'both',
    "mediaId" INTEGER,
    "matchAny" BOOLEAN NOT NULL DEFAULT false,
    "keywords" JSONB,
    "publicReplies" JSONB,
    "dmMessage" TEXT,
    "productId" INTEGER,
    "createQuote" BOOLEAN NOT NULL DEFAULT false,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(10) NOT NULL DEFAULT 'active',
    "oncePerUser" BOOLEAN NOT NULL DEFAULT false,
    "runsCount" INTEGER NOT NULL DEFAULT 0,
    "lastRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_rules" (
    "id" SERIAL NOT NULL,
    "automationId" INTEGER NOT NULL,
    "name" VARCHAR(191),
    "position" INTEGER NOT NULL DEFAULT 0,
    "matchAny" BOOLEAN NOT NULL DEFAULT false,
    "keywords" JSONB,
    "publicReplyEnabled" BOOLEAN NOT NULL DEFAULT false,
    "publicReplies" JSONB,
    "dmEnabled" BOOLEAN NOT NULL DEFAULT false,
    "dmMessage" TEXT,
    "productId" INTEGER,
    "createQuote" BOOLEAN NOT NULL DEFAULT false,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automation_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_runs" (
    "id" SERIAL NOT NULL,
    "automationId" INTEGER,
    "ruleId" INTEGER,
    "contactId" INTEGER,
    "triggerType" VARCHAR(20) NOT NULL,
    "triggerId" VARCHAR(191) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'running',
    "actions" JSONB,
    "error" VARCHAR(1000),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automation_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_accounts" (
    "id" SERIAL NOT NULL,
    "wabaId" VARCHAR(64) NOT NULL,
    "phoneNumberId" VARCHAR(64) NOT NULL,
    "displayPhone" VARCHAR(30),
    "verifiedName" VARCHAR(191),
    "accessToken" TEXT,
    "qualityRating" VARCHAR(20),
    "messagingLimitTier" VARCHAR(30),
    "nameStatus" VARCHAR(30),
    "status" VARCHAR(20) NOT NULL DEFAULT 'connected',
    "envHash" VARCHAR(64),
    "metadata" JSONB,
    "lastError" VARCHAR(1000),
    "lastSyncedAt" TIMESTAMP(3),
    "lastWebhookAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_contacts" (
    "id" SERIAL NOT NULL,
    "phoneE164" VARCHAR(16) NOT NULL,
    "name" VARCHAR(191),
    "customerId" INTEGER,
    "consentStatus" "WhatsAppConsent" NOT NULL DEFAULT 'unknown',
    "consentSource" VARCHAR(30),
    "consentAt" TIMESTAMP(3),
    "consentNote" VARCHAR(500),
    "optedOutAt" TIMESTAMP(3),
    "optOutReason" VARCHAR(255),
    "isInvalid" BOOLEAN NOT NULL DEFAULT false,
    "customFields" JSONB,
    "lastInboundAt" TIMESTAMP(3),
    "lastMessageAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_groups" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(191) NOT NULL,
    "description" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_templates" (
    "id" SERIAL NOT NULL,
    "metaTemplateId" VARCHAR(64) NOT NULL,
    "name" VARCHAR(191) NOT NULL,
    "language" VARCHAR(15) NOT NULL,
    "category" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "parameterFormat" VARCHAR(12) NOT NULL DEFAULT 'POSITIONAL',
    "qualityScore" VARCHAR(20),
    "rejectedReason" VARCHAR(255),
    "components" JSONB,
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_campaigns" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(191) NOT NULL,
    "templateId" INTEGER,
    "status" "WhatsAppCampaignStatus" NOT NULL DEFAULT 'draft',
    "pausedReason" VARCHAR(255),
    "audience" JSONB,
    "variables" JSONB,
    "headerMediaPath" VARCHAR(500),
    "scheduledAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdById" INTEGER,
    "recipientsCount" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "deliveredCount" INTEGER NOT NULL DEFAULT 0,
    "readCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "repliesCount" INTEGER NOT NULL DEFAULT 0,
    "estimatedCost" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "actualCost" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "taxPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "rateSnapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_campaign_recipients" (
    "id" SERIAL NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "contactId" INTEGER NOT NULL,
    "phoneE164" VARCHAR(16) NOT NULL,
    "status" "WhatsAppRecipientStatus" NOT NULL DEFAULT 'pending',
    "wamid" VARCHAR(191),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3),
    "queuedAt" TIMESTAMP(3),
    "errorCode" VARCHAR(20),
    "errorTitle" VARCHAR(500),
    "pricingCategory" VARCHAR(30),
    "billable" BOOLEAN NOT NULL DEFAULT false,
    "cost" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "repliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_campaign_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_messages" (
    "id" SERIAL NOT NULL,
    "contactId" INTEGER NOT NULL,
    "recipientId" INTEGER,
    "direction" VARCHAR(3) NOT NULL,
    "wamid" VARCHAR(191),
    "type" VARCHAR(20) NOT NULL DEFAULT 'text',
    "text" TEXT,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_daily_spend" (
    "id" SERIAL NOT NULL,
    "day" DATE NOT NULL,
    "pricingCategory" VARCHAR(40) NOT NULL,
    "volume" INTEGER NOT NULL DEFAULT 0,
    "cost" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_daily_spend_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_activity_logs" (
    "id" SERIAL NOT NULL,
    "adminId" INTEGER,
    "campaignId" INTEGER,
    "event" VARCHAR(40) NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "properties" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_WhatsAppContactToWhatsAppGroup" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_WhatsAppContactToWhatsAppGroup_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "admins_email_key" ON "admins"("email");

-- CreateIndex
CREATE INDEX "admins_roleId_idx" ON "admins"("roleId");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_tokenHash_key" ON "sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "sessions_adminId_idx" ON "sessions"("adminId");

-- CreateIndex
CREATE INDEX "sessions_customerId_idx" ON "sessions"("customerId");

-- CreateIndex
CREATE INDEX "sessions_expiresAt_idx" ON "sessions"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "api_tokens_tokenHash_key" ON "api_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "api_tokens_adminId_idx" ON "api_tokens"("adminId");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_tokenHash_key" ON "password_reset_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_email_idx" ON "password_reset_tokens"("email");

-- CreateIndex
CREATE INDEX "otp_codes_phone_idx" ON "otp_codes"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "mobile_pairing_codes_code_key" ON "mobile_pairing_codes"("code");

-- CreateIndex
CREATE INDEX "mobile_pairing_codes_adminId_idx" ON "mobile_pairing_codes"("adminId");

-- CreateIndex
CREATE UNIQUE INDEX "device_tokens_adminId_token_key" ON "device_tokens"("adminId", "token");

-- CreateIndex
CREATE INDEX "admin_notifications_adminId_readAt_idx" ON "admin_notifications"("adminId", "readAt");

-- CreateIndex
CREATE UNIQUE INDEX "customers_email_key" ON "customers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "customers_phone_key" ON "customers"("phone");

-- CreateIndex
CREATE INDEX "addresses_customerId_idx" ON "addresses"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE INDEX "categories_isActive_sortOrder_idx" ON "categories"("isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");

-- CreateIndex
CREATE INDEX "products_categoryId_idx" ON "products"("categoryId");

-- CreateIndex
CREATE INDEX "products_isAvailable_isFeatured_idx" ON "products"("isAvailable", "isFeatured");

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_sku_key" ON "product_variants"("sku");

-- CreateIndex
CREATE INDEX "product_variants_productId_sortOrder_idx" ON "product_variants"("productId", "sortOrder");

-- CreateIndex
CREATE INDEX "product_combos_comboProductId_idx" ON "product_combos"("comboProductId");

-- CreateIndex
CREATE UNIQUE INDEX "product_combos_productId_comboProductId_key" ON "product_combos"("productId", "comboProductId");

-- CreateIndex
CREATE INDEX "attributes_isActive_sortOrder_idx" ON "attributes"("isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "carts_tokenHash_key" ON "carts"("tokenHash");

-- CreateIndex
CREATE INDEX "carts_customerId_idx" ON "carts"("customerId");

-- CreateIndex
CREATE INDEX "carts_updatedAt_idx" ON "carts"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

-- CreateIndex
CREATE UNIQUE INDEX "orders_number_key" ON "orders"("number");

-- CreateIndex
CREATE INDEX "orders_customerId_idx" ON "orders"("customerId");

-- CreateIndex
CREATE INDEX "orders_phone_idx" ON "orders"("phone");

-- CreateIndex
CREATE INDEX "orders_status_idx" ON "orders"("status");

-- CreateIndex
CREATE INDEX "orders_paymentStatus_idx" ON "orders"("paymentStatus");

-- CreateIndex
CREATE INDEX "orders_couponCode_idx" ON "orders"("couponCode");

-- CreateIndex
CREATE INDEX "orders_razorpayOrderId_idx" ON "orders"("razorpayOrderId");

-- CreateIndex
CREATE INDEX "orders_courierAwb_idx" ON "orders"("courierAwb");

-- CreateIndex
CREATE INDEX "orders_createdAt_idx" ON "orders"("createdAt");

-- CreateIndex
CREATE INDEX "order_items_orderId_idx" ON "order_items"("orderId");

-- CreateIndex
CREATE INDEX "order_items_productId_idx" ON "order_items"("productId");

-- CreateIndex
CREATE INDEX "order_status_histories_orderId_idx" ON "order_status_histories"("orderId");

-- CreateIndex
CREATE INDEX "order_proofs_orderId_idx" ON "order_proofs"("orderId");

-- CreateIndex
CREATE INDEX "quote_requests_status_idx" ON "quote_requests"("status");

-- CreateIndex
CREATE INDEX "quote_requests_categoryId_idx" ON "quote_requests"("categoryId");

-- CreateIndex
CREATE INDEX "quote_requests_productId_idx" ON "quote_requests"("productId");

-- CreateIndex
CREATE INDEX "quote_requests_socialContactId_idx" ON "quote_requests"("socialContactId");

-- CreateIndex
CREATE UNIQUE INDEX "newsletter_subscribers_email_key" ON "newsletter_subscribers"("email");

-- CreateIndex
CREATE INDEX "newsletter_subscribers_status_consentAt_idx" ON "newsletter_subscribers"("status", "consentAt");

-- CreateIndex
CREATE INDEX "newsletter_subscribers_createdAt_idx" ON "newsletter_subscribers"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "social_channels_source_key" ON "social_channels"("source");

-- CreateIndex
CREATE INDEX "social_channels_webhookId_idx" ON "social_channels"("webhookId");

-- CreateIndex
CREATE UNIQUE INDEX "social_media_providerMediaId_key" ON "social_media"("providerMediaId");

-- CreateIndex
CREATE INDEX "social_media_channelId_idx" ON "social_media"("channelId");

-- CreateIndex
CREATE INDEX "social_media_productId_idx" ON "social_media"("productId");

-- CreateIndex
CREATE INDEX "social_contacts_customerId_idx" ON "social_contacts"("customerId");

-- CreateIndex
CREATE INDEX "social_contacts_lastMessageAt_idx" ON "social_contacts"("lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "social_contacts_channelId_providerUserId_key" ON "social_contacts"("channelId", "providerUserId");

-- CreateIndex
CREATE UNIQUE INDEX "social_messages_mid_key" ON "social_messages"("mid");

-- CreateIndex
CREATE INDEX "social_messages_contactId_idx" ON "social_messages"("contactId");

-- CreateIndex
CREATE UNIQUE INDEX "social_comments_providerCommentId_key" ON "social_comments"("providerCommentId");

-- CreateIndex
CREATE INDEX "social_comments_channelId_idx" ON "social_comments"("channelId");

-- CreateIndex
CREATE INDEX "social_comments_contactId_idx" ON "social_comments"("contactId");

-- CreateIndex
CREATE INDEX "social_comments_providerMediaId_idx" ON "social_comments"("providerMediaId");

-- CreateIndex
CREATE INDEX "automations_mediaId_idx" ON "automations"("mediaId");

-- CreateIndex
CREATE INDEX "automations_status_idx" ON "automations"("status");

-- CreateIndex
CREATE INDEX "automation_rules_automationId_idx" ON "automation_rules"("automationId");

-- CreateIndex
CREATE INDEX "automation_runs_automationId_idx" ON "automation_runs"("automationId");

-- CreateIndex
CREATE INDEX "automation_runs_ruleId_idx" ON "automation_runs"("ruleId");

-- CreateIndex
CREATE INDEX "automation_runs_contactId_idx" ON "automation_runs"("contactId");

-- CreateIndex
CREATE UNIQUE INDEX "automation_runs_triggerType_triggerId_key" ON "automation_runs"("triggerType", "triggerId");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_accounts_phoneNumberId_key" ON "whatsapp_accounts"("phoneNumberId");

-- CreateIndex
CREATE INDEX "whatsapp_accounts_wabaId_idx" ON "whatsapp_accounts"("wabaId");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_contacts_phoneE164_key" ON "whatsapp_contacts"("phoneE164");

-- CreateIndex
CREATE INDEX "whatsapp_contacts_consentStatus_idx" ON "whatsapp_contacts"("consentStatus");

-- CreateIndex
CREATE INDEX "whatsapp_contacts_isInvalid_idx" ON "whatsapp_contacts"("isInvalid");

-- CreateIndex
CREATE INDEX "whatsapp_contacts_customerId_idx" ON "whatsapp_contacts"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_groups_name_key" ON "whatsapp_groups"("name");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_templates_metaTemplateId_key" ON "whatsapp_templates"("metaTemplateId");

-- CreateIndex
CREATE INDEX "whatsapp_templates_status_idx" ON "whatsapp_templates"("status");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_templates_name_language_key" ON "whatsapp_templates"("name", "language");

-- CreateIndex
CREATE INDEX "whatsapp_campaigns_status_idx" ON "whatsapp_campaigns"("status");

-- CreateIndex
CREATE INDEX "whatsapp_campaigns_scheduledAt_idx" ON "whatsapp_campaigns"("scheduledAt");

-- CreateIndex
CREATE INDEX "whatsapp_campaigns_templateId_idx" ON "whatsapp_campaigns"("templateId");

-- CreateIndex
CREATE INDEX "whatsapp_campaigns_createdById_idx" ON "whatsapp_campaigns"("createdById");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_campaign_recipients_wamid_key" ON "whatsapp_campaign_recipients"("wamid");

-- CreateIndex
CREATE INDEX "whatsapp_campaign_recipients_campaignId_status_idx" ON "whatsapp_campaign_recipients"("campaignId", "status");

-- CreateIndex
CREATE INDEX "whatsapp_campaign_recipients_contactId_sentAt_idx" ON "whatsapp_campaign_recipients"("contactId", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_campaign_recipients_campaignId_contactId_key" ON "whatsapp_campaign_recipients"("campaignId", "contactId");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_messages_wamid_key" ON "whatsapp_messages"("wamid");

-- CreateIndex
CREATE INDEX "whatsapp_messages_contactId_idx" ON "whatsapp_messages"("contactId");

-- CreateIndex
CREATE INDEX "whatsapp_messages_recipientId_idx" ON "whatsapp_messages"("recipientId");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_daily_spend_day_pricingCategory_key" ON "whatsapp_daily_spend"("day", "pricingCategory");

-- CreateIndex
CREATE INDEX "whatsapp_activity_logs_event_idx" ON "whatsapp_activity_logs"("event");

-- CreateIndex
CREATE INDEX "whatsapp_activity_logs_createdAt_idx" ON "whatsapp_activity_logs"("createdAt");

-- CreateIndex
CREATE INDEX "whatsapp_activity_logs_adminId_idx" ON "whatsapp_activity_logs"("adminId");

-- CreateIndex
CREATE INDEX "whatsapp_activity_logs_campaignId_idx" ON "whatsapp_activity_logs"("campaignId");

-- CreateIndex
CREATE INDEX "_WhatsAppContactToWhatsAppGroup_B_index" ON "_WhatsAppContactToWhatsAppGroup"("B");

-- AddForeignKey
ALTER TABLE "admins" ADD CONSTRAINT "admins_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_pairing_codes" ADD CONSTRAINT "mobile_pairing_codes_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_tokens" ADD CONSTRAINT "device_tokens_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_notifications" ADD CONSTRAINT "admin_notifications_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_combos" ADD CONSTRAINT "product_combos_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_combos" ADD CONSTRAINT "product_combos_comboProductId_fkey" FOREIGN KEY ("comboProductId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_histories" ADD CONSTRAINT "order_status_histories_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_proofs" ADD CONSTRAINT "order_proofs_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_socialContactId_fkey" FOREIGN KEY ("socialContactId") REFERENCES "social_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_media" ADD CONSTRAINT "social_media_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "social_channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_media" ADD CONSTRAINT "social_media_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_contacts" ADD CONSTRAINT "social_contacts_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "social_channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_contacts" ADD CONSTRAINT "social_contacts_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_messages" ADD CONSTRAINT "social_messages_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "social_contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_comments" ADD CONSTRAINT "social_comments_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "social_channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_comments" ADD CONSTRAINT "social_comments_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "social_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automations" ADD CONSTRAINT "automations_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "social_media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automations" ADD CONSTRAINT "automations_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_rules" ADD CONSTRAINT "automation_rules_automationId_fkey" FOREIGN KEY ("automationId") REFERENCES "automations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_rules" ADD CONSTRAINT "automation_rules_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_runs" ADD CONSTRAINT "automation_runs_automationId_fkey" FOREIGN KEY ("automationId") REFERENCES "automations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_runs" ADD CONSTRAINT "automation_runs_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "automation_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_runs" ADD CONSTRAINT "automation_runs_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "social_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_contacts" ADD CONSTRAINT "whatsapp_contacts_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_campaigns" ADD CONSTRAINT "whatsapp_campaigns_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "whatsapp_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_campaigns" ADD CONSTRAINT "whatsapp_campaigns_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_campaign_recipients" ADD CONSTRAINT "whatsapp_campaign_recipients_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "whatsapp_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_campaign_recipients" ADD CONSTRAINT "whatsapp_campaign_recipients_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "whatsapp_contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "whatsapp_contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "whatsapp_campaign_recipients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_activity_logs" ADD CONSTRAINT "whatsapp_activity_logs_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_activity_logs" ADD CONSTRAINT "whatsapp_activity_logs_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "whatsapp_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_WhatsAppContactToWhatsAppGroup" ADD CONSTRAINT "_WhatsAppContactToWhatsAppGroup_A_fkey" FOREIGN KEY ("A") REFERENCES "whatsapp_contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_WhatsAppContactToWhatsAppGroup" ADD CONSTRAINT "_WhatsAppContactToWhatsAppGroup_B_fkey" FOREIGN KEY ("B") REFERENCES "whatsapp_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
