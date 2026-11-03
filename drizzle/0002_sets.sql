CREATE TABLE `sets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`started_at` text NOT NULL,
	`exercise` text NOT NULL,
	`set_number` integer NOT NULL,
	`position` integer NOT NULL,
	`warmup` integer NOT NULL,
	`load_kg` real,
	`reps` integer,
	`rir` real,
	`duration_seconds` real,
	CONSTRAINT "sets_source_named" CHECK("sets"."source" <> ''),
	CONSTRAINT "sets_started_at_valid" CHECK("sets"."started_at" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]'),
	CONSTRAINT "sets_exercise_named" CHECK("sets"."exercise" <> ''),
	CONSTRAINT "sets_set_number_valid" CHECK("sets"."set_number" >= 0),
	CONSTRAINT "sets_position_valid" CHECK("sets"."position" >= 0),
	CONSTRAINT "sets_reps_valid" CHECK("sets"."reps" IS NULL OR "sets"."reps" >= 0),
	CONSTRAINT "sets_rir_valid" CHECK("sets"."rir" IS NULL OR "sets"."rir" >= 0),
	CONSTRAINT "sets_duration_valid" CHECK("sets"."duration_seconds" IS NULL OR "sets"."duration_seconds" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sets_identity` ON `sets` (`source`,`started_at`,`exercise`,`set_number`);