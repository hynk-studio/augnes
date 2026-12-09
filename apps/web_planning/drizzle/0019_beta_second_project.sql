CREATE TABLE `web_planning_beta_second_project` (
	`workspace_id` text NOT NULL,
	`principal_hash` text NOT NULL,
	`primary_project_id` text NOT NULL,
	`project_id` text,
	PRIMARY KEY(`workspace_id`, `principal_hash`),
	FOREIGN KEY (`workspace_id`,`principal_hash`) REFERENCES `web_planning_beta_author`(`workspace_id`,`principal_hash`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`workspace_id`,`primary_project_id`) REFERENCES `web_planning_workspace`(`workspace_id`,`project_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`,`project_id`) REFERENCES `web_planning_workspace`(`workspace_id`,`project_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "web_planning_beta_second_distinct" CHECK("web_planning_beta_second_project"."project_id" <> "web_planning_beta_second_project"."primary_project_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_beta_second_assigned` ON `web_planning_beta_second_project` (`workspace_id`,`project_id`);--> statement-breakpoint
CREATE VIEW `web_planning_beta_project_bindings` AS SELECT workspace_id, principal_hash, project_id FROM web_planning_beta_author WHERE project_id IS NOT NULL
UNION ALL
SELECT s.workspace_id, s.principal_hash, s.project_id FROM web_planning_beta_second_project s
JOIN web_planning_beta_author b ON b.workspace_id=s.workspace_id AND b.principal_hash=s.principal_hash AND b.project_id=s.primary_project_id
JOIN web_planning_workspace p ON p.workspace_id=s.workspace_id AND p.project_id=s.primary_project_id AND p.owner_login_hash=s.principal_hash AND p.singleton<>1
JOIN web_planning_workspace w ON w.workspace_id=s.workspace_id AND w.project_id=s.project_id AND w.owner_login_hash=s.principal_hash AND w.singleton<>1;
--> statement-breakpoint
-- Two bound projects share the seat's original limits, even for older Workers.
-- Keep the original triggers in place for seats with just their primary project.
CREATE TRIGGER web_planning_beta_second_work_quota BEFORE INSERT ON web_planning_revision
WHEN NEW.revision=1 AND NOT EXISTS (SELECT 1 FROM web_planning_revision
  WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND work_id=NEW.work_id AND revision=1)
BEGIN
  SELECT RAISE(ABORT,'beta_work_limit') FROM web_planning_beta_project_bindings target
    JOIN web_planning_beta_project_bindings other ON other.workspace_id=target.workspace_id
      AND other.principal_hash=target.principal_hash AND other.project_id<>target.project_id
    WHERE target.workspace_id=NEW.workspace_id AND target.project_id=NEW.project_id
      AND (SELECT COUNT(*) FROM web_planning_revision WHERE workspace_id=NEW.workspace_id
        AND project_id IN (target.project_id,other.project_id) AND revision=1)
      + (SELECT COUNT(*) FROM web_planning_erased WHERE workspace_id=NEW.workspace_id
        AND project_id IN (target.project_id,other.project_id)) >= 16;
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_second_grant_quota BEFORE INSERT ON web_planning_participation
WHEN NOT EXISTS (SELECT 1 FROM web_planning_participation WHERE grant_id=NEW.grant_id)
BEGIN
  SELECT RAISE(ABORT,'beta_grant_limit') FROM web_planning_beta_project_bindings target
    JOIN web_planning_beta_project_bindings other ON other.workspace_id=target.workspace_id
      AND other.principal_hash=target.principal_hash AND other.project_id<>target.project_id
    WHERE target.workspace_id=NEW.workspace_id AND target.project_id=NEW.project_id
      AND (SELECT COUNT(*) FROM web_planning_participation WHERE workspace_id=NEW.workspace_id
        AND project_id IN (target.project_id,other.project_id)) >= 64;
END;
--> statement-breakpoint
-- A partially restored schema may still have an assigned pair. Refuse new
-- allocations in that pair when the corresponding aggregate check is absent.
CREATE TRIGGER web_planning_beta_second_work_guard BEFORE INSERT ON web_planning_revision
WHEN NEW.revision=1 AND NOT EXISTS (SELECT 1 FROM sqlite_master WHERE type='trigger'
    AND name='web_planning_beta_second_work_quota' AND tbl_name='web_planning_revision')
  AND NOT EXISTS (SELECT 1 FROM web_planning_revision WHERE workspace_id=NEW.workspace_id
    AND project_id=NEW.project_id AND work_id=NEW.work_id AND revision=1)
  AND EXISTS (SELECT 1 FROM web_planning_beta_project_bindings target JOIN web_planning_beta_project_bindings other
    ON other.workspace_id=target.workspace_id AND other.principal_hash=target.principal_hash AND other.project_id<>target.project_id
    WHERE target.workspace_id=NEW.workspace_id AND target.project_id=NEW.project_id)
BEGIN
  SELECT RAISE(ABORT,'beta_quota_unavailable');
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_second_grant_guard BEFORE INSERT ON web_planning_participation
WHEN NOT EXISTS (SELECT 1 FROM sqlite_master WHERE type='trigger'
    AND name='web_planning_beta_second_grant_quota' AND tbl_name='web_planning_participation')
  AND NOT EXISTS (SELECT 1 FROM web_planning_participation WHERE grant_id=NEW.grant_id)
  AND EXISTS (SELECT 1 FROM web_planning_beta_project_bindings target JOIN web_planning_beta_project_bindings other
    ON other.workspace_id=target.workspace_id AND other.principal_hash=target.principal_hash AND other.project_id<>target.project_id
    WHERE target.workspace_id=NEW.workspace_id AND target.project_id=NEW.project_id)
BEGIN
  SELECT RAISE(ABORT,'beta_quota_unavailable');
END;
