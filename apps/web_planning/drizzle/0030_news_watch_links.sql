CREATE TABLE `web_planning_news_link` (
	`workspace_id` text NOT NULL,
	`snapshot` text NOT NULL,
	`id` text NOT NULL,
	`revision` integer NOT NULL,
	`pair` text NOT NULL,
	`proposer` text NOT NULL,
	`actor` text NOT NULL,
	`operation_id` text NOT NULL,
	`fingerprint` text NOT NULL,
	`action` text NOT NULL,
	`state` text NOT NULL,
	`candidate` text NOT NULL,
	`note` text NOT NULL,
	`created_ms` integer NOT NULL,
	PRIMARY KEY(`workspace_id`, `id`, `revision`),
	CONSTRAINT "web_planning_news_event" CHECK(typeof("web_planning_news_link"."revision")='integer' AND "web_planning_news_link"."revision" BETWEEN 1 AND 24
    AND ("web_planning_news_link"."action"='submit')=("web_planning_news_link"."revision"=1)
    AND (("web_planning_news_link"."action" IN ('submit','revise') AND "web_planning_news_link"."state"='pending')
      OR ("web_planning_news_link"."action"='recommend' AND "web_planning_news_link"."state"='recommended')
      OR ("web_planning_news_link"."action"='reject' AND "web_planning_news_link"."state"='rejected')
      OR ("web_planning_news_link"."action"='approve' AND "web_planning_news_link"."state"='approved')
      OR ("web_planning_news_link"."action"='withdraw' AND "web_planning_news_link"."state"='withdrawn'))),
	CONSTRAINT "web_planning_news_content" CHECK(json_valid("web_planning_news_link"."candidate") AND json_type("web_planning_news_link"."candidate")='object'
    AND length("web_planning_news_link"."note")<=800 AND typeof("web_planning_news_link"."created_ms")='integer')
);
--> statement-breakpoint
CREATE INDEX `web_planning_news_pair` ON `web_planning_news_link` (`workspace_id`,`snapshot`,`pair`);--> statement-breakpoint
CREATE INDEX `web_planning_news_queue` ON `web_planning_news_link` (`workspace_id`,`snapshot`,`state`,`id`);--> statement-breakpoint
CREATE INDEX `web_planning_news_sender` ON `web_planning_news_link` (`workspace_id`,`proposer`,`created_ms`);--> statement-breakpoint
CREATE INDEX `web_planning_news_window` ON `web_planning_news_link` (`workspace_id`,`snapshot`,`created_ms`);--> statement-breakpoint
CREATE UNIQUE INDEX `web_planning_news_operation` ON `web_planning_news_link` (`workspace_id`,`actor`,`operation_id`);