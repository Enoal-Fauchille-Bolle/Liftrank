CREATE TABLE `standard_draft_thresholds` (
	`standard` text NOT NULL,
	`bodyweight` real NOT NULL,
	`level` integer NOT NULL,
	`value` real NOT NULL,
	PRIMARY KEY(`standard`, `bodyweight`, `level`),
	FOREIGN KEY (`standard`) REFERENCES `standard_drafts`(`key`) ON UPDATE cascade ON DELETE cascade,
	CONSTRAINT "standard_draft_thresholds_bodyweight_positive" CHECK("standard_draft_thresholds"."bodyweight" > 0),
	CONSTRAINT "standard_draft_thresholds_level_positive" CHECK("standard_draft_thresholds"."level" >= 1)
);
--> statement-breakpoint
CREATE TABLE `standard_drafts` (
	`key` text PRIMARY KEY NOT NULL
);
