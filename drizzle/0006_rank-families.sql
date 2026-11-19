PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_rank_emblems` (
	`name` text PRIMARY KEY NOT NULL,
	`color` text,
	`dots` integer,
	`family` text,
	CONSTRAINT "rank_emblems_color_valid" CHECK("__new_rank_emblems"."color" IS NULL OR "__new_rank_emblems"."color" GLOB '#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]'),
	CONSTRAINT "rank_emblems_dots_valid" CHECK("__new_rank_emblems"."dots" IS NULL OR ("__new_rank_emblems"."dots" BETWEEN 1 AND 12)),
	CONSTRAINT "rank_emblems_family_named" CHECK("__new_rank_emblems"."family" IS NULL OR "__new_rank_emblems"."family" <> '')
);
--> statement-breakpoint
INSERT INTO `__new_rank_emblems`("name", "color", "dots") SELECT "name", "color", "dots" FROM `rank_emblems`;--> statement-breakpoint
DROP TABLE `rank_emblems`;--> statement-breakpoint
ALTER TABLE `__new_rank_emblems` RENAME TO `rank_emblems`;--> statement-breakpoint
PRAGMA foreign_keys=ON;