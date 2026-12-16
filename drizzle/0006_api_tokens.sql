-- Personal Access Tokens for MCP / Agentic AI & API access
CREATE TABLE IF NOT EXISTS `api_tokens` (
  `id` text PRIMARY KEY NOT NULL,
  `user_id` text NOT NULL REFERENCES `user`(`id`) ON DELETE CASCADE,
  `name` text NOT NULL,
  `token_prefix` text NOT NULL,
  `token_hash` text NOT NULL UNIQUE,
  `scopes` text NOT NULL,
  `expires_at` text,
  `last_used_at` text,
  `revoked_at` text,
  `created_at` text NOT NULL
);

CREATE INDEX IF NOT EXISTS `idx_api_tokens_user_id` ON `api_tokens` (`user_id`);
CREATE INDEX IF NOT EXISTS `idx_api_tokens_token_hash` ON `api_tokens` (`token_hash`);
