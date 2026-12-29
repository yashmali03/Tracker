BEGIN IMMEDIATE;
CREATE TABLE tracking (
 owner TEXT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
 day TEXT NOT NULL,
 amount TEXT NOT NULL,
 readings TEXT CHECK(readings IS NULL OR json_valid(readings)),
 PRIMARY KEY(owner,day)
) WITHOUT ROWID;
CREATE INDEX by_date ON tracking(day,owner);
INSERT INTO tracking(owner,day,amount)
 SELECT records.id,j.key,j.value FROM records,json_each(records.details,'$.logs') j
 WHERE records.kind IN ('Habit','Tracker');
UPDATE records SET details=json_remove(details,'$.logs') WHERE kind IN ('Habit','Tracker');
PRAGMA user_version=3;
COMMIT;
