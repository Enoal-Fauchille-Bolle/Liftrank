CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	CONSTRAINT "session_id_set" CHECK("session"."id" <> ''),
	CONSTRAINT "session_created_at_valid" CHECK("session"."created_at" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]Z'),
	CONSTRAINT "session_expires_at_valid" CHECK("session"."expires_at" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]Z')
);
--> statement-breakpoint
CREATE TABLE `user` (
	`id` integer PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT "user_single_row" CHECK("user"."id" = 1),
	CONSTRAINT "user_username_named" CHECK("user"."username" <> ''),
	CONSTRAINT "user_password_hash_set" CHECK("user"."password_hash" <> ''),
	CONSTRAINT "user_created_at_valid" CHECK("user"."created_at" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]')
);
