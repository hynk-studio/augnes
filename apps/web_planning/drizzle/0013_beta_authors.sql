CREATE TABLE `web_planning_beta_author` (
	`workspace_id` text NOT NULL,
	`principal_hash` text NOT NULL,
	`project_id` text,
	PRIMARY KEY(`workspace_id`, `principal_hash`),
	FOREIGN KEY (`workspace_id`,`project_id`) REFERENCES `web_planning_workspace`(`workspace_id`,`project_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_beta_project` ON `web_planning_beta_author` (`workspace_id`,`project_id`);--> statement-breakpoint
CREATE INDEX `web_planning_participation_recipient` ON `web_planning_participation` (`workspace_id`,`recipient_hash`,`grant_id`);
--> statement-breakpoint
-- Count the first revision of every retained work and every erased work's
-- tombstone. Erasing private content does not obtain another work slot.
CREATE TRIGGER web_planning_beta_work_quota BEFORE INSERT ON web_planning_revision
WHEN NEW.revision=1
  AND EXISTS (SELECT 1 FROM web_planning_beta_author WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id)
  AND NOT EXISTS (SELECT 1 FROM web_planning_revision WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND work_id=NEW.work_id AND revision=1)
BEGIN
  SELECT RAISE(ABORT,'beta_work_limit')
   WHERE (SELECT COUNT(*) FROM web_planning_revision WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND revision=1)
       + (SELECT COUNT(*) FROM web_planning_erased WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id) >= 16;
END;
--> statement-breakpoint
-- Revoked/expired grants remain stored and therefore still count. Updates
-- and exact replays of an existing grant do not allocate another row.
CREATE TRIGGER web_planning_beta_grant_quota BEFORE INSERT ON web_planning_participation
WHEN EXISTS (SELECT 1 FROM web_planning_beta_author WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id)
  AND NOT EXISTS (SELECT 1 FROM web_planning_participation WHERE grant_id=NEW.grant_id)
BEGIN
  SELECT RAISE(ABORT,'beta_grant_limit')
   WHERE (SELECT COUNT(*) FROM web_planning_participation WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id) >= 64;
END;
