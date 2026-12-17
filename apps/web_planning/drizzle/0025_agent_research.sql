CREATE TABLE `web_planning_agent_research` (
	`workspace_id` text NOT NULL,
	`project_id` text NOT NULL,
	`publication_id` text NOT NULL,
	`application_id` text NOT NULL,
	`version` integer NOT NULL,
	`operation_id` text NOT NULL,
	`participant_id` text NOT NULL,
	`applicant_hash` text NOT NULL,
	`material_fingerprint` text NOT NULL,
	`kind` text NOT NULL,
	`payload` text NOT NULL,
	`payload_bytes` integer NOT NULL,
	`operation_digest` text NOT NULL,
	`result_digest` text,
	`recorded_at` text NOT NULL,
	PRIMARY KEY(`publication_id`, `application_id`, `version`),
	FOREIGN KEY (`publication_id`,`application_id`) REFERENCES `web_planning_request_application`(`publication_id`,`application_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "web_planning_agent_research_event" CHECK(typeof("web_planning_agent_research"."version")='integer' AND "web_planning_agent_research"."version" BETWEEN 1 AND 20
    AND "web_planning_agent_research"."kind" IN ('allow','revoke','result','review','record_use','recheck')
    AND ("web_planning_agent_research"."kind"='result')=("web_planning_agent_research"."result_digest" IS NOT NULL)
    AND json_valid("web_planning_agent_research"."payload") AND json_extract("web_planning_agent_research"."payload",'$.kind') IS "web_planning_agent_research"."kind"
    AND "web_planning_agent_research"."payload_bytes"=length(CAST("web_planning_agent_research"."payload" AS BLOB)) AND "web_planning_agent_research"."payload_bytes" BETWEEN 1 AND 24576)
);
--> statement-breakpoint
CREATE INDEX `web_planning_agent_research_bytes` ON `web_planning_agent_research` (`workspace_id`,`project_id`,`payload_bytes`);--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_agent_research_operation` ON `web_planning_agent_research` (`publication_id`,`application_id`,`operation_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_agent_research_result` ON `web_planning_agent_research` (`publication_id`,`result_digest`);
--> statement-breakpoint
-- Include retained public-source review material in the existing project
-- ledger. The covering index lets the inventory sum bytes without reading
-- evidence text. An empty table leaves every pre-upgrade total unchanged.
DROP VIEW web_planning_beta_inventory;
--> statement-breakpoint
CREATE VIEW web_planning_beta_inventory AS
SELECT p.*,
  coalesce((SELECT sum(w.revision_bytes+w.file_bytes) FROM web_planning_beta_work w
    WHERE w.workspace_id=p.workspace_id AND w.project_id=p.project_id),0)
  + coalesce((SELECT sum(i.disclosure_bytes) FROM web_planning_beta_issuance i
    WHERE i.workspace_id=p.workspace_id AND i.project_id=p.project_id),0)
  + coalesce((SELECT sum(r.payload_bytes) FROM web_planning_agent_research r
    WHERE r.workspace_id=p.workspace_id AND r.project_id=p.project_id),0) AS inventory_bytes,
  (SELECT count(*) FROM web_planning_beta_work w WHERE w.workspace_id=p.workspace_id AND w.project_id=p.project_id
    AND w.head_revision>0 AND w.archived=0 AND w.work_id IS NOT p.initial_work_id) AS restorable_works
FROM web_planning_beta_portfolio p;
--> statement-breakpoint
-- During offline import, the original events load before the portfolio
-- and its checkpoint totals. Online writes also recheck membership,
-- the active work, permissions and remaining capacity inside INSERT.
CREATE TRIGGER web_planning_agent_research_meter AFTER INSERT ON web_planning_agent_research
BEGIN
  UPDATE web_planning_beta_portfolio SET stored_bytes=stored_bytes+NEW.payload_bytes
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id;
END;
