CREATE TABLE IF NOT EXISTS `folders` (
  `id` text PRIMARY KEY NOT NULL,
  `user_id` text NOT NULL,
  `name` text NOT NULL,
  `parent_id` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL,
  FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (`parent_id`) REFERENCES `folders`(`id`) ON UPDATE no action ON DELETE set null
);

CREATE INDEX IF NOT EXISTS `idx_folders_user_id` ON `folders` (`user_id`);
CREATE INDEX IF NOT EXISTS `idx_folders_parent_id` ON `folders` (`parent_id`);

ALTER TABLE `markdown_documents` ADD COLUMN `folder_id` text REFERENCES `folders`(`id`) ON UPDATE no action ON DELETE set null;

CREATE INDEX IF NOT EXISTS `idx_markdown_documents_folder_id` ON `markdown_documents` (`folder_id`);
