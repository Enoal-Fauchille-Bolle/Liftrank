CREATE TABLE `empty_weights` (
	`equipment` text PRIMARY KEY NOT NULL,
	`weight_kg` real NOT NULL,
	CONSTRAINT "empty_weights_not_negative" CHECK("empty_weights"."weight_kg" >= 0)
);
--> statement-breakpoint
CREATE TABLE `exercises` (
	`name` text PRIMARY KEY NOT NULL,
	`muscle` text NOT NULL,
	`standard` text NOT NULL,
	`measure` text,
	`mapping` text NOT NULL,
	CONSTRAINT "exercises_measure_valid" CHECK("exercises"."measure" IS NULL OR "exercises"."measure" IN ('1rm', 'reps', 'time')),
	CONSTRAINT "exercises_mapping_valid" CHECK("exercises"."mapping" IN ('exact', 'close', 'to_verify', 'to_confirm', 'none'))
);
--> statement-breakpoint
CREATE TABLE `load_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`exercise` text NOT NULL,
	`from_date` text NOT NULL,
	`until_date` text,
	`kind` text NOT NULL,
	`equipment` text,
	`comment` text,
	FOREIGN KEY (`exercise`) REFERENCES `exercises`(`name`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "load_rules_kind_valid" CHECK("load_rules"."kind" IN ('as_entered', 'add_empty_weight', 'not_comparable')),
	CONSTRAINT "load_rules_from_is_date" CHECK("load_rules"."from_date" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "load_rules_until_is_date" CHECK("load_rules"."until_date" IS NULL OR ("load_rules"."until_date" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND "load_rules"."until_date" >= "load_rules"."from_date")),
	CONSTRAINT "load_rules_equipment_matches_kind" CHECK(("load_rules"."kind" = 'add_empty_weight') = ("load_rules"."equipment" IS NOT NULL)),
	CONSTRAINT "load_rules_comment_matches_kind" CHECK("load_rules"."kind" = 'not_comparable' OR "load_rules"."comment" IS NULL)
);
--> statement-breakpoint
CREATE TABLE `percentile_anchors` (
	`position` integer PRIMARY KEY NOT NULL,
	`percentile` real NOT NULL,
	CONSTRAINT "percentile_anchors_position" CHECK("percentile_anchors"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE `profile` (
	`id` integer PRIMARY KEY NOT NULL,
	`bodyweight` real NOT NULL,
	CONSTRAINT "profile_single_row" CHECK("profile"."id" = 1),
	CONSTRAINT "profile_bodyweight_positive" CHECK("profile"."bodyweight" > 0)
);
--> statement-breakpoint
CREATE TABLE `rank_scale` (
	`id` integer PRIMARY KEY NOT NULL,
	`basis` text NOT NULL,
	`ceiling` real,
	`top` text,
	CONSTRAINT "rank_scale_single_row" CHECK("rank_scale"."id" = 1),
	CONSTRAINT "rank_scale_basis_valid" CHECK("rank_scale"."basis" IN ('percentile', 'level')),
	CONSTRAINT "rank_scale_fields_match_basis" CHECK(("rank_scale"."basis" = 'percentile' AND "rank_scale"."top" IS NULL) OR ("rank_scale"."basis" = 'level' AND "rank_scale"."top" IS NOT NULL AND "rank_scale"."ceiling" IS NULL))
);
--> statement-breakpoint
CREATE TABLE `scale_divisions` (
	`level` integer NOT NULL,
	`position` integer NOT NULL,
	`name` text NOT NULL,
	PRIMARY KEY(`level`, `position`)
);
--> statement-breakpoint
CREATE TABLE `scale_ranks` (
	`position` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`share` real NOT NULL,
	CONSTRAINT "scale_ranks_share_positive" CHECK("scale_ranks"."share" > 0)
);
--> statement-breakpoint
CREATE TABLE `standard_thresholds` (
	`standard` text NOT NULL,
	`bodyweight` real NOT NULL,
	`level` integer NOT NULL,
	`value` real NOT NULL,
	PRIMARY KEY(`standard`, `bodyweight`, `level`),
	FOREIGN KEY (`standard`) REFERENCES `standards`(`key`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "standard_thresholds_bodyweight_positive" CHECK("standard_thresholds"."bodyweight" > 0),
	CONSTRAINT "standard_thresholds_level_positive" CHECK("standard_thresholds"."level" >= 1)
);
--> statement-breakpoint
CREATE TABLE `standards` (
	`key` text PRIMARY KEY NOT NULL
);
