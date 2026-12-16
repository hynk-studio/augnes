CREATE TABLE `web_planning_beta_default` (
	`singleton` integer PRIMARY KEY NOT NULL,
	`profile` text NOT NULL,
	FOREIGN KEY (`profile`) REFERENCES `web_planning_beta_policy`(`profile`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "web_planning_beta_one_default" CHECK("web_planning_beta_default"."singleton"=1)
);
--> statement-breakpoint
CREATE TABLE `web_planning_beta_issuance` (
	`grant_id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`project_id` text NOT NULL,
	`issued_ms` integer,
	`disclosure_bytes` integer NOT NULL,
	FOREIGN KEY (`grant_id`) REFERENCES `web_planning_participation`(`grant_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`,`project_id`) REFERENCES `web_planning_beta_portfolio`(`workspace_id`,`project_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "web_planning_disclosure_size" CHECK(typeof("web_planning_beta_issuance"."disclosure_bytes")='integer' AND "web_planning_beta_issuance"."disclosure_bytes">0)
);
--> statement-breakpoint
CREATE INDEX `web_planning_issuance_window` ON `web_planning_beta_issuance` (`workspace_id`,`project_id`,`issued_ms`);--> statement-breakpoint
CREATE TABLE `web_planning_beta_override` (
	`workspace_id` text NOT NULL,
	`principal_hash` text NOT NULL,
	`profile` text NOT NULL,
	PRIMARY KEY(`workspace_id`, `principal_hash`),
	FOREIGN KEY (`profile`) REFERENCES `web_planning_beta_policy`(`profile`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`,`principal_hash`) REFERENCES `web_planning_beta_author`(`workspace_id`,`principal_hash`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `web_planning_beta_policy` (
	`profile` text PRIMARY KEY NOT NULL,
	`projects` integer NOT NULL,
	`works` integer NOT NULL,
	`storage_bytes` integer NOT NULL,
	`reserve_bytes` integer NOT NULL,
	`active_grants` integer NOT NULL,
	`issued_grants` integer NOT NULL,
	`daily_projects` integer NOT NULL,
	`daily_works` integer NOT NULL,
	CONSTRAINT "web_planning_beta_policy_bounds" CHECK(
    length("web_planning_beta_policy"."profile") BETWEEN 1 AND 64
    AND typeof("web_planning_beta_policy"."projects")='integer' AND "web_planning_beta_policy"."projects" BETWEEN 1 AND 100
    AND typeof("web_planning_beta_policy"."works")='integer' AND "web_planning_beta_policy"."works" BETWEEN 1 AND 4096
    AND typeof("web_planning_beta_policy"."storage_bytes")='integer' AND "web_planning_beta_policy"."storage_bytes" BETWEEN 1 AND 1073741824
    AND typeof("web_planning_beta_policy"."reserve_bytes")='integer' AND "web_planning_beta_policy"."reserve_bytes" BETWEEN 0 AND "web_planning_beta_policy"."storage_bytes"-1
    AND typeof("web_planning_beta_policy"."active_grants")='integer' AND "web_planning_beta_policy"."active_grants" BETWEEN 1 AND 1024
    AND typeof("web_planning_beta_policy"."issued_grants")='integer' AND "web_planning_beta_policy"."issued_grants" BETWEEN 1 AND 16384
    AND typeof("web_planning_beta_policy"."daily_projects")='integer' AND "web_planning_beta_policy"."daily_projects" BETWEEN 1 AND 1024
    AND typeof("web_planning_beta_policy"."daily_works")='integer' AND "web_planning_beta_policy"."daily_works" BETWEEN 1 AND 16384)
);
--> statement-breakpoint
CREATE TABLE `web_planning_beta_portfolio` (
	`workspace_id` text NOT NULL,
	`project_id` text NOT NULL,
	`principal_hash` text NOT NULL,
	`initial_work_id` text,
	`created_ms` integer,
	`archived` integer DEFAULT 0 NOT NULL,
	`lifecycle_version` integer DEFAULT 1 NOT NULL,
	`archive_epoch` integer DEFAULT 0 NOT NULL,
	`stored_bytes` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`workspace_id`, `project_id`),
	FOREIGN KEY (`workspace_id`,`project_id`) REFERENCES `web_planning_workspace`(`workspace_id`,`project_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "web_planning_portfolio_values" CHECK("web_planning_beta_portfolio"."archived" IN (0,1) AND "web_planning_beta_portfolio"."lifecycle_version">0 AND "web_planning_beta_portfolio"."archive_epoch">=0
    AND typeof("web_planning_beta_portfolio"."stored_bytes")='integer' AND "web_planning_beta_portfolio"."stored_bytes">=0)
);
--> statement-breakpoint
CREATE INDEX `web_planning_portfolio_owner` ON `web_planning_beta_portfolio` (`workspace_id`,`principal_hash`,`project_id`);--> statement-breakpoint
CREATE TABLE `web_planning_beta_work` (
	`workspace_id` text NOT NULL,
	`project_id` text NOT NULL,
	`work_id` text NOT NULL,
	`created_ms` integer,
	`archived` integer DEFAULT 0 NOT NULL,
	`lifecycle_version` integer DEFAULT 1 NOT NULL,
	`head_revision` integer NOT NULL,
	`recorded_at` text,
	`revision_bytes` integer DEFAULT 0 NOT NULL,
	`file_bytes` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`workspace_id`, `project_id`, `work_id`),
	FOREIGN KEY (`workspace_id`,`project_id`) REFERENCES `web_planning_beta_portfolio`(`workspace_id`,`project_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "web_planning_beta_work_values" CHECK("web_planning_beta_work"."archived" IN (0,1) AND "web_planning_beta_work"."lifecycle_version">0 AND "web_planning_beta_work"."head_revision">=0
    AND typeof("web_planning_beta_work"."revision_bytes")='integer' AND "web_planning_beta_work"."revision_bytes">=0
    AND typeof("web_planning_beta_work"."file_bytes")='integer' AND "web_planning_beta_work"."file_bytes">=0)
);
--> statement-breakpoint
CREATE INDEX `web_planning_beta_recent` ON `web_planning_beta_work` (`workspace_id`,`project_id`,recorded_at DESC,`work_id`) WHERE "web_planning_beta_work"."head_revision">0;--> statement-breakpoint
CREATE INDEX `web_planning_live_invitations` ON `web_planning_participation` (`workspace_id`,`project_id`,`expires`,`work_id`) WHERE "web_planning_participation"."revoked_at" IS NULL;
--> statement-breakpoint
-- Quiesce both writers. Require the complete predecessor before replacing the
-- legacy quotas. No previous assignment, history, key or disclosure is edited.
CREATE TABLE web_planning_lifecycle_guard (ok INTEGER NOT NULL CHECK(ok=1));
--> statement-breakpoint
INSERT INTO web_planning_lifecycle_guard
SELECT (SELECT count(*)=1 AND min(version)=6 FROM web_planning_schema)
  AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='web_planning_file_inventory_quota')
  AND NOT EXISTS(SELECT 1 FROM web_planning_beta_author b WHERE b.project_id IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM web_planning_workspace w WHERE w.workspace_id=b.workspace_id AND w.project_id=b.project_id
      AND w.owner_login_hash=b.principal_hash AND w.singleton<>1))
  AND NOT EXISTS(SELECT 1 FROM web_planning_beta_second_project s WHERE s.project_id IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM web_planning_beta_project_bindings b WHERE b.workspace_id=s.workspace_id
      AND b.principal_hash=s.principal_hash AND b.project_id=s.project_id));
--> statement-breakpoint
-- Configuration lives in D1 so the two ingress Workers and delegated writes
-- enforce the same policy. Keep the smaller profile until the plan is verified.
INSERT INTO web_planning_beta_policy
  (profile,projects,works,storage_bytes,reserve_bytes,active_grants,issued_grants,daily_projects,daily_works)
VALUES ('free',5,64,24*1048576,1048576,16,64,20,256),
       ('paid',5,64,128*1048576,1048576,16,64,20,256);
--> statement-breakpoint
INSERT INTO web_planning_beta_default(singleton,profile) VALUES (1,'free');
--> statement-breakpoint
-- The original project save used the creation key as the first revision's
-- request key. Never substitute the mutable continuation pointer. If the first
-- work was erased before migration there may be no surviving original ID.
INSERT INTO web_planning_beta_portfolio(workspace_id,project_id,principal_hash,initial_work_id)
SELECT b.workspace_id,b.project_id,b.principal_hash,r.work_id
FROM web_planning_beta_project_bindings b JOIN web_planning_workspace w USING(workspace_id,project_id)
LEFT JOIN web_planning_revision r ON r.workspace_id=w.workspace_id AND r.project_id=w.project_id
  AND r.revision=1 AND w.creation_key='beta:'||r.request_key;
--> statement-breakpoint
INSERT INTO web_planning_lifecycle_guard
SELECT NOT EXISTS(SELECT 1 FROM web_planning_beta_portfolio p WHERE p.initial_work_id IS NULL
  AND NOT EXISTS(SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=p.workspace_id AND e.project_id=p.project_id));
--> statement-breakpoint
-- This deliberately expensive independent source is for migration and
-- quiescent reconciliation only. Byte counts use the stored UTF-8 and BLOB
-- representations, never a sum of references in revision manifests.
CREATE VIEW web_planning_beta_history_source AS
SELECT r.workspace_id,r.project_id,r.work_id,max(r.revision) AS head_revision,
  (SELECT h.envelope ->> '$.recorded_at' FROM web_planning_revision h
    WHERE h.workspace_id=r.workspace_id AND h.project_id=r.project_id AND h.work_id=r.work_id
    ORDER BY h.revision DESC LIMIT 1) AS recorded_at,
  sum(length(CAST(r.envelope AS BLOB))) AS revision_bytes,
  coalesce((SELECT sum(length(f.body)) FROM web_planning_file f WHERE f.workspace_id=r.workspace_id
    AND f.project_id=r.project_id AND f.work_id=r.work_id),0)
  + coalesce((SELECT sum(length(CAST(part.data AS BLOB))) FROM web_planning_file_part part WHERE part.workspace_id=r.workspace_id
    AND part.project_id=r.project_id AND part.work_id=r.work_id),0) AS file_bytes
FROM web_planning_revision r JOIN web_planning_beta_portfolio p USING(workspace_id,project_id)
GROUP BY r.workspace_id,r.project_id,r.work_id;
--> statement-breakpoint
INSERT INTO web_planning_beta_work(workspace_id,project_id,work_id,head_revision,recorded_at,revision_bytes,file_bytes)
SELECT workspace_id,project_id,work_id,head_revision,recorded_at,revision_bytes,file_bytes
FROM web_planning_beta_history_source;
--> statement-breakpoint
INSERT INTO web_planning_beta_work(workspace_id,project_id,work_id,head_revision)
SELECT workspace_id,project_id,work_id,0 FROM web_planning_erased JOIN web_planning_beta_portfolio USING(workspace_id,project_id);
--> statement-breakpoint
-- Missing issue times stay NULL. Unexpired, unrevoked invitations still count
-- as active. Revocation never removes a timestamp or a disclosure.
INSERT INTO web_planning_beta_issuance(grant_id,workspace_id,project_id,disclosure_bytes)
SELECT grant_id,workspace_id,project_id,length(CAST(disclosure AS BLOB))
FROM web_planning_participation JOIN web_planning_beta_portfolio USING(workspace_id,project_id);
--> statement-breakpoint
CREATE VIEW web_planning_beta_inventory AS
SELECT p.*,
  coalesce((SELECT sum(w.revision_bytes+w.file_bytes) FROM web_planning_beta_work w
    WHERE w.workspace_id=p.workspace_id AND w.project_id=p.project_id),0)
  + coalesce((SELECT sum(i.disclosure_bytes) FROM web_planning_beta_issuance i
    WHERE i.workspace_id=p.workspace_id AND i.project_id=p.project_id),0) AS inventory_bytes,
  (SELECT count(*) FROM web_planning_beta_work w WHERE w.workspace_id=p.workspace_id AND w.project_id=p.project_id
    AND w.head_revision>0 AND w.archived=0 AND w.work_id IS NOT p.initial_work_id) AS restorable_works
FROM web_planning_beta_portfolio p;
--> statement-breakpoint
UPDATE web_planning_beta_portfolio AS p SET stored_bytes=(
  SELECT inventory_bytes FROM web_planning_beta_inventory i WHERE i.workspace_id=p.workspace_id AND i.project_id=p.project_id);
--> statement-breakpoint
-- Read authority is independent of mutable policy and metering health.
CREATE VIEW web_planning_beta_projects AS
SELECT p.* FROM web_planning_beta_portfolio p CROSS JOIN web_planning_beta_author b USING(workspace_id,principal_hash)
JOIN web_planning_workspace w ON w.workspace_id=p.workspace_id AND w.project_id=p.project_id
  AND w.owner_login_hash=p.principal_hash AND w.singleton<>1
WHERE b.project_id IS NOT NULL AND EXISTS (SELECT 1 FROM web_planning_workspace first
  WHERE first.workspace_id=b.workspace_id AND first.project_id=b.project_id
    AND first.owner_login_hash=b.principal_hash AND first.singleton<>1);
--> statement-breakpoint
CREATE VIEW web_planning_beta_clock AS
SELECT CAST(round((julianday('now')-2440587.5)*86400000) AS INTEGER) AS ms;
--> statement-breakpoint
CREATE VIEW web_planning_beta_limits AS
SELECT b.workspace_id,b.principal_hash,v.* FROM web_planning_beta_author b
JOIN web_planning_beta_default d ON d.singleton=1
LEFT JOIN web_planning_beta_override o ON o.workspace_id=b.workspace_id AND o.principal_hash=b.principal_hash
JOIN web_planning_beta_policy v ON v.profile=coalesce(o.profile,d.profile);
--> statement-breakpoint
-- Read compact work and issuance metadata, never the histories or file bodies.
-- Use scalar seeks per selected member. A missing binding or byte disagreement
-- denies growth without suppressing reads, exports, revocations or erasure.
CREATE VIEW web_planning_beta_usage AS
SELECT l.*,
  (SELECT count(*) FROM web_planning_beta_portfolio p WHERE p.workspace_id=l.workspace_id
    AND p.principal_hash=l.principal_hash AND p.archived=0) AS project_count,
  coalesce((SELECT sum(i.restorable_works) FROM web_planning_beta_inventory i WHERE i.workspace_id=l.workspace_id
    AND i.principal_hash=l.principal_hash AND i.archived=0),0) AS work_count,
  coalesce((SELECT sum(p.stored_bytes) FROM web_planning_beta_portfolio p WHERE p.workspace_id=l.workspace_id
    AND p.principal_hash=l.principal_hash),0) AS bytes_used,
  (SELECT count(*) FROM web_planning_beta_portfolio p CROSS JOIN web_planning_participation g USING(workspace_id,project_id)
    WHERE p.workspace_id=l.workspace_id AND p.principal_hash=l.principal_hash AND g.revoked_at IS NULL AND g.expires>clock.ms
      AND NOT EXISTS(SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=g.workspace_id
        AND e.project_id=g.project_id AND e.work_id=g.work_id)) AS grant_count,
  (SELECT count(*) FROM web_planning_beta_portfolio p CROSS JOIN web_planning_beta_issuance i USING(workspace_id,project_id)
    WHERE p.workspace_id=l.workspace_id AND p.principal_hash=l.principal_hash AND i.issued_ms>clock.ms-2592000000) AS issued_count,
  (SELECT count(*) FROM web_planning_beta_portfolio p WHERE p.workspace_id=l.workspace_id AND p.principal_hash=l.principal_hash
    AND p.created_ms>clock.ms-86400000) AS recent_projects,
  (SELECT count(*) FROM web_planning_beta_portfolio p CROSS JOIN web_planning_beta_work w USING(workspace_id,project_id)
    WHERE p.workspace_id=l.workspace_id AND p.principal_hash=l.principal_hash
      AND w.work_id IS NOT p.initial_work_id AND w.created_ms>clock.ms-86400000) AS recent_works
FROM web_planning_beta_limits l CROSS JOIN web_planning_beta_clock clock
WHERE NOT EXISTS(SELECT 1 FROM web_planning_beta_inventory i WHERE i.workspace_id=l.workspace_id
    AND i.principal_hash=l.principal_hash AND (i.inventory_bytes<>i.stored_bytes OR NOT EXISTS(
      SELECT 1 FROM web_planning_beta_projects bp WHERE bp.workspace_id=i.workspace_id AND bp.project_id=i.project_id)))
  AND NOT EXISTS(SELECT 1 FROM web_planning_workspace w WHERE w.workspace_id=l.workspace_id
    AND w.owner_login_hash=l.principal_hash AND w.creation_key GLOB 'beta:*' AND NOT EXISTS(
      SELECT 1 FROM web_planning_beta_portfolio p WHERE p.workspace_id=w.workspace_id AND p.project_id=w.project_id
        AND p.principal_hash=l.principal_hash));
--> statement-breakpoint
CREATE VIEW web_planning_beta_scope AS
SELECT p.project_id,p.initial_work_id,p.archived,u.* FROM web_planning_beta_projects p
JOIN web_planning_beta_usage u USING(workspace_id,principal_hash)
WHERE EXISTS(SELECT 1 FROM web_planning_beta_ready);
--> statement-breakpoint
-- Include missing bindings during a partial restore. Pre-beta projects with
-- the same owner and the installed workspace have no such registration.
CREATE VIEW web_planning_beta_protected AS
SELECT workspace_id,project_id FROM web_planning_beta_portfolio
UNION ALL
SELECT w.workspace_id,w.project_id FROM web_planning_workspace w
JOIN web_planning_beta_author b ON b.workspace_id=w.workspace_id AND b.principal_hash=w.owner_login_hash
WHERE w.singleton<>1 AND w.creation_key GLOB 'beta:*';
--> statement-breakpoint
DROP TRIGGER web_planning_beta_work_quota;
--> statement-breakpoint
DROP TRIGGER web_planning_beta_grant_quota;
--> statement-breakpoint
DROP TRIGGER web_planning_beta_second_work_quota;
--> statement-breakpoint
DROP TRIGGER web_planning_beta_second_grant_quota;
--> statement-breakpoint
DROP TRIGGER web_planning_beta_second_work_guard;
--> statement-breakpoint
DROP TRIGGER web_planning_beta_second_grant_guard;
--> statement-breakpoint
-- A second, independent guard per growth path detects a missing quota trigger.
-- Every product writer, including the private Worker, uses these same tables.
CREATE VIEW web_planning_beta_ready AS SELECT 1 AS ready
-- Inspect the required triggers and indexes in one catalog pass.
WHERE (SELECT count(*) FROM sqlite_master WHERE (type='trigger' AND name IN (
  'web_planning_beta_revision_guard','web_planning_beta_work_quota','web_planning_beta_file_guard',
  'web_planning_beta_file_quota','web_planning_beta_grant_guard','web_planning_beta_grant_quota',
  'web_planning_beta_erasure','web_planning_beta_file_deleted','web_planning_beta_revision_deleted',
  'web_planning_beta_continuation_guard','web_planning_beta_public_guard','web_planning_beta_listing_guard',
  'web_planning_beta_listing_update','web_planning_beta_release_guard','web_planning_beta_release_update',
  'web_planning_file_inventory_quota','web_planning_beta_child_state','web_planning_beta_plan_change'))
  OR (type='index' AND name IN ('web_planning_beta_project','web_planning_participation_recipient')))=20
  AND EXISTS(SELECT 1 FROM web_planning_schema WHERE version=7);
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_revision_guard BEFORE INSERT ON web_planning_revision
WHEN EXISTS(SELECT 1 FROM web_planning_beta_protected WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id)
BEGIN
  SELECT RAISE(ABORT,'beta_quota_unavailable') WHERE NOT EXISTS(SELECT 1 FROM web_planning_beta_ready);
  SELECT RAISE(ABORT,'work_erased') WHERE EXISTS(SELECT 1 FROM web_planning_erased
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND work_id=NEW.work_id);
END;
--> statement-breakpoint
-- AFTER INSERT runs only for a real allocation. A failed check rolls back the
-- whole D1 batch, including a new project, decision or multipart file.
CREATE TRIGGER web_planning_beta_work_quota AFTER INSERT ON web_planning_revision
WHEN EXISTS(SELECT 1 FROM web_planning_beta_protected WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id)
BEGIN
  SELECT RAISE(ABORT,'beta_quota_unavailable') WHERE NOT EXISTS(SELECT 1 FROM web_planning_beta_scope
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id);
  SELECT CASE
    WHEN u.archived THEN RAISE(ABORT,'beta_project_archived')
    WHEN w.archived THEN RAISE(ABORT,'beta_work_archived')
    WHEN coalesce(w.head_revision,0)<>NEW.revision-1 THEN RAISE(ABORT,'beta_quota_unavailable')
    WHEN NEW.revision=1 AND NEW.work_id=u.initial_work_id AND u.project_count>u.projects THEN RAISE(ABORT,'beta_project_limit')
    WHEN NEW.revision=1 AND NEW.work_id=u.initial_work_id AND u.recent_projects>u.daily_projects THEN RAISE(ABORT,'beta_creation_limit')
    WHEN NEW.revision=1 AND NEW.work_id IS NOT u.initial_work_id AND u.work_count>=u.works THEN RAISE(ABORT,'beta_work_limit')
    WHEN NEW.revision=1 AND NEW.work_id IS NOT u.initial_work_id AND u.recent_works>=u.daily_works THEN RAISE(ABORT,'beta_creation_limit')
    WHEN u.bytes_used+length(CAST(NEW.envelope AS BLOB))>u.storage_bytes-
      CASE WHEN (NEW.envelope ->> '$.exchange.kind'='return' AND json_type(NEW.envelope,'$.exchange.contributor')='object')
        OR json_type(NEW.envelope,'$.return_use')='object' OR json_type(NEW.envelope,'$.return_reassessment')='object'
        THEN 0 ELSE u.reserve_bytes END THEN RAISE(ABORT,'beta_storage_limit')
    END
  FROM web_planning_beta_scope u LEFT JOIN web_planning_beta_work w
    ON w.workspace_id=u.workspace_id AND w.project_id=u.project_id AND w.work_id=NEW.work_id
  WHERE u.workspace_id=NEW.workspace_id AND u.project_id=NEW.project_id;

  INSERT INTO web_planning_beta_work(workspace_id,project_id,work_id,created_ms,head_revision,recorded_at,revision_bytes)
  VALUES(NEW.workspace_id,NEW.project_id,NEW.work_id,(SELECT ms FROM web_planning_beta_clock),
    NEW.revision,NEW.envelope ->> '$.recorded_at',length(CAST(NEW.envelope AS BLOB)))
  ON CONFLICT(workspace_id,project_id,work_id) DO UPDATE SET
    head_revision=excluded.head_revision,recorded_at=excluded.recorded_at,
    revision_bytes=revision_bytes+excluded.revision_bytes,lifecycle_version=lifecycle_version+1;
  UPDATE web_planning_beta_portfolio SET stored_bytes=stored_bytes+length(CAST(NEW.envelope AS BLOB)),
    lifecycle_version=lifecycle_version+1 WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_file_guard BEFORE INSERT ON web_planning_file
WHEN EXISTS(SELECT 1 FROM web_planning_beta_protected WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id)
  AND NOT EXISTS(SELECT 1 FROM web_planning_beta_ready)
BEGIN
  SELECT RAISE(ABORT,'beta_quota_unavailable');
END;
--> statement-breakpoint
-- Each digest has one header per work. A multipart header reserves its exact
-- encoded length before its parts commit in this transaction. Reusing a digest
-- has no AFTER INSERT and cannot double-charge either representation.
CREATE TRIGGER web_planning_beta_file_quota AFTER INSERT ON web_planning_file
WHEN EXISTS(SELECT 1 FROM web_planning_beta_protected WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id)
BEGIN
  SELECT RAISE(ABORT,'beta_quota_unavailable') WHERE NOT EXISTS(SELECT 1 FROM web_planning_beta_scope u
    JOIN web_planning_beta_work w USING(workspace_id,project_id)
    WHERE u.workspace_id=NEW.workspace_id AND u.project_id=NEW.project_id AND w.work_id=NEW.work_id AND w.head_revision>0);
  SELECT CASE
    WHEN u.archived THEN RAISE(ABORT,'beta_project_archived')
    WHEN w.archived THEN RAISE(ABORT,'beta_work_archived')
    WHEN u.bytes_used+coalesce(length(NEW.body),4*((NEW.bytes+2)/3))>u.storage_bytes-
      CASE WHEN (r.envelope ->> '$.exchange.kind'='return' AND json_type(r.envelope,'$.exchange.contributor')='object')
        OR r.envelope ->> '$.return_use.output.digest'=NEW.digest
        OR r.envelope ->> '$.return_reassessment.output.digest'=NEW.digest
        THEN 0 ELSE u.reserve_bytes END
      THEN RAISE(ABORT,'beta_storage_limit') END
  FROM web_planning_beta_scope u JOIN web_planning_beta_work w USING(workspace_id,project_id)
  JOIN web_planning_revision r ON r.workspace_id=w.workspace_id AND r.project_id=w.project_id
    AND r.work_id=w.work_id AND r.revision=w.head_revision
  WHERE u.workspace_id=NEW.workspace_id AND u.project_id=NEW.project_id AND w.work_id=NEW.work_id;
  UPDATE web_planning_beta_work SET file_bytes=file_bytes+coalesce(length(NEW.body),4*((NEW.bytes+2)/3))
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND work_id=NEW.work_id;
  UPDATE web_planning_beta_portfolio SET stored_bytes=stored_bytes+coalesce(length(NEW.body),4*((NEW.bytes+2)/3))
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_grant_guard BEFORE INSERT ON web_planning_participation
WHEN EXISTS(SELECT 1 FROM web_planning_beta_protected WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id)
  AND NOT EXISTS(SELECT 1 FROM web_planning_beta_ready)
BEGIN
  SELECT RAISE(ABORT,'beta_quota_unavailable');
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_grant_quota AFTER INSERT ON web_planning_participation
WHEN EXISTS(SELECT 1 FROM web_planning_beta_protected WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id)
BEGIN
  SELECT RAISE(ABORT,'beta_quota_unavailable') WHERE NOT EXISTS(SELECT 1 FROM web_planning_beta_scope u
    JOIN web_planning_beta_work w USING(workspace_id,project_id) WHERE u.workspace_id=NEW.workspace_id
      AND u.project_id=NEW.project_id AND w.work_id=NEW.work_id AND w.head_revision>0);
  SELECT CASE
    WHEN u.archived THEN RAISE(ABORT,'beta_project_archived')
    WHEN w.archived THEN RAISE(ABORT,'beta_work_archived')
    WHEN u.grant_count>u.active_grants THEN RAISE(ABORT,'beta_grant_limit')
    WHEN u.issued_count>=u.issued_grants THEN RAISE(ABORT,'beta_issuance_limit')
    WHEN u.bytes_used+length(CAST(NEW.disclosure AS BLOB))>u.storage_bytes-u.reserve_bytes
      THEN RAISE(ABORT,'beta_storage_limit') END
  FROM web_planning_beta_scope u JOIN web_planning_beta_work w USING(workspace_id,project_id)
  WHERE u.workspace_id=NEW.workspace_id AND u.project_id=NEW.project_id AND w.work_id=NEW.work_id;
  INSERT INTO web_planning_beta_issuance(grant_id,workspace_id,project_id,issued_ms,disclosure_bytes)
    SELECT NEW.grant_id,NEW.workspace_id,NEW.project_id,ms,length(CAST(NEW.disclosure AS BLOB)) FROM web_planning_beta_clock;
  UPDATE web_planning_beta_portfolio SET stored_bytes=stored_bytes+length(CAST(NEW.disclosure AS BLOB))
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id;
END;
--> statement-breakpoint
-- Only removed payload is credited. Tombstones and independent grant records
-- survive. The original erasure transaction still owns deletion and rollback.
CREATE TRIGGER web_planning_beta_erasure AFTER INSERT ON web_planning_erased
BEGIN
  UPDATE web_planning_beta_work SET head_revision=0,recorded_at=NULL,lifecycle_version=lifecycle_version+1
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND work_id=NEW.work_id;
  UPDATE web_planning_beta_portfolio SET lifecycle_version=lifecycle_version+1
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_file_deleted AFTER DELETE ON web_planning_file
BEGIN
  UPDATE web_planning_beta_work SET file_bytes=file_bytes-coalesce(length(OLD.body),4*((OLD.bytes+2)/3))
    WHERE workspace_id=OLD.workspace_id AND project_id=OLD.project_id AND work_id=OLD.work_id;
  UPDATE web_planning_beta_portfolio SET stored_bytes=stored_bytes-coalesce(length(OLD.body),4*((OLD.bytes+2)/3))
    WHERE workspace_id=OLD.workspace_id AND project_id=OLD.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_revision_deleted AFTER DELETE ON web_planning_revision
BEGIN
  UPDATE web_planning_beta_work SET revision_bytes=revision_bytes-length(CAST(OLD.envelope AS BLOB))
    WHERE workspace_id=OLD.workspace_id AND project_id=OLD.project_id AND work_id=OLD.work_id;
  UPDATE web_planning_beta_portfolio SET stored_bytes=stored_bytes-length(CAST(OLD.envelope AS BLOB))
    WHERE workspace_id=OLD.workspace_id AND project_id=OLD.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_plan_change AFTER UPDATE OF continuation_work_id ON web_planning_workspace
WHEN OLD.continuation_work_id IS NOT NEW.continuation_work_id
BEGIN
  UPDATE web_planning_beta_portfolio SET lifecycle_version=lifecycle_version+1
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id;
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_child_state AFTER UPDATE OF archived ON web_planning_beta_work
WHEN OLD.archived<>NEW.archived
BEGIN
  UPDATE web_planning_beta_portfolio SET lifecycle_version=lifecycle_version+1
    WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id;
END;
--> statement-breakpoint
-- No new mandate, publication or grant can race an archive. A withdrawal or
-- revocation remains possible independently of policy, storage and lifecycle.
CREATE VIEW web_planning_beta_frozen AS
SELECT p.workspace_id,p.project_id,w.work_id FROM web_planning_beta_portfolio p
JOIN web_planning_beta_work w USING(workspace_id,project_id) WHERE p.archived=1 OR w.archived=1;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_continuation_guard BEFORE INSERT ON web_planning_continuation
WHEN EXISTS(SELECT 1 FROM web_planning_beta_frozen WHERE workspace_id=NEW.workspace_id
  AND project_id=NEW.project_id AND work_id=NEW.work_id)
BEGIN
  SELECT RAISE(ABORT,'beta_work_archived');
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_public_guard BEFORE INSERT ON web_planning_public_request
WHEN EXISTS(SELECT 1 FROM web_planning_beta_frozen WHERE workspace_id=NEW.workspace_id
  AND project_id=NEW.project_id AND work_id=NEW.work_id)
BEGIN
  SELECT RAISE(ABORT,'beta_work_archived');
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_listing_guard BEFORE INSERT ON web_planning_project_listing
WHEN NEW.material IS NOT NULL AND EXISTS(SELECT 1 FROM web_planning_beta_portfolio
  WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND archived=1)
BEGIN
  SELECT RAISE(ABORT,'beta_project_archived');
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_listing_update BEFORE UPDATE OF material ON web_planning_project_listing
WHEN NEW.material IS NOT NULL AND EXISTS(SELECT 1 FROM web_planning_beta_portfolio
  WHERE workspace_id=NEW.workspace_id AND project_id=NEW.project_id AND archived=1)
BEGIN
  SELECT RAISE(ABORT,'beta_project_archived');
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_release_guard BEFORE INSERT ON web_planning_return_publication
WHEN EXISTS(SELECT 1 FROM web_planning_beta_frozen WHERE workspace_id=NEW.workspace_id
  AND project_id=NEW.project_id AND work_id IN (NEW.source_work_id,NEW.destination_work_id))
BEGIN
  SELECT RAISE(ABORT,'beta_work_archived');
END;
--> statement-breakpoint
CREATE TRIGGER web_planning_beta_release_update BEFORE UPDATE OF material ON web_planning_return_publication
WHEN NEW.revoked_at IS NULL AND EXISTS(SELECT 1 FROM web_planning_beta_frozen WHERE workspace_id=NEW.workspace_id
  AND project_id=NEW.project_id AND work_id IN (NEW.source_work_id,NEW.destination_work_id))
BEGIN
  SELECT RAISE(ABORT,'beta_work_archived');
END;
--> statement-breakpoint
-- Keep unsettled obligations explicit. A saved owner disposition can include
-- deferral. An unshared private request alone grants no one a right to return.
CREATE VIEW web_planning_beta_external_obligations AS
SELECT workspace_id,project_id,work_id,'grant' AS reason FROM web_planning_participation
  WHERE revoked_at IS NULL AND expires>(SELECT ms FROM web_planning_beta_clock)
UNION ALL
SELECT workspace_id,project_id,work_id,'continuation' FROM web_planning_continuation
  WHERE revoked_at IS NULL AND expires>(SELECT ms FROM web_planning_beta_clock)
UNION ALL
SELECT workspace_id,project_id,work_id,'public_request' FROM web_planning_public_request
  WHERE revoked_at IS NULL AND expires>(SELECT ms FROM web_planning_beta_clock)
UNION ALL
SELECT p.workspace_id,p.project_id,p.work_id,'application' FROM web_planning_public_request p
  JOIN web_planning_request_application a USING(publication_id) WHERE a.decision IS NULL AND a.invalidated_at IS NULL
    AND a.expires>(SELECT ms FROM web_planning_beta_clock);
--> statement-breakpoint
CREATE VIEW web_planning_beta_obligations AS
SELECT o.* FROM web_planning_beta_external_obligations o
  WHERE NOT EXISTS(SELECT 1 FROM web_planning_erased e WHERE e.workspace_id=o.workspace_id
    AND e.project_id=o.project_id AND e.work_id=o.work_id)
UNION ALL
SELECT workspace_id,project_id,NULL,'listing' FROM web_planning_project_listing WHERE material IS NOT NULL
UNION ALL
SELECT workspace_id,project_id,source_work_id,'release' FROM web_planning_return_publication
  WHERE revoked_at IS NULL AND released_revision IS NULL AND expires>(SELECT ms FROM web_planning_beta_clock)
UNION ALL
SELECT workspace_id,project_id,destination_work_id,'release' FROM web_planning_return_publication
  WHERE revoked_at IS NULL AND released_revision IS NULL AND expires>(SELECT ms FROM web_planning_beta_clock)
UNION ALL
SELECT r.workspace_id,r.project_id,r.work_id,'decision' FROM web_planning_revision r
  WHERE r.envelope ->> '$.exchange.kind'='return'
    AND EXISTS(SELECT 1 FROM json_each(r.envelope,'$.exchange.artifacts') a WHERE NOT EXISTS(
      SELECT 1 FROM web_planning_revision d WHERE d.workspace_id=r.workspace_id AND d.project_id=r.project_id
        AND d.envelope ->> '$.return_use.returned.fingerprint'=r.fingerprint AND d.envelope ->> '$.return_use.index'=a.key));
--> statement-breakpoint
-- A v6 Worker cannot expose the complete portfolio or lifecycle. Change the
-- marker last. A failed migration must not advertise the new writer contract.
DROP TABLE web_planning_schema;
--> statement-breakpoint
CREATE TABLE `web_planning_schema` (
	`version` integer PRIMARY KEY NOT NULL,
	CONSTRAINT "web_planning_schema_version" CHECK("web_planning_schema"."version" = 7)
);
--> statement-breakpoint
INSERT INTO web_planning_schema(version) VALUES (7);
--> statement-breakpoint
INSERT INTO web_planning_lifecycle_guard SELECT EXISTS(SELECT 1 FROM web_planning_beta_ready);
--> statement-breakpoint
DROP TABLE web_planning_lifecycle_guard;
