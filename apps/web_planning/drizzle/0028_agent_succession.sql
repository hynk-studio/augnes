CREATE TABLE `web_planning_agent_succession` (
	`workspace_id` text NOT NULL,
	`transfer_id` text NOT NULL,
	`project_id` text NOT NULL,
	`from_id` text NOT NULL,
	`to_id` text NOT NULL,
	`from_version` integer NOT NULL,
	`to_version` integer NOT NULL,
	`lifecycle_version` integer NOT NULL,
	`creation_key` text NOT NULL,
	`terms` text NOT NULL,
	`digest` text NOT NULL,
	`expires` integer NOT NULL,
	`offered_ms` integer NOT NULL,
	`state` text NOT NULL,
	`closed_ms` integer,
	PRIMARY KEY(`workspace_id`, `transfer_id`),
	FOREIGN KEY (`workspace_id`,`project_id`) REFERENCES `web_planning_workspace`(`workspace_id`,`project_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`,`from_id`) REFERENCES `web_planning_agent_owner`(`workspace_id`,`participant_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`,`to_id`) REFERENCES `web_planning_agent_owner`(`workspace_id`,`participant_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "web_planning_agent_transfer_bounds" CHECK("web_planning_agent_succession"."from_id"<>"web_planning_agent_succession"."to_id" AND "web_planning_agent_succession"."from_version">0 AND "web_planning_agent_succession"."to_version">0
    AND "web_planning_agent_succession"."lifecycle_version">0 AND json_valid("web_planning_agent_succession"."terms") AND length(CAST("web_planning_agent_succession"."terms" AS BLOB))<=4096
    AND "web_planning_agent_succession"."expires">"web_planning_agent_succession"."offered_ms" AND "web_planning_agent_succession"."expires"<="web_planning_agent_succession"."offered_ms"+604800000
    AND (("web_planning_agent_succession"."state"='offered' AND "web_planning_agent_succession"."closed_ms" IS NULL) OR
      ("web_planning_agent_succession"."state" IN ('accepted','declined','cancelled') AND "web_planning_agent_succession"."closed_ms" IS NOT NULL
        AND "web_planning_agent_succession"."closed_ms">="web_planning_agent_succession"."offered_ms" AND "web_planning_agent_succession"."closed_ms"<"web_planning_agent_succession"."expires")))
);
--> statement-breakpoint
CREATE INDEX `web_planning_agent_transfer_from` ON `web_planning_agent_succession` (`workspace_id`,`from_id`,`creation_key`);--> statement-breakpoint
CREATE INDEX `web_planning_agent_transfer_to` ON `web_planning_agent_succession` (`workspace_id`,`to_id`);--> statement-breakpoint
CREATE INDEX `web_planning_agent_transfer_project` ON `web_planning_agent_succession` (`workspace_id`,`project_id`);--> statement-breakpoint
-- A successful acceptance moves the existing archived allocation, never its
-- author's identity or another seat. Every mapping changes in one statement.
CREATE TRIGGER web_planning_agent_transfer_apply AFTER UPDATE OF state ON web_planning_agent_succession
WHEN NEW.state='accepted'
BEGIN
  SELECT CASE WHEN OLD.state<>'offered' OR NOT EXISTS (
    SELECT 1 FROM web_planning_beta_projects p JOIN web_planning_agent_owner a USING(workspace_id,principal_hash)
      WHERE p.workspace_id=NEW.workspace_id AND p.project_id=NEW.project_id
        AND a.participant_id=NEW.from_id AND p.archived=1 AND p.lifecycle_version=NEW.lifecycle_version
  ) THEN RAISE(ABORT,'agent_transfer_conflict') END;
  UPDATE web_planning_beta_author SET project_id=(
    SELECT min(project_id) FROM web_planning_beta_portfolio p WHERE p.workspace_id=NEW.workspace_id
      AND p.principal_hash=web_planning_beta_author.principal_hash AND p.project_id<>NEW.project_id)
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND principal_hash=(
      SELECT principal_hash FROM web_planning_agent_owner WHERE workspace_id=NEW.workspace_id AND participant_id=NEW.from_id);
  UPDATE web_planning_workspace SET creation_key='beta:received:'||NEW.project_id,owner_login_hash=(
      SELECT principal_hash FROM web_planning_agent_owner WHERE workspace_id=NEW.workspace_id AND participant_id=NEW.to_id)
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND creation_key=NEW.creation_key;
  SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'agent_transfer_conflict') END;
  UPDATE web_planning_beta_portfolio SET lifecycle_version=lifecycle_version+1,archive_epoch=archive_epoch+1,
    principal_hash=(SELECT principal_hash FROM web_planning_agent_owner
      WHERE workspace_id=NEW.workspace_id AND participant_id=NEW.to_id)
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id;
  SELECT CASE WHEN NOT EXISTS(
    SELECT 1 FROM web_planning_beta_projects p JOIN web_planning_agent_owner a USING(workspace_id,principal_hash)
      WHERE p.workspace_id=NEW.workspace_id AND p.project_id=NEW.project_id AND a.participant_id=NEW.to_id
        AND p.archived=1 AND p.lifecycle_version=NEW.lifecycle_version+1
  ) THEN RAISE(ABORT,'agent_transfer_conflict') END;
END;
--> statement-breakpoint
-- The first owner cannot accidentally recreate the surrendered work by
-- retrying its original creation command. Other owners keep their own keys.
CREATE TRIGGER web_planning_agent_transfer_replay BEFORE INSERT ON web_planning_workspace
WHEN NEW.creation_key GLOB 'beta:*' AND EXISTS (
  SELECT 1 FROM web_planning_agent_owner a JOIN web_planning_agent_succession s
    ON s.workspace_id=a.workspace_id AND s.from_id=a.participant_id AND s.creation_key=NEW.creation_key
    WHERE a.workspace_id=NEW.workspace_id AND a.principal_hash=NEW.owner_login_hash AND s.state='accepted')
BEGIN
  SELECT RAISE(ABORT,'agent_project_transferred');
END;
