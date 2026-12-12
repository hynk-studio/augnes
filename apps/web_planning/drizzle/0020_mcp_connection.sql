CREATE TABLE `web_planning_mcp_connection` (
	`workspace_id` text NOT NULL,
	`user_hash` text NOT NULL,
	`connection_id` text NOT NULL,
	`client_hash` text NOT NULL,
	`first_seen` integer NOT NULL,
	`state` text NOT NULL,
	`version` integer NOT NULL,
	PRIMARY KEY(`workspace_id`, `user_hash`, `connection_id`),
	CONSTRAINT "web_planning_mcp_state" CHECK("web_planning_mcp_connection"."state" IN ('active','paused','disconnected')),
	CONSTRAINT "web_planning_mcp_version" CHECK("web_planning_mcp_connection"."version" BETWEEN 1 AND 9007199254740991)
);
