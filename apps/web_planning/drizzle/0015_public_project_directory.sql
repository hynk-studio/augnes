CREATE TABLE `web_planning_project_listing` (
	`workspace_id` text NOT NULL,
	`project_id` text NOT NULL,
	`listing_id` text NOT NULL,
	`issuer_hash` text NOT NULL,
	`issuer_ref` text NOT NULL,
	`revision` integer NOT NULL,
	`listed_at` text NOT NULL,
	`material` text,
	`search_name` text,
	`search_text` text,
	PRIMARY KEY(`workspace_id`, `project_id`),
	FOREIGN KEY (`workspace_id`,`project_id`) REFERENCES `web_planning_workspace`(`workspace_id`,`project_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "web_planning_listing_revision" CHECK(typeof("web_planning_project_listing"."revision") = 'integer' AND "web_planning_project_listing"."revision" BETWEEN 1 AND 9007199254740991),
	CONSTRAINT "web_planning_listing_material" CHECK(("web_planning_project_listing"."material" IS NULL AND "web_planning_project_listing"."search_name" IS NULL AND "web_planning_project_listing"."search_text" IS NULL)
    OR ("web_planning_project_listing"."material" IS NOT NULL AND json_valid("web_planning_project_listing"."material") AND "web_planning_project_listing"."search_name" IS NOT NULL AND "web_planning_project_listing"."search_text" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX `web_planning_listing_recent` ON `web_planning_project_listing` (`workspace_id`,`listed_at`,`listing_id`) WHERE "web_planning_project_listing"."material" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_listing_identity` ON `web_planning_project_listing` (`listing_id`);