CREATE TABLE `assistant_models` (
	`model` text PRIMARY KEY NOT NULL,
	`context` integer,
	`input_rate` real,
	`output_rate` real,
	CONSTRAINT "assistant_models_context_valid" CHECK("assistant_models"."context" > 0),
	CONSTRAINT "assistant_models_rates_valid" CHECK(("assistant_models"."input_rate" IS NULL) = ("assistant_models"."output_rate" IS NULL) AND ("assistant_models"."input_rate" IS NULL OR ("assistant_models"."input_rate" >= 0 AND "assistant_models"."output_rate" >= 0)))
);
--> statement-breakpoint
CREATE TABLE `assistant_usage` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`conversation` integer NOT NULL,
	`model` text NOT NULL,
	`purpose` text NOT NULL,
	`input` integer NOT NULL,
	`output` integer NOT NULL,
	`cost` real,
	FOREIGN KEY (`conversation`) REFERENCES `assistant_conversations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "assistant_usage_purpose_valid" CHECK("assistant_usage"."purpose" IN ('answer', 'title')),
	CONSTRAINT "assistant_usage_tokens_valid" CHECK("assistant_usage"."input" >= 0 AND "assistant_usage"."output" >= 0),
	CONSTRAINT "assistant_usage_cost_valid" CHECK("assistant_usage"."cost" >= 0)
);
--> statement-breakpoint
CREATE INDEX `assistant_usage_conversation` ON `assistant_usage` (`conversation`);