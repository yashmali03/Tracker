BEGIN IMMEDIATE;
CREATE TABLE attachments(
 id INTEGER PRIMARY KEY,
 owner TEXT NOT NULL REFERENCES records ON DELETE CASCADE,
 name TEXT NOT NULL CHECK(length(name)>0),
 bytes BLOB NOT NULL CHECK(length(bytes)<=20971520)
) STRICT;
CREATE INDEX attachment_owner ON attachments(owner);
PRAGMA user_version=2;
COMMIT;
