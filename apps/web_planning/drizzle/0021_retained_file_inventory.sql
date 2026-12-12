CREATE INDEX `web_planning_file_inventory` ON `web_planning_file` (`workspace_id`,`project_id`,`work_id`,`digest`,`bytes`);
--> statement-breakpoint
DROP TRIGGER web_planning_file_quota;
--> statement-breakpoint
CREATE TRIGGER web_planning_file_inventory_quota BEFORE INSERT ON web_planning_file
WHEN NOT EXISTS (
  SELECT 1 FROM web_planning_file WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id
    AND work_id=NEW.work_id AND digest=NEW.digest
)
BEGIN
  SELECT CASE
    WHEN COUNT(*) >= 1024 THEN RAISE(ABORT, 'file_history_count_exceeded')
    WHEN COALESCE(SUM(bytes), 0) + NEW.bytes > 8388608 THEN RAISE(ABORT, 'file_history_bytes_exceeded')
    WHEN COALESCE(SUM(bytes), 0) + NEW.bytes > 1048576 THEN
      CASE WHEN NOT EXISTS (
        SELECT 1 FROM web_planning_revision WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id
          AND work_id=NEW.work_id AND json_type(envelope,'$.exchange')='object'
      ) THEN RAISE(ABORT, 'file_history_bytes_exceeded') END
  END FROM web_planning_file INDEXED BY web_planning_file_inventory
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND work_id=NEW.work_id;
END;
