CREATE TABLE `ranking_marks` (
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`counted` integer NOT NULL,
	PRIMARY KEY(`kind`, `name`),
	CONSTRAINT "ranking_marks_kind_valid" CHECK("ranking_marks"."kind" IN ('workout', 'exercise', 'muscle')),
	CONSTRAINT "ranking_marks_name_named" CHECK("ranking_marks"."name" <> ''),
	CONSTRAINT "ranking_marks_counted_valid" CHECK("ranking_marks"."kind" = 'exercise' OR "ranking_marks"."counted" = 0)
);
--> statement-breakpoint
ALTER TABLE `sets` ADD `counted` integer;