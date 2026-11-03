CREATE TABLE `exercise_names` (
	`source` text NOT NULL,
	`name` text NOT NULL,
	`exercise` text NOT NULL,
	PRIMARY KEY(`source`, `name`),
	FOREIGN KEY (`exercise`) REFERENCES `exercises`(`name`) ON UPDATE no action ON DELETE no action
);
