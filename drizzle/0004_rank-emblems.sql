CREATE TABLE `rank_emblems` (
	`name` text PRIMARY KEY NOT NULL,
	`color` text,
	`dots` integer,
	CONSTRAINT "rank_emblems_color_valid" CHECK("rank_emblems"."color" IS NULL OR "rank_emblems"."color" GLOB '#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]'),
	CONSTRAINT "rank_emblems_dots_valid" CHECK("rank_emblems"."dots" IS NULL OR ("rank_emblems"."dots" BETWEEN 1 AND 12))
);
