-- CreateTable
CREATE TABLE `roles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(60) NOT NULL,
    `isOwner` BOOLEAN NOT NULL DEFAULT false,
    `permissions` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `roles_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `admins` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(15) NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `roleId` INTEGER NOT NULL,
    `lastLoginAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `admins_email_key`(`email`),
    INDEX `admins_roleId_idx`(`roleId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sessions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tokenHash` CHAR(64) NOT NULL,
    `kind` ENUM('ADMIN', 'CUSTOMER') NOT NULL,
    `adminId` INTEGER NULL,
    `customerId` INTEGER NULL,
    `ip` VARCHAR(45) NULL,
    `userAgent` VARCHAR(500) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `sessions_tokenHash_key`(`tokenHash`),
    INDEX `sessions_adminId_idx`(`adminId`),
    INDEX `sessions_customerId_idx`(`customerId`),
    INDEX `sessions_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `api_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `adminId` INTEGER NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `lastUsedAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `api_tokens_tokenHash_key`(`tokenHash`),
    INDEX `api_tokens_adminId_idx`(`adminId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `password_reset_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kind` ENUM('ADMIN', 'CUSTOMER') NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `password_reset_tokens_tokenHash_key`(`tokenHash`),
    INDEX `password_reset_tokens_email_idx`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `otp_codes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `phone` VARCHAR(15) NOT NULL,
    `codeHash` VARCHAR(255) NOT NULL,
    `attempts` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `otp_codes_phone_idx`(`phone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `mobile_pairing_codes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `adminId` INTEGER NOT NULL,
    `code` VARCHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `consumedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `mobile_pairing_codes_code_key`(`code`),
    INDEX `mobile_pairing_codes_adminId_idx`(`adminId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `device_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `adminId` INTEGER NOT NULL,
    `token` VARCHAR(500) NOT NULL,
    `platform` VARCHAR(20) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `device_tokens_adminId_token_key`(`adminId`, `token`(191)),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customers` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(191) NULL,
    `phone` VARCHAR(15) NULL,
    `company` VARCHAR(191) NULL,
    `gstin` VARCHAR(20) NULL,
    `passwordHash` VARCHAR(255) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `emailVerifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `customers_email_key`(`email`),
    UNIQUE INDEX `customers_phone_key`(`phone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `addresses` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `customerId` INTEGER NOT NULL,
    `label` VARCHAR(40) NOT NULL DEFAULT 'Home',
    `name` VARCHAR(120) NULL,
    `phone` VARCHAR(15) NULL,
    `line` VARCHAR(500) NOT NULL,
    `city` VARCHAR(80) NULL,
    `state` VARCHAR(80) NULL,
    `pincode` VARCHAR(6) NOT NULL,
    `isDefault` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `addresses_customerId_idx`(`customerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categories` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `blurb` VARCHAR(500) NULL,
    `image` VARCHAR(500) NULL,
    `translations` JSON NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `categories_slug_key`(`slug`),
    INDEX `categories_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `products` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `categoryId` INTEGER NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `translations` JSON NULL,
    `minPrice` DECIMAL(10, 2) NULL,
    `maxPrice` DECIMAL(10, 2) NULL,
    `quantityDiscounts` JSON NULL,
    `image` VARCHAR(500) NULL,
    `gallery` JSON NULL,
    `options` JSON NULL,
    `customOptions` JSON NULL,
    `isQuote` BOOLEAN NOT NULL DEFAULT false,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `requiresShipping` BOOLEAN NOT NULL DEFAULT true,
    `allowsDesign` BOOLEAN NOT NULL DEFAULT false,
    `isAvailable` BOOLEAN NOT NULL DEFAULT true,
    `hsnCode` VARCHAR(8) NULL,
    `gstRate` DECIMAL(5, 2) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `products_slug_key`(`slug`),
    INDEX `products_categoryId_idx`(`categoryId`),
    INDEX `products_isAvailable_isFeatured_idx`(`isAvailable`, `isFeatured`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_variants` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `productId` INTEGER NOT NULL,
    `sku` VARCHAR(64) NULL,
    `options` JSON NOT NULL,
    `price` DECIMAL(10, 2) NULL,
    `mrp` DECIMAL(10, 2) NULL,
    `stockQty` INTEGER NULL,
    `weightGrams` INTEGER UNSIGNED NULL,
    `image` VARCHAR(500) NULL,
    `isAvailable` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `product_variants_sku_key`(`sku`),
    INDEX `product_variants_productId_sortOrder_idx`(`productId`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `product_combos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `productId` INTEGER NOT NULL,
    `comboProductId` INTEGER NOT NULL,
    `discount` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `product_combos_comboProductId_idx`(`comboProductId`),
    UNIQUE INDEX `product_combos_productId_comboProductId_key`(`productId`, `comboProductId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attributes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `type` ENUM('select', 'text', 'textarea', 'date', 'file') NOT NULL DEFAULT 'select',
    `multiple` BOOLEAN NOT NULL DEFAULT false,
    `values` JSON NULL,
    `translations` JSON NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `attributes_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `coupons` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(40) NOT NULL,
    `description` VARCHAR(191) NULL,
    `type` ENUM('percent', 'fixed', 'free_delivery') NOT NULL,
    `value` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `maxDiscount` DECIMAL(10, 2) NULL,
    `minOrder` DECIMAL(10, 2) NULL,
    `categoryIds` JSON NULL,
    `firstOrderOnly` BOOLEAN NOT NULL DEFAULT false,
    `perCustomer` INTEGER UNSIGNED NULL,
    `usageLimit` INTEGER UNSIGNED NULL,
    `startsAt` DATE NULL,
    `expiresAt` DATE NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isPublic` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `coupons_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `orders` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `number` VARCHAR(20) NOT NULL,
    `customerId` INTEGER NULL,
    `customerName` VARCHAR(120) NOT NULL,
    `phone` VARCHAR(15) NOT NULL,
    `email` VARCHAR(191) NULL,
    `company` VARCHAR(191) NULL,
    `gstin` VARCHAR(20) NULL,
    `status` ENUM('placed', 'proof_sent', 'proof_approved', 'confirmed', 'processing', 'ready', 'shipped', 'delivered', 'cancelled') NOT NULL DEFAULT 'placed',
    `subtotal` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `couponCode` VARCHAR(40) NULL,
    `discount` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `deliveryMethod` ENUM('pickup', 'local', 'courier') NOT NULL,
    `deliveryFee` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `codFee` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `designFee` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `total` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `hasQuote` BOOLEAN NOT NULL DEFAULT false,
    `address` JSON NULL,
    `paymentMethod` ENUM('razorpay', 'cod', 'upi', 'bank', 'shop') NOT NULL,
    `paymentStatus` ENUM('pending', 'paid', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
    `paymentReference` VARCHAR(191) NULL,
    `razorpayOrderId` VARCHAR(191) NULL,
    `paidAt` DATETIME(3) NULL,
    `courierProvider` VARCHAR(30) NULL,
    `courierOrderRef` VARCHAR(60) NULL,
    `courierShipmentRef` VARCHAR(60) NULL,
    `courierAwb` VARCHAR(60) NULL,
    `courierName` VARCHAR(120) NULL,
    `courierStatus` VARCHAR(120) NULL,
    `courierCharge` DECIMAL(10, 2) NULL,
    `courierLabelUrl` VARCHAR(500) NULL,
    `courierTrackingUrl` VARCHAR(500) NULL,
    `courierAttempts` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    `source` VARCHAR(20) NOT NULL DEFAULT 'web',
    `adminNotes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `orders_number_key`(`number`),
    INDEX `orders_customerId_idx`(`customerId`),
    INDEX `orders_phone_idx`(`phone`),
    INDEX `orders_status_idx`(`status`),
    INDEX `orders_paymentStatus_idx`(`paymentStatus`),
    INDEX `orders_couponCode_idx`(`couponCode`),
    INDEX `orders_razorpayOrderId_idx`(`razorpayOrderId`),
    INDEX `orders_courierAwb_idx`(`courierAwb`),
    INDEX `orders_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `orderId` INTEGER NOT NULL,
    `productId` INTEGER NULL,
    `variantId` INTEGER NULL,
    `name` VARCHAR(191) NOT NULL,
    `sku` VARCHAR(64) NULL,
    `summary` VARCHAR(1000) NULL,
    `notes` TEXT NULL,
    `quantity` INTEGER UNSIGNED NOT NULL DEFAULT 1,
    `unitPrice` DECIMAL(10, 2) NULL,
    `price` DECIMAL(10, 2) NULL,
    `gstRate` DECIMAL(5, 2) NULL,
    `hsnCode` VARCHAR(8) NULL,
    `config` JSON NULL,
    `files` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `order_items_orderId_idx`(`orderId`),
    INDEX `order_items_productId_idx`(`productId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_status_histories` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `orderId` INTEGER NOT NULL,
    `status` ENUM('placed', 'proof_sent', 'proof_approved', 'confirmed', 'processing', 'ready', 'shipped', 'delivered', 'cancelled') NOT NULL,
    `note` VARCHAR(500) NULL,
    `by` VARCHAR(80) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `order_status_histories_orderId_idx`(`orderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_proofs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `orderId` INTEGER NOT NULL,
    `filePath` VARCHAR(500) NOT NULL,
    `note` VARCHAR(500) NULL,
    `status` ENUM('pending', 'approved', 'changes_requested') NOT NULL DEFAULT 'pending',
    `customerComment` TEXT NULL,
    `respondedAt` DATETIME(3) NULL,
    `uploadedBy` VARCHAR(80) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `order_proofs_orderId_idx`(`orderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `quote_requests` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(120) NOT NULL,
    `phone` VARCHAR(15) NULL,
    `email` VARCHAR(191) NULL,
    `categoryId` INTEGER NULL,
    `productId` INTEGER NULL,
    `subject` VARCHAR(191) NULL,
    `quantity` VARCHAR(60) NULL,
    `neededBy` DATE NULL,
    `details` TEXT NULL,
    `status` ENUM('new', 'contacted', 'quoted', 'won', 'lost') NOT NULL DEFAULT 'new',
    `source` VARCHAR(20) NOT NULL DEFAULT 'web',
    `socialContactId` INTEGER NULL,
    `quotedAmount` DECIMAL(10, 2) NULL,
    `adminNotes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `quote_requests_status_idx`(`status`),
    INDEX `quote_requests_categoryId_idx`(`categoryId`),
    INDEX `quote_requests_productId_idx`(`productId`),
    INDEX `quote_requests_socialContactId_idx`(`socialContactId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `testimonials` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(120) NOT NULL,
    `location` VARCHAR(120) NULL,
    `message` TEXT NOT NULL,
    `rating` TINYINT UNSIGNED NOT NULL DEFAULT 5,
    `photo` VARCHAR(500) NULL,
    `givenOn` DATE NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `settings` (
    `key` VARCHAR(100) NOT NULL,
    `value` JSON NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `social_channels` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `source` VARCHAR(20) NOT NULL,
    `providerAccountId` VARCHAR(191) NULL,
    `webhookId` VARCHAR(191) NULL,
    `name` VARCHAR(191) NULL,
    `username` VARCHAR(191) NULL,
    `accessToken` TEXT NULL,
    `tokenExpiresAt` DATETIME(3) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'disconnected',
    `metadata` JSON NULL,
    `lastError` VARCHAR(1000) NULL,
    `lastWebhookAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `social_channels_source_key`(`source`),
    INDEX `social_channels_webhookId_idx`(`webhookId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `social_media` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `channelId` INTEGER NOT NULL,
    `providerMediaId` VARCHAR(191) NOT NULL,
    `mediaType` VARCHAR(30) NULL,
    `caption` TEXT NULL,
    `mediaUrl` TEXT NULL,
    `thumbnailUrl` TEXT NULL,
    `permalink` VARCHAR(500) NULL,
    `postedAt` DATETIME(3) NULL,
    `productId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `social_media_providerMediaId_key`(`providerMediaId`),
    INDEX `social_media_channelId_idx`(`channelId`),
    INDEX `social_media_productId_idx`(`productId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `social_contacts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `channelId` INTEGER NOT NULL,
    `providerUserId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NULL,
    `username` VARCHAR(191) NULL,
    `profilePic` TEXT NULL,
    `customerId` INTEGER NULL,
    `phone` VARCHAR(15) NULL,
    `botPausedUntil` DATETIME(3) NULL,
    `optedOut` BOOLEAN NOT NULL DEFAULT false,
    `isStarred` BOOLEAN NOT NULL DEFAULT false,
    `isDone` BOOLEAN NOT NULL DEFAULT false,
    `tags` JSON NULL,
    `notes` TEXT NULL,
    `lastInboundAt` DATETIME(3) NULL,
    `lastMessageAt` DATETIME(3) NULL,
    `unreadCount` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `lastMessagePreview` VARCHAR(200) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `social_contacts_customerId_idx`(`customerId`),
    INDEX `social_contacts_lastMessageAt_idx`(`lastMessageAt`),
    UNIQUE INDEX `social_contacts_channelId_providerUserId_key`(`channelId`, `providerUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `social_messages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `contactId` INTEGER NOT NULL,
    `direction` VARCHAR(3) NOT NULL,
    `mid` VARCHAR(191) NULL,
    `text` TEXT NULL,
    `payload` JSON NULL,
    `sentBy` VARCHAR(40) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'sent',
    `error` VARCHAR(1000) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `social_messages_mid_key`(`mid`),
    INDEX `social_messages_contactId_idx`(`contactId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `social_comments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `channelId` INTEGER NOT NULL,
    `contactId` INTEGER NULL,
    `providerCommentId` VARCHAR(191) NOT NULL,
    `providerMediaId` VARCHAR(191) NULL,
    `fromName` VARCHAR(191) NULL,
    `text` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'new',
    `replyText` TEXT NULL,
    `dmSent` BOOLEAN NOT NULL DEFAULT false,
    `repliedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `social_comments_providerCommentId_key`(`providerCommentId`),
    INDEX `social_comments_channelId_idx`(`channelId`),
    INDEX `social_comments_contactId_idx`(`contactId`),
    INDEX `social_comments_providerMediaId_idx`(`providerMediaId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `automations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `trigger` VARCHAR(20) NOT NULL,
    `channel` VARCHAR(20) NOT NULL DEFAULT 'both',
    `mediaId` INTEGER NULL,
    `matchAny` BOOLEAN NOT NULL DEFAULT false,
    `keywords` JSON NULL,
    `publicReplies` JSON NULL,
    `dmMessage` TEXT NULL,
    `productId` INTEGER NULL,
    `createQuote` BOOLEAN NOT NULL DEFAULT false,
    `priority` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `status` VARCHAR(10) NOT NULL DEFAULT 'active',
    `oncePerUser` BOOLEAN NOT NULL DEFAULT false,
    `runsCount` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `lastRunAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `automations_mediaId_idx`(`mediaId`),
    INDEX `automations_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `automation_rules` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `automationId` INTEGER NOT NULL,
    `name` VARCHAR(191) NULL,
    `position` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `matchAny` BOOLEAN NOT NULL DEFAULT false,
    `keywords` JSON NULL,
    `publicReplyEnabled` BOOLEAN NOT NULL DEFAULT false,
    `publicReplies` JSON NULL,
    `dmEnabled` BOOLEAN NOT NULL DEFAULT false,
    `dmMessage` TEXT NULL,
    `productId` INTEGER NULL,
    `createQuote` BOOLEAN NOT NULL DEFAULT false,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `automation_rules_automationId_idx`(`automationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `automation_runs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `automationId` INTEGER NULL,
    `ruleId` INTEGER NULL,
    `contactId` INTEGER NULL,
    `triggerType` VARCHAR(20) NOT NULL,
    `triggerId` VARCHAR(191) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'running',
    `actions` JSON NULL,
    `error` VARCHAR(1000) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `automation_runs_automationId_idx`(`automationId`),
    INDEX `automation_runs_ruleId_idx`(`ruleId`),
    INDEX `automation_runs_contactId_idx`(`contactId`),
    UNIQUE INDEX `automation_runs_triggerType_triggerId_key`(`triggerType`, `triggerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_accounts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `wabaId` VARCHAR(64) NOT NULL,
    `phoneNumberId` VARCHAR(64) NOT NULL,
    `displayPhone` VARCHAR(30) NULL,
    `verifiedName` VARCHAR(191) NULL,
    `accessToken` TEXT NULL,
    `qualityRating` VARCHAR(20) NULL,
    `messagingLimitTier` VARCHAR(30) NULL,
    `nameStatus` VARCHAR(30) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'connected',
    `envHash` VARCHAR(64) NULL,
    `metadata` JSON NULL,
    `lastError` VARCHAR(1000) NULL,
    `lastSyncedAt` DATETIME(3) NULL,
    `lastWebhookAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_accounts_phoneNumberId_key`(`phoneNumberId`),
    INDEX `whatsapp_accounts_wabaId_idx`(`wabaId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_contacts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `phoneE164` VARCHAR(16) NOT NULL,
    `name` VARCHAR(191) NULL,
    `customerId` INTEGER NULL,
    `consentStatus` ENUM('unknown', 'opted_in', 'opted_out') NOT NULL DEFAULT 'unknown',
    `consentSource` VARCHAR(30) NULL,
    `consentAt` DATETIME(3) NULL,
    `consentNote` VARCHAR(500) NULL,
    `optedOutAt` DATETIME(3) NULL,
    `optOutReason` VARCHAR(255) NULL,
    `isInvalid` BOOLEAN NOT NULL DEFAULT false,
    `customFields` JSON NULL,
    `lastInboundAt` DATETIME(3) NULL,
    `lastMessageAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_contacts_phoneE164_key`(`phoneE164`),
    INDEX `whatsapp_contacts_consentStatus_idx`(`consentStatus`),
    INDEX `whatsapp_contacts_isInvalid_idx`(`isInvalid`),
    INDEX `whatsapp_contacts_customerId_idx`(`customerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_groups` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `description` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_groups_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_templates` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `metaTemplateId` VARCHAR(64) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `language` VARCHAR(15) NOT NULL,
    `category` VARCHAR(20) NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `parameterFormat` VARCHAR(12) NOT NULL DEFAULT 'POSITIONAL',
    `qualityScore` VARCHAR(20) NULL,
    `rejectedReason` VARCHAR(255) NULL,
    `components` JSON NULL,
    `lastSyncedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_templates_metaTemplateId_key`(`metaTemplateId`),
    INDEX `whatsapp_templates_status_idx`(`status`),
    UNIQUE INDEX `whatsapp_templates_name_language_key`(`name`, `language`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_campaigns` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `templateId` INTEGER NULL,
    `status` ENUM('draft', 'scheduled', 'sending', 'paused', 'completed', 'cancelled') NOT NULL DEFAULT 'draft',
    `pausedReason` VARCHAR(255) NULL,
    `audience` JSON NULL,
    `variables` JSON NULL,
    `headerMediaPath` VARCHAR(500) NULL,
    `scheduledAt` DATETIME(3) NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdById` INTEGER NULL,
    `recipientsCount` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `sentCount` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `deliveredCount` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `readCount` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `failedCount` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `skippedCount` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `repliesCount` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `estimatedCost` DECIMAL(12, 4) NOT NULL DEFAULT 0,
    `actualCost` DECIMAL(12, 4) NOT NULL DEFAULT 0,
    `taxPercent` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    `currency` CHAR(3) NOT NULL DEFAULT 'INR',
    `rateSnapshot` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `whatsapp_campaigns_status_idx`(`status`),
    INDEX `whatsapp_campaigns_scheduledAt_idx`(`scheduledAt`),
    INDEX `whatsapp_campaigns_templateId_idx`(`templateId`),
    INDEX `whatsapp_campaigns_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_campaign_recipients` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `campaignId` INTEGER NOT NULL,
    `contactId` INTEGER NOT NULL,
    `phoneE164` VARCHAR(16) NOT NULL,
    `status` ENUM('pending', 'queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'skipped', 'unknown') NOT NULL DEFAULT 'pending',
    `wamid` VARCHAR(191) NULL,
    `attempts` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `nextAttemptAt` DATETIME(3) NULL,
    `queuedAt` DATETIME(3) NULL,
    `errorCode` VARCHAR(20) NULL,
    `errorTitle` VARCHAR(500) NULL,
    `pricingCategory` VARCHAR(30) NULL,
    `billable` BOOLEAN NOT NULL DEFAULT false,
    `cost` DECIMAL(10, 4) NOT NULL DEFAULT 0,
    `sentAt` DATETIME(3) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `readAt` DATETIME(3) NULL,
    `failedAt` DATETIME(3) NULL,
    `repliedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_campaign_recipients_wamid_key`(`wamid`),
    INDEX `whatsapp_campaign_recipients_campaignId_status_idx`(`campaignId`, `status`),
    INDEX `whatsapp_campaign_recipients_contactId_sentAt_idx`(`contactId`, `sentAt`),
    UNIQUE INDEX `whatsapp_campaign_recipients_campaignId_contactId_key`(`campaignId`, `contactId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_messages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `contactId` INTEGER NOT NULL,
    `recipientId` INTEGER NULL,
    `direction` VARCHAR(3) NOT NULL,
    `wamid` VARCHAR(191) NULL,
    `type` VARCHAR(20) NOT NULL DEFAULT 'text',
    `text` TEXT NULL,
    `payload` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_messages_wamid_key`(`wamid`),
    INDEX `whatsapp_messages_contactId_idx`(`contactId`),
    INDEX `whatsapp_messages_recipientId_idx`(`recipientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_daily_spend` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `day` DATE NOT NULL,
    `pricingCategory` VARCHAR(40) NOT NULL,
    `volume` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `cost` DECIMAL(12, 4) NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `whatsapp_daily_spend_day_pricingCategory_key`(`day`, `pricingCategory`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `whatsapp_activity_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `adminId` INTEGER NULL,
    `campaignId` INTEGER NULL,
    `event` VARCHAR(40) NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `properties` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `whatsapp_activity_logs_event_idx`(`event`),
    INDEX `whatsapp_activity_logs_createdAt_idx`(`createdAt`),
    INDEX `whatsapp_activity_logs_adminId_idx`(`adminId`),
    INDEX `whatsapp_activity_logs_campaignId_idx`(`campaignId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `_WhatsAppContactToWhatsAppGroup` (
    `A` INTEGER NOT NULL,
    `B` INTEGER NOT NULL,

    UNIQUE INDEX `_WhatsAppContactToWhatsAppGroup_AB_unique`(`A`, `B`),
    INDEX `_WhatsAppContactToWhatsAppGroup_B_index`(`B`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `admins` ADD CONSTRAINT `admins_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `admins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `api_tokens` ADD CONSTRAINT `api_tokens_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `admins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `mobile_pairing_codes` ADD CONSTRAINT `mobile_pairing_codes_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `admins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `device_tokens` ADD CONSTRAINT `device_tokens_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `admins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `addresses` ADD CONSTRAINT `addresses_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `products` ADD CONSTRAINT `products_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_variants` ADD CONSTRAINT `product_variants_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_combos` ADD CONSTRAINT `product_combos_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `product_combos` ADD CONSTRAINT `product_combos_comboProductId_fkey` FOREIGN KEY (`comboProductId`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_status_histories` ADD CONSTRAINT `order_status_histories_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_proofs` ADD CONSTRAINT `order_proofs_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `quote_requests` ADD CONSTRAINT `quote_requests_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `quote_requests` ADD CONSTRAINT `quote_requests_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `quote_requests` ADD CONSTRAINT `quote_requests_socialContactId_fkey` FOREIGN KEY (`socialContactId`) REFERENCES `social_contacts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `social_media` ADD CONSTRAINT `social_media_channelId_fkey` FOREIGN KEY (`channelId`) REFERENCES `social_channels`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `social_media` ADD CONSTRAINT `social_media_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `social_contacts` ADD CONSTRAINT `social_contacts_channelId_fkey` FOREIGN KEY (`channelId`) REFERENCES `social_channels`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `social_contacts` ADD CONSTRAINT `social_contacts_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `social_messages` ADD CONSTRAINT `social_messages_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `social_contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `social_comments` ADD CONSTRAINT `social_comments_channelId_fkey` FOREIGN KEY (`channelId`) REFERENCES `social_channels`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `social_comments` ADD CONSTRAINT `social_comments_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `social_contacts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `automations` ADD CONSTRAINT `automations_mediaId_fkey` FOREIGN KEY (`mediaId`) REFERENCES `social_media`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `automations` ADD CONSTRAINT `automations_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `automation_rules` ADD CONSTRAINT `automation_rules_automationId_fkey` FOREIGN KEY (`automationId`) REFERENCES `automations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `automation_rules` ADD CONSTRAINT `automation_rules_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `automation_runs` ADD CONSTRAINT `automation_runs_automationId_fkey` FOREIGN KEY (`automationId`) REFERENCES `automations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `automation_runs` ADD CONSTRAINT `automation_runs_ruleId_fkey` FOREIGN KEY (`ruleId`) REFERENCES `automation_rules`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `automation_runs` ADD CONSTRAINT `automation_runs_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `social_contacts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_contacts` ADD CONSTRAINT `whatsapp_contacts_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_campaigns` ADD CONSTRAINT `whatsapp_campaigns_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `whatsapp_templates`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_campaigns` ADD CONSTRAINT `whatsapp_campaigns_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `admins`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_campaign_recipients` ADD CONSTRAINT `whatsapp_campaign_recipients_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `whatsapp_campaigns`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_campaign_recipients` ADD CONSTRAINT `whatsapp_campaign_recipients_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `whatsapp_contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_messages` ADD CONSTRAINT `whatsapp_messages_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `whatsapp_contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_messages` ADD CONSTRAINT `whatsapp_messages_recipientId_fkey` FOREIGN KEY (`recipientId`) REFERENCES `whatsapp_campaign_recipients`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_activity_logs` ADD CONSTRAINT `whatsapp_activity_logs_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `admins`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `whatsapp_activity_logs` ADD CONSTRAINT `whatsapp_activity_logs_campaignId_fkey` FOREIGN KEY (`campaignId`) REFERENCES `whatsapp_campaigns`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `_WhatsAppContactToWhatsAppGroup` ADD CONSTRAINT `_WhatsAppContactToWhatsAppGroup_A_fkey` FOREIGN KEY (`A`) REFERENCES `whatsapp_contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `_WhatsAppContactToWhatsAppGroup` ADD CONSTRAINT `_WhatsAppContactToWhatsAppGroup_B_fkey` FOREIGN KEY (`B`) REFERENCES `whatsapp_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
