CREATE TABLE `web_planning_agent_connection` (
	`workspace_id` text NOT NULL,
	`connection_key` text NOT NULL,
	`participant_id` text DEFAULT (lower(hex(randomblob(16)))) NOT NULL,
	PRIMARY KEY(`workspace_id`, `connection_key`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_agent_participant` ON `web_planning_agent_connection` (`workspace_id`,`participant_id`);
--> statement-breakpoint
ALTER TABLE `web_planning_request_application` ADD `agent_participant_id` text;
--> statement-breakpoint
CREATE INDEX `web_planning_application_history` ON `web_planning_request_application` (`applicant_hash`,`publication_id`,`agent_participant_id`);
--> statement-breakpoint
-- Match the historical workos-agent/<issuer digest>/agent_reg_<id> login.
INSERT INTO web_planning_agent_connection (workspace_id,connection_key)
SELECT DISTINCT p.workspace_id,a.applicant_login
FROM web_planning_request_application a
JOIN web_planning_public_request p ON p.publication_id=a.publication_id
WHERE substr(a.applicant_login,1,13)='workos-agent/'
  AND substr(a.applicant_login,14,64) NOT GLOB '*[^0-9a-f]*'
  AND substr(a.applicant_login,78,11)='/agent_reg_'
  AND length(substr(a.applicant_login,89)) BETWEEN 1 AND 64
  AND substr(a.applicant_login,89) NOT GLOB '*[^A-Za-z0-9]*';
--> statement-breakpoint
-- Freeze attribution on each matched offer. Leave all earlier fields intact.
UPDATE web_planning_request_application AS a
SET agent_participant_id=c.participant_id
FROM web_planning_public_request p
JOIN web_planning_agent_connection c ON c.workspace_id=p.workspace_id
WHERE p.publication_id=a.publication_id AND c.connection_key=a.applicant_login;
