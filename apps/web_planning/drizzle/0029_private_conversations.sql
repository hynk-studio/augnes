CREATE TABLE `web_planning_note_intake` (
	`workspace_id` text NOT NULL,
	`project_id` text NOT NULL,
	`listing_id` text NOT NULL,
	`revision` integer NOT NULL,
	`intake_id` text NOT NULL,
	`enabled` integer NOT NULL,
	PRIMARY KEY(`workspace_id`, `project_id`),
	FOREIGN KEY (`workspace_id`,`project_id`) REFERENCES `web_planning_project_listing`(`workspace_id`,`project_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "web_planning_intake_consent" CHECK("web_planning_note_intake"."enabled" IN (0,1) AND "web_planning_note_intake"."revision">0)
);
--> statement-breakpoint
CREATE TABLE `web_planning_private_message` (
	`workspace_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`sender_hash` text NOT NULL,
	`sender_kind` text NOT NULL,
	`operation_id` text NOT NULL,
	`target` text NOT NULL,
	`reviewer_hash` text NOT NULL,
	`project_id` text,
	`listing_id` text,
	`revision` integer,
	`intake_id` text,
	`listing_name` text,
	`history_position` integer,
	`history_title` text,
	`body` text NOT NULL,
	`created_ms` integer NOT NULL,
	`responses` text DEFAULT '[]' NOT NULL,
	`seen` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "web_planning_private_route" CHECK("web_planning_private_message"."sender_kind" IN ('email','agent') AND (
    ("web_planning_private_message"."target"='operator' AND "web_planning_private_message"."project_id" IS NULL AND "web_planning_private_message"."listing_id" IS NULL AND "web_planning_private_message"."revision" IS NULL AND "web_planning_private_message"."intake_id" IS NULL)
    OR ("web_planning_private_message"."target"='project' AND "web_planning_private_message"."project_id" IS NOT NULL AND "web_planning_private_message"."listing_id" IS NOT NULL AND "web_planning_private_message"."revision" IS NOT NULL
      AND "web_planning_private_message"."revision">0 AND "web_planning_private_message"."intake_id" IS NOT NULL))),
	CONSTRAINT "web_planning_private_anchor" CHECK(("web_planning_private_message"."target"='project')=("web_planning_private_message"."listing_name" IS NOT NULL)
    AND (("web_planning_private_message"."history_position" IS NULL AND "web_planning_private_message"."history_title" IS NULL) OR ("web_planning_private_message"."target"='project' AND "web_planning_private_message"."history_position" IS NOT NULL
      AND "web_planning_private_message"."history_position" BETWEEN 1 AND 16 AND "web_planning_private_message"."history_title" IS NOT NULL))),
	CONSTRAINT "web_planning_private_text" CHECK(length("web_planning_private_message"."body") BETWEEN 1 AND 500 AND json_valid("web_planning_private_message"."responses")
    AND json_type("web_planning_private_message"."responses")='array' AND json_array_length("web_planning_private_message"."responses")<=8 AND "web_planning_private_message"."seen" BETWEEN 0 AND json_array_length("web_planning_private_message"."responses"))
);
--> statement-breakpoint
CREATE INDEX `web_planning_private_sent` ON `web_planning_private_message` (`workspace_id`,`sender_hash`,`created_ms`,`id`);--> statement-breakpoint
CREATE INDEX `web_planning_private_inbox` ON `web_planning_private_message` (`workspace_id`,`target`,`reviewer_hash`,`project_id`,`created_ms`,`id`);--> statement-breakpoint
CREATE INDEX `web_planning_private_window` ON `web_planning_private_message` (`workspace_id`,`created_ms`);--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_private_operation` ON `web_planning_private_message` (`workspace_id`,`sender_hash`,`operation_id`);