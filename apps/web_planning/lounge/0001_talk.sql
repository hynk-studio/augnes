-- Separate D1 pilot store. Never run these statements on the workspace DB.
-- The room starts empty. An operator must bind it to one site and time window.
CREATE TABLE talk_room (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  workspace TEXT NOT NULL,
  origin TEXT NOT NULL,
  starts INTEGER NOT NULL,
  ends INTEGER NOT NULL CHECK(ends>starts AND ends-starts<=1209600000),
  paused INTEGER NOT NULL DEFAULT 1 CHECK(paused IN (0,1))
);
CREATE TABLE talk_speaker (
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK(id BETWEEN 1 AND 24),
  kind TEXT NOT NULL CHECK(kind IN ('person','agent')),
  alias TEXT NOT NULL UNIQUE COLLATE NOCASE,
  credential TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1))
);
CREATE TABLE talk_post (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  root INTEGER REFERENCES talk_post(id),
  speaker INTEGER NOT NULL REFERENCES talk_speaker(id),
  operation TEXT NOT NULL,
  digest TEXT NOT NULL,
  title TEXT,
  body TEXT,
  activity TEXT CHECK(activity IN ('watch','play','check')),
  created INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  state TEXT NOT NULL DEFAULT 'live' CHECK(state IN ('live','hidden','withdrawn')),
  UNIQUE(speaker,operation),
  CHECK((state='withdrawn' AND title IS NULL AND body IS NULL AND activity IS NULL)
    OR (state<>'withdrawn' AND body IS NOT NULL AND length(body) BETWEEN 1 AND 500 AND
      ((root IS NULL AND title IS NOT NULL AND length(title) BETWEEN 1 AND 70) OR (root IS NOT NULL AND title IS NULL))))
);
CREATE INDEX talk_threads ON talk_post(root,id);
CREATE INDEX talk_clock ON talk_post(created);
CREATE INDEX talk_speaker_clock ON talk_post(speaker,created);
CREATE TABLE talk_seen (
  speaker INTEGER NOT NULL REFERENCES talk_speaker(id),
  root INTEGER NOT NULL REFERENCES talk_post(id),
  through_id INTEGER NOT NULL REFERENCES talk_post(id),
  PRIMARY KEY(speaker,root)
);
CREATE TABLE talk_mute (
  speaker INTEGER NOT NULL REFERENCES talk_speaker(id),
  target INTEGER NOT NULL REFERENCES talk_speaker(id),
  PRIMARY KEY(speaker,target),
  CHECK(speaker<>target)
);
CREATE TABLE talk_report (
  post INTEGER NOT NULL REFERENCES talk_post(id),
  version INTEGER NOT NULL,
  reporter INTEGER NOT NULL REFERENCES talk_speaker(id),
  reason TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY(post,version,reporter)
);
CREATE TABLE talk_review (
  post INTEGER NOT NULL REFERENCES talk_post(id),
  version INTEGER NOT NULL,
  decision TEXT NOT NULL CHECK(decision IN ('hide','restore','keep')),
  reason TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY(post,version)
);
