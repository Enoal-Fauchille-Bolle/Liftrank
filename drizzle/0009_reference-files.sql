CREATE TABLE `reference_files` (
	`file` text PRIMARY KEY NOT NULL,
	CONSTRAINT "reference_files_known" CHECK("reference_files"."file" IN ('exercises.csv', 'load-rules.csv', 'empty-weights.csv', 'scale.json', 'exercise-names.csv', 'thresholds.csv', 'percentile-anchors.json'))
);
--> statement-breakpoint
-- Before this table, a load replaced every file at once: a rank scale means the four required files are loaded.
INSERT INTO `reference_files` (`file`) SELECT `file` FROM (SELECT 'exercises.csv' AS `file` UNION ALL SELECT 'load-rules.csv' UNION ALL SELECT 'empty-weights.csv' UNION ALL SELECT 'scale.json') WHERE EXISTS (SELECT 1 FROM `rank_scale`);--> statement-breakpoint
INSERT INTO `reference_files` (`file`) SELECT 'exercise-names.csv' WHERE EXISTS (SELECT 1 FROM `exercise_names`);--> statement-breakpoint
-- The thresholds and the percentile anchors were always loaded together.
INSERT INTO `reference_files` (`file`) SELECT `file` FROM (SELECT 'thresholds.csv' AS `file` UNION ALL SELECT 'percentile-anchors.json') WHERE EXISTS (SELECT 1 FROM `percentile_anchors`);
