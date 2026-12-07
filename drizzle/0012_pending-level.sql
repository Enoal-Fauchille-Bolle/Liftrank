CREATE TABLE `pending_level` (
	`id` integer PRIMARY KEY NOT NULL,
	`levels` integer NOT NULL,
	`percentile` real NOT NULL,
	CONSTRAINT "pending_level_single_row" CHECK("pending_level"."id" = 1),
	CONSTRAINT "pending_level_levels" CHECK("pending_level"."levels" >= 1),
	CONSTRAINT "pending_level_percentile" CHECK("pending_level"."percentile" >= 0 AND "pending_level"."percentile" <= 100)
);
--> statement-breakpoint
CREATE TABLE `pending_level_ranks` (
	`position` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pending_level_values` (
	`standard` text NOT NULL,
	`draft` integer NOT NULL,
	`bodyweight` real NOT NULL,
	`value` real NOT NULL,
	PRIMARY KEY(`standard`, `draft`, `bodyweight`),
	CONSTRAINT "pending_level_values_not_negative" CHECK("pending_level_values"."value" >= 0)
);
