CREATE TABLE `web_planning_agent_control` (
	`workspace_id` text NOT NULL,
	`participant_id` text NOT NULL,
	`operation_id` text NOT NULL,
	`expected_version` integer NOT NULL,
	`version` integer,
	`action` text NOT NULL,
	`source_key` text NOT NULL,
	`target_key` text NOT NULL,
	`approved_until` integer NOT NULL,
	`confirmed_at` integer,
	PRIMARY KEY(`workspace_id`, `operation_id`),
	FOREIGN KEY (`workspace_id`,`participant_id`) REFERENCES `web_planning_agent_connection`(`workspace_id`,`participant_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "web_planning_agent_control_step" CHECK("web_planning_agent_control"."action" IN ('replace','enroll','recover','remove') AND "web_planning_agent_control"."source_key"<>"web_planning_agent_control"."target_key"
    AND "web_planning_agent_control"."expected_version" BETWEEN 0 AND 31 AND (("web_planning_agent_control"."version" IS NULL AND "web_planning_agent_control"."confirmed_at" IS NULL) OR
    ("web_planning_agent_control"."version" IS NOT NULL AND "web_planning_agent_control"."confirmed_at" IS NOT NULL AND "web_planning_agent_control"."version"="web_planning_agent_control"."expected_version"+1 AND "web_planning_agent_control"."confirmed_at"<"web_planning_agent_control"."approved_until")))
);
--> statement-breakpoint
CREATE INDEX `web_planning_agent_control_lookup` ON `web_planning_agent_control` (`workspace_id`,`target_key`,`version`);--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_agent_control_version` ON `web_planning_agent_control` (`workspace_id`,`participant_id`,`version`);--> statement-breakpoint
ALTER TABLE `web_planning_agent_connection` ADD `control_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `web_planning_request_application` ADD `agent_registration_at_offer` text;