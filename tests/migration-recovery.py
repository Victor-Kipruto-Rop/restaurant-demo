"""Exercise fresh install, upgrade preservation, backup and recovery on isolated SQLite fixtures."""
import sqlite3, tempfile, pathlib, hashlib
root=pathlib.Path(__file__).resolve().parents[1]
migrations=sorted((root/'migrations').glob('*.sql'))
assert len(migrations)==12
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
    apply(db,migrations[8:11])
    db.execute("UPDATE menu_items SET description='Owner-edited recipe',image='/images/custom.jpg' WHERE id='beef-stew'")
    db.execute("INSERT INTO customers(id,name,phone) VALUES('fixture','Historical customer','0700000001')")
    db.execute("INSERT INTO orders(id,access_hash,request_key,customer_id,branch_id,mode,subtotal,total) VALUES('old-order','old-hash','old-key','fixture','eldoret','pickup',1200,1200)")
    db.execute("INSERT INTO order_items(order_id,item_id,name,quantity,price,customization) VALUES('old-order','steak','Old menu name',1,1200,'Historical request')")
    old=db.execute("SELECT name,quantity,price,customization FROM order_items WHERE order_id='old-order'").fetchone()
    db.commit()
    apply(db,migrations[11:])
    assert db.execute("SELECT name,quantity,price,customization FROM order_items WHERE order_id='old-order'").fetchone()==old
    assert db.execute("SELECT menu_item_id,base_price,modifier_snapshot,catalog_revision FROM order_items WHERE order_id='old-order'").fetchone()==('steak',1200,'[]',None)
    assert db.execute("SELECT description,image,name_sw FROM menu_items WHERE id='beef-stew'").fetchone()==('Owner-edited recipe','/images/custom.jpg','')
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
    assert fresh.execute("SELECT COUNT(*),COUNT(DISTINCT image),SUM(name_sw<>''),SUM(allergens<>'') FROM menu_items").fetchone()==(48,48,48,48)
print('PASS: fresh 12 migrations, upgrade preserves custom item price, recipe, custom image and historical order, 48 translated items and photos, integrity and isolated backup/restore equality. Local SQLite only, not Cloudflare Time Travel.')
