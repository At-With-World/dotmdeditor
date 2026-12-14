CREATE TABLE IF NOT EXISTS `document_shares` (
  `id` text PRIMARY KEY NOT NULL,
  `document_id` text NOT NULL,
  `user_id` text NOT NULL,
  `share_token` text NOT NULL,
  `is_active` integer DEFAULT true NOT NULL,
  `expires_at` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`document_id`) REFERENCES `markdown_documents`(`id`) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE UNIQUE INDEX IF NOT EXISTS `document_shares_document_id_unique` ON `document_shares` (`document_id`);
CREATE UNIQUE INDEX IF NOT EXISTS `document_shares_share_token_unique` ON `document_shares` (`share_token`);
CREATE INDEX IF NOT EXISTS `idx_document_shares_token` ON `document_shares` (`share_token`);
CREATE INDEX IF NOT EXISTS `idx_document_shares_user_id` ON `document_shares` (`user_id`);
