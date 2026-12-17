CREATE TABLE `web_planning_agent_owner` (
	`workspace_id` text NOT NULL,
	`participant_id` text NOT NULL,
	`principal_hash` text NOT NULL,
	PRIMARY KEY(`workspace_id`, `participant_id`),
	FOREIGN KEY (`workspace_id`,`participant_id`) REFERENCES `web_planning_agent_connection`(`workspace_id`,`participant_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`,`principal_hash`) REFERENCES `web_planning_beta_author`(`workspace_id`,`principal_hash`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_agent_seat` ON `web_planning_agent_owner` (`workspace_id`,`principal_hash`);