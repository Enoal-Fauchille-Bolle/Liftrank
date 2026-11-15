CREATE TABLE `bodyweights` (
	`date` text PRIMARY KEY NOT NULL,
	`bodyweight` real NOT NULL,
	CONSTRAINT "bodyweights_date_is_date" CHECK("bodyweights"."date" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "bodyweights_positive" CHECK("bodyweights"."bodyweight" > 0)
);
