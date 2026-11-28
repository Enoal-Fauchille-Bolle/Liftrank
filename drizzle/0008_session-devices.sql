PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_session` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`user_agent` text,
	`last_seen_at` text,
	CONSTRAINT "session_id_set" CHECK("__new_session"."id" <> ''),
	CONSTRAINT "session_user_agent_short" CHECK("__new_session"."user_agent" IS NULL OR length("__new_session"."user_agent") <= 512),
	CONSTRAINT "session_last_seen_at_valid" CHECK("__new_session"."last_seen_at" IS NULL OR "__new_session"."last_seen_at" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]Z'),
	CONSTRAINT "session_created_at_valid" CHECK("__new_session"."created_at" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]Z'),
	CONSTRAINT "session_expires_at_valid" CHECK("__new_session"."expires_at" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]Z')
);
--> statement-breakpoint
INSERT INTO `__new_session`("id", "created_at", "expires_at") SELECT "id", "created_at", "expires_at" FROM `session`;--> statement-breakpoint
DROP TABLE `session`;--> statement-breakpoint
ALTER TABLE `__new_session` RENAME TO `session`;--> statement-breakpoint
PRAGMA foreign_keys=ON;