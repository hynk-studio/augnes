-- Intake and decision rows retain their foreign keys throughout the migration.
-- Insert the saved keys into the replacement before the transaction commits.
PRAGMA defer_foreign_keys=ON;
--> statement-breakpoint
CREATE TABLE __saved_web_planning_public_request AS SELECT * FROM web_planning_public_request;
--> statement-breakpoint
DROP TABLE web_planning_public_request;
--> statement-breakpoint
CREATE TABLE `web_planning_public_request` (
	`publication_id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`project_id` text NOT NULL,
	`work_id` text NOT NULL,
	`issuer_hash` text NOT NULL,
	`grant_id` text,
	`grant_fingerprint` text,
	`material` text NOT NULL,
	`material_fingerprint` text NOT NULL,
	`created_at` text NOT NULL,
	`expires` integer NOT NULL,
	`revoked_at` text,
	FOREIGN KEY (`workspace_id`,`project_id`) REFERENCES `web_planning_workspace`(`workspace_id`,`project_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "web_planning_public_request_material" CHECK(json_valid("web_planning_public_request"."material")),
	CONSTRAINT "web_planning_public_request_grant_pair" CHECK(("web_planning_public_request"."grant_id" IS NULL) = ("web_planning_public_request"."grant_fingerprint" IS NULL))
);
--> statement-breakpoint
INSERT INTO web_planning_public_request
  (publication_id, workspace_id, project_id, work_id, issuer_hash, grant_id, grant_fingerprint,
   material, material_fingerprint, created_at, expires, revoked_at)
SELECT publication_id, workspace_id, project_id, work_id, issuer_hash, grant_id, grant_fingerprint,
       material, material_fingerprint, created_at, expires, revoked_at
FROM __saved_web_planning_public_request;
--> statement-breakpoint
DROP TABLE __saved_web_planning_public_request;
--> statement-breakpoint
CREATE INDEX `web_planning_public_request_work` ON `web_planning_public_request` (`workspace_id`,`project_id`,`work_id`,`publication_id`);
--> statement-breakpoint
CREATE TRIGGER web_planning_publication_retire_applications
AFTER UPDATE OF revoked_at ON web_planning_public_request
WHEN NEW.revoked_at IS NOT NULL
BEGIN
  UPDATE web_planning_request_application
  SET invalidated_at = NEW.revoked_at
  WHERE publication_id = NEW.publication_id AND decision IS NULL AND invalidated_at IS NULL;
END;
