import sqlite3
from pathlib import Path
db=sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE talent_tracks (id TEXT PRIMARY KEY,artist TEXT,title TEXT,genre TEXT);
CREATE TABLE talent_artist_uploads (upload_key TEXT PRIMARY KEY,receipt_id TEXT,artist_name TEXT,artist_key TEXT,month_key TEXT,state TEXT,created_at TEXT,uploaded_at TEXT,consumed_at TEXT,track_id TEXT);
INSERT INTO talent_tracks VALUES
 ('b7792089-1beb-42e5-8458-9749513e37f0','Theory','Boss sauce','Rap'),
 ('346ff40e-bf77-4b1e-b121-60bfc154a1c3','Theory','Go Away','Rap'),
 ('other-theory','Theory','Another song','Rap'),
 ('other-1','Another artist','Song','Rap'),
 ('other-2','Another artist','Song','Rap'),
 ('other-3','Another artist','Song','Rap'),
 ('other-4','Another artist','Song','Rap');
INSERT INTO talent_artist_uploads(upload_key,state,track_id) VALUES('legacy:other-1','legacy','other-1');
""")
base=Path(__file__).resolve().parent.parent
db.executescript((base/'migrations/0021_gta585_airplay.sql').read_text())
flag="""COALESCE((SELECT g.permission FROM gta585_owner_permissions g WHERE g.track_id=t.id AND g.permission_version='gta585-airplay-v1'),CASE WHEN EXISTS (SELECT 1 FROM talent_artist_uploads u WHERE u.track_id=t.id AND u.state='consumed' AND u.gta585_permission=1 AND u.gta585_permission_version='gta585-airplay-v1' AND u.gta585_permission_at IS NOT NULL) THEN 1 ELSE 0 END)"""
def approved():
 return {r[0] for r in db.execute(f'SELECT t.id FROM talent_tracks t WHERE ({flag})=1')}
theory={'b7792089-1beb-42e5-8458-9749513e37f0','346ff40e-bf77-4b1e-b121-60bfc154a1c3'}
assert approved()==theory
assert db.execute("SELECT gta585_permission FROM talent_artist_uploads WHERE track_id='other-1'").fetchone()==(0,)
assert db.execute("SELECT count(*) FROM gta585_owner_permissions WHERE permission_at IS NOT NULL").fetchone()==(2,)
db.execute("INSERT INTO talent_tracks VALUES ('new','New Artist','New Song','Rap')")
db.execute("INSERT INTO talent_artist_uploads(upload_key,state,track_id,gta585_permission,gta585_permission_version,gta585_permission_at) VALUES('test','uploaded','new',1,'gta585-airplay-v1','2026-12-30T00:00:00Z')")
assert approved()==theory
db.execute("UPDATE talent_artist_uploads SET state='consumed' WHERE upload_key='test'")
assert approved()==theory|{'new'}
db.execute("INSERT INTO gta585_owner_permissions VALUES ('new',0,'gta585-airplay-v1','2026-12-30T00:00:00Z','revoked')")
assert approved()==theory
db.execute("DELETE FROM talent_tracks WHERE id='b7792089-1beb-42e5-8458-9749513e37f0'")
assert approved()==theory-{'b7792089-1beb-42e5-8458-9749513e37f0'}
print('GTA585 SQLite migration and permission query passed: exact owner approvals, no legacy blanket consent, consumed receipt, revocation and deletion')
