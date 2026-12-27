"""Exercise fresh install, upgrade preservation, backup and recovery on isolated SQLite fixtures."""
import sqlite3, tempfile, pathlib, hashlib
root=pathlib.Path(__file__).resolve().parents[1]
migrations=sorted((root/'migrations').glob('*.sql'))
assert len(migrations)==11
def apply(db, paths):
    for f in paths: db.executescript(f.read_text())
    db.commit()
def signature(db):
    return hashlib.sha256('\n'.join(db.iterdump()).encode()).hexdigest()
with tempfile.TemporaryDirectory() as temp:
    db=sqlite3.connect(pathlib.Path(temp)/'upgrade.sqlite')
    apply(db,migrations[:7])
    db.execute("UPDATE menu_items SET price=1499 WHERE id='steak'")
    db.commit()
    apply(db,migrations[7:8])
    # Old verified sessions survive the additive migration with independent management IDs.
    db.execute("INSERT INTO auth_sessions(token_hash,subject,kind,expires_at,mfa_verified) VALUES('migration-test','fixture','customer',2000000000000,1)")
    db.commit()
    apply(db,migrations[8:])
    session=db.execute("SELECT session_id,created_at,last_seen_at,expires_at FROM auth_sessions WHERE token_hash='migration-test'").fetchone()
    assert len(session[0])==32 and session[1]>0 and session[2]>0 and session[3]==2000000000000

    assert db.execute("SELECT price FROM menu_items WHERE id='steak'").fetchone()==(1499,)
    assert db.execute('SELECT COUNT(*) FROM menu_items').fetchone()==(48,)
    assert not db.execute('PRAGMA foreign_key_check').fetchall()
    backup=sqlite3.connect(pathlib.Path(temp)/'backup.sqlite')
    db.backup(backup)
    expected=signature(backup)
    db.execute("UPDATE menu_items SET price=1 WHERE id='steak'");db.commit()
    assert signature(db)!=expected
    recovered=sqlite3.connect(pathlib.Path(temp)/'recovered.sqlite')
    backup.backup(recovered)
    assert signature(recovered)==expected
    assert recovered.execute('PRAGMA integrity_check').fetchone()==('ok',)
    fresh=sqlite3.connect(':memory:');apply(fresh,migrations)
    assert fresh.execute('SELECT COUNT(*) FROM menu_items').fetchone()==(48,)
    assert not fresh.execute('PRAGMA foreign_key_check').fetchall()
print('PASS: fresh 11 migrations, upgrade preserves custom item price, 48 items, integrity and isolated backup/restore equality. Local SQLite only, not Cloudflare Time Travel.')
