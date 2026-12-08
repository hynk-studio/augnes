CREATE TABLE `web_planning_return_publication` (
	`workspace_id` text NOT NULL,
	`project_id` text NOT NULL,
	`source_work_id` text NOT NULL,
	`request_fingerprint` text NOT NULL,
	`mandate_id` text NOT NULL,
	`version` integer NOT NULL,
	`operation_id` text NOT NULL,
	`operation_fingerprint` text NOT NULL,
	`material` text NOT NULL,
	`material_fingerprint` text NOT NULL,
	`destination_work_id` text NOT NULL,
	`grant_id` text NOT NULL,
	`issuer_hash` text NOT NULL,
	`recipient_hash` text NOT NULL,
	`starts` integer NOT NULL,
	`expires` integer NOT NULL,
	`revoked_at` text,
	`released_revision` integer,
	`released_fingerprint` text,
	PRIMARY KEY(`workspace_id`, `project_id`, `source_work_id`, `request_fingerprint`),
	FOREIGN KEY (`workspace_id`,`project_id`) REFERENCES `web_planning_workspace`(`workspace_id`,`project_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "web_planning_publication_result" CHECK(("web_planning_return_publication"."released_revision" IS NULL) = ("web_planning_return_publication"."released_fingerprint" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_return_publication_identity` ON `web_planning_return_publication` (`mandate_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_return_publication_operation` ON `web_planning_return_publication` (`operation_id`);
--> statement-breakpoint
CREATE TRIGGER web_planning_publication_erase AFTER INSERT ON web_planning_erased BEGIN
  UPDATE web_planning_return_publication SET revoked_at=COALESCE(revoked_at,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND (source_work_id=NEW.work_id OR destination_work_id=NEW.work_id);
END;
