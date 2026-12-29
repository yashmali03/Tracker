BEGIN IMMEDIATE;
CREATE TABLE records(
 id TEXT PRIMARY KEY CHECK(length(id) between 1 and 100),
 kind TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(trim(title)) > 0),
 day TEXT,
 updated TEXT NOT NULL,
 details TEXT NOT NULL CHECK(json_valid(details))
) STRICT;
CREATE INDEX schedule ON records(kind,day);
CREATE INDEX recent ON records(updated);
CREATE TABLE links(source TEXT REFERENCES records ON DELETE CASCADE,target TEXT REFERENCES records ON DELETE CASCADE,role TEXT NOT NULL,PRIMARY KEY(source,target,role));
CREATE INDEX backlinks ON links(target);
CREATE TABLE history(seq INTEGER PRIMARY KEY,id TEXT REFERENCES records ON DELETE CASCADE,revision TEXT NOT NULL);
CREATE INDEX revisions ON history(id,seq DESC);
CREATE VIRTUAL TABLE search USING fts5(title,body,tags);
CREATE TRIGGER remove_index AFTER DELETE ON records BEGIN DELETE FROM search WHERE rowid=old.rowid; END;
CREATE TRIGGER add_index AFTER INSERT ON records BEGIN INSERT INTO search(rowid,title,body,tags) VALUES(new.rowid,new.title,json_extract(new.details,'$.body'),json_extract(new.details,'$.tags')); END;
CREATE TRIGGER edit_index AFTER UPDATE ON records BEGIN UPDATE search SET title=new.title,body=json_extract(new.details,'$.body'),tags=json_extract(new.details,'$.tags') WHERE rowid=old.rowid; END;
PRAGMA user_version=1;
COMMIT;
