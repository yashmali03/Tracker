BEGIN IMMEDIATE;
-- Keep one copy of each distinct historical rich payload per record.
DROP TRIGGER snapshot_doc;
ALTER TABLE revision_docs RENAME TO old_revision_docs;
CREATE TABLE revision_content(
 version INTEGER PRIMARY KEY,
 owner TEXT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
 data TEXT NOT NULL CHECK(json_valid(data))
) STRICT;
CREATE INDEX content_owner ON revision_content(owner);
CREATE TABLE revision_refs(
 seq INTEGER PRIMARY KEY REFERENCES history(seq) ON DELETE CASCADE,
 version INTEGER NOT NULL REFERENCES revision_content(version) ON DELETE CASCADE
) STRICT;
CREATE INDEX content_versions ON revision_refs(version);
INSERT INTO revision_content(owner,data)
 SELECT DISTINCT h.id,d.data FROM old_revision_docs d JOIN history h USING(seq);
INSERT INTO revision_refs
 SELECT d.seq,c.version FROM old_revision_docs d JOIN history h USING(seq)
 JOIN revision_content c ON c.owner=h.id AND c.data=d.data;
DROP TABLE old_revision_docs;
CREATE VIEW revision_docs AS SELECT r.seq,c.data FROM revision_refs r JOIN revision_content c USING(version);
CREATE TRIGGER snapshot_doc AFTER INSERT ON history BEGIN
 INSERT INTO revision_content(owner,data)
 SELECT d.owner,d.data FROM documents d WHERE d.owner=new.id AND NOT EXISTS(
 SELECT 1 FROM revision_content c WHERE c.owner=d.owner AND c.data=d.data);
 INSERT INTO revision_refs SELECT new.seq,c.version FROM revision_content c JOIN documents d
 ON d.owner=c.owner AND d.data=c.data WHERE c.owner=new.id;
END;
CREATE TRIGGER trim_content AFTER DELETE ON revision_refs BEGIN
 DELETE FROM revision_content WHERE version=old.version AND NOT EXISTS(
 SELECT 1 FROM revision_refs WHERE version=old.version);
END;
PRAGMA user_version=5;
COMMIT;
