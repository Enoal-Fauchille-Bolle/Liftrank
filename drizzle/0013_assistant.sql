CREATE TABLE `assistant_cards` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`conversation` integer NOT NULL,
	`kind` text NOT NULL,
	`change` text NOT NULL,
	`state` text DEFAULT 'proposed' NOT NULL,
	FOREIGN KEY (`conversation`) REFERENCES `assistant_conversations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "assistant_cards_kind_valid" CHECK("assistant_cards"."kind" IN ('marks', 'bodyweight', 'exercise_name')),
	CONSTRAINT "assistant_cards_state_valid" CHECK("assistant_cards"."state" IN ('proposed', 'approved', 'refused', 'outdated')),
	CONSTRAINT "assistant_cards_change_json" CHECK(json_valid("assistant_cards"."change"))
);
--> statement-breakpoint
CREATE INDEX `assistant_cards_conversation` ON `assistant_cards` (`conversation`);--> statement-breakpoint
CREATE TABLE `assistant_conversations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "assistant_conversations_title_named" CHECK("assistant_conversations"."title" IS NOT ''),
	CONSTRAINT "assistant_conversations_created_at_valid" CHECK("assistant_conversations"."created_at" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]Z'),
	CONSTRAINT "assistant_conversations_updated_at_valid" CHECK("assistant_conversations"."updated_at" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]Z')
);
--> statement-breakpoint
CREATE TABLE `assistant_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`conversation` integer NOT NULL,
	`role` text NOT NULL,
	`parts` text NOT NULL,
	`stopped` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`conversation`) REFERENCES `assistant_conversations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "assistant_messages_role_valid" CHECK("assistant_messages"."role" IN ('user', 'assistant')),
	CONSTRAINT "assistant_messages_parts_json" CHECK(json_valid("assistant_messages"."parts"))
);
--> statement-breakpoint
CREATE INDEX `assistant_messages_conversation` ON `assistant_messages` (`conversation`);--> statement-breakpoint
CREATE TABLE `assistant_place` (
	`id` integer PRIMARY KEY NOT NULL,
	`conversation` integer,
	FOREIGN KEY (`conversation`) REFERENCES `assistant_conversations`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "assistant_place_single_row" CHECK("assistant_place"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `assistant_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`address` text,
	`api_key` blob,
	`model` text,
	CONSTRAINT "assistant_settings_single_row" CHECK("assistant_settings"."id" = 1),
	CONSTRAINT "assistant_settings_provider_valid" CHECK("assistant_settings"."provider" IN ('anthropic', 'openai', 'compatible')),
	CONSTRAINT "assistant_settings_address_valid" CHECK(("assistant_settings"."provider" = 'compatible') = ("assistant_settings"."address" IS NOT NULL) AND "assistant_settings"."address" IS NOT ''),
	CONSTRAINT "assistant_settings_model_named" CHECK("assistant_settings"."model" IS NOT '')
);
