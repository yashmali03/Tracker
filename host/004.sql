BEGIN IMMEDIATE;
CREATE TABLE documents(owner TEXT PRIMARY KEY REFERENCES records(id) ON DELETE CASCADE,data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
CREATE TABLE revision_docs(seq INTEGER PRIMARY KEY REFERENCES history(seq) ON DELETE CASCADE,data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
INSERT INTO documents SELECT id,json_object('rich',json_extract(details,'$.rich'),'markdown',json_extract(details,'$.markdown')) FROM records WHERE json_type(details,'$.rich')='text' OR json_type(details,'$.markdown')='text';
INSERT INTO revision_docs SELECT seq,json_object('rich',json_extract(revision,'$.rich'),'markdown',json_extract(revision,'$.markdown')) FROM history WHERE json_type(revision,'$.rich')='text' OR json_type(revision,'$.markdown')='text';
UPDATE records SET details=json_remove(details,'$.rich','$.markdown') WHERE id IN (SELECT owner FROM documents);
UPDATE history SET revision=json_remove(revision,'$.rich','$.markdown') WHERE seq IN (SELECT seq FROM revision_docs);
CREATE TRIGGER snapshot_doc AFTER INSERT ON history BEGIN
 INSERT INTO revision_docs SELECT new.seq,data FROM documents WHERE owner=new.id;
END;
PRAGMA user_version=4;
COMMIT;
