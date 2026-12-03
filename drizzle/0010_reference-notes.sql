CREATE TABLE `reference_notes` (
	`file` text NOT NULL,
	`row_key` text NOT NULL,
	`row_key2` text DEFAULT '' NOT NULL,
	`field` text NOT NULL,
	`kind` text NOT NULL,
	`original` text,
	PRIMARY KEY(`file`, `row_key`, `row_key2`, `field`),
	CONSTRAINT "reference_notes_file_known" CHECK("reference_notes"."file" IN ('exercises.csv', 'load-rules.csv', 'empty-weights.csv', 'scale.json', 'exercise-names.csv', 'thresholds.csv', 'percentile-anchors.json')),
	CONSTRAINT "reference_notes_kind_valid" CHECK("reference_notes"."kind" IN ('changed', 'added', 'deleted', 'block')),
	CONSTRAINT "reference_notes_kind_matches_file" CHECK(("reference_notes"."kind" = 'block') = ("reference_notes"."file" IN ('load-rules.csv', 'percentile-anchors.json', 'scale.json'))),
	CONSTRAINT "reference_notes_added_is_row" CHECK("reference_notes"."kind" <> 'added' OR ("reference_notes"."field" = '' AND "reference_notes"."original" IS NULL)),
	CONSTRAINT "reference_notes_cell_named" CHECK("reference_notes"."kind" NOT IN ('changed', 'deleted') OR "reference_notes"."field" <> '')
);
