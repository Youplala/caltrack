#!/usr/bin/env python3
"""CalTrack API server — SQLite + static mobile web app."""
import json, os, sqlite3
from datetime import datetime, timedelta, timezone
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

ROOT = os.path.dirname(__file__)
DB_PATH = os.path.join(ROOT, 'calories.db')
PARIS = timezone(timedelta(hours=2))  # CEST; explicit date is usually provided by clients/Hermes.

def today():
    return datetime.now(PARIS).strftime('%Y-%m-%d')

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA foreign_keys=ON')
    return conn

def init_db():
    os.makedirs(ROOT, exist_ok=True)
    db = get_db()
    db.executescript('''
CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY CHECK(id=1), weight_kg REAL DEFAULT 81, height_cm INTEGER DEFAULT 173, age INTEGER DEFAULT 25,
  activity TEXT DEFAULT 'light', activity_multiplier REAL DEFAULT 1.375, bmr INTEGER DEFAULT 1766, tdee INTEGER DEFAULT 2428,
  deficit INTEGER DEFAULT 500, target_kcal INTEGER DEFAULT 1950, protein_ratio REAL DEFAULT 0.30, carbs_ratio REAL DEFAULT 0.40,
  fat_ratio REAL DEFAULT 0.30, goal TEXT DEFAULT '77kg fin mai; vegetarian', updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS meals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('petit_dej','dejeuner','snack','diner')),
  note TEXT, created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_meals_date ON meals(date);
CREATE TABLE IF NOT EXISTS food_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, meal_id INTEGER NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
  name TEXT NOT NULL, kcal INTEGER NOT NULL, protein REAL DEFAULT 0, carbs REAL DEFAULT 0, fat REAL DEFAULT 0,
  quantity TEXT, created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_food_items_meal ON food_items(meal_id);
CREATE TABLE IF NOT EXISTS weight_log (date TEXT PRIMARY KEY, weight_kg REAL NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS steps_log (date TEXT PRIMARY KEY, steps INTEGER NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS dishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT, kcal INTEGER DEFAULT 0, protein REAL DEFAULT 0,
  carbs REAL DEFAULT 0, fat REAL DEFAULT 0, default_quantity TEXT DEFAULT '1 portion', photo TEXT, times_used INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE VIEW IF NOT EXISTS daily_totals AS
SELECT m.date, SUM(f.kcal) AS total_kcal, SUM(f.protein) AS total_protein, SUM(f.carbs) AS total_carbs,
       SUM(f.fat) AS total_fat, COUNT(DISTINCT m.id) AS meal_count
FROM meals m JOIN food_items f ON f.meal_id=m.id GROUP BY m.date;
CREATE VIEW IF NOT EXISTS meal_totals AS
SELECT m.id, m.date, m.meal_type, COUNT(f.id) AS items, SUM(f.kcal) AS kcal
FROM meals m LEFT JOIN food_items f ON f.meal_id=m.id GROUP BY m.id;
''')
    db.execute("INSERT OR IGNORE INTO profile (id) VALUES (1)")
    db.commit(); db.close()

def send_json(h, data, status=200):
    body = json.dumps(data, ensure_ascii=False).encode('utf-8')
    h.send_response(status)
    h.send_header('Content-Type','application/json; charset=utf-8')
    h.send_header('Access-Control-Allow-Origin','*')
    h.send_header('Cache-Control','no-store, no-cache, must-revalidate')
    h.send_header('Content-Length', str(len(body)))
    h.end_headers(); h.wfile.write(body)

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args, directory=ROOT, **kwargs)
    def log_message(self, fmt, *args): pass
    def _body(self):
        n=int(self.headers.get('Content-Length',0));
        return json.loads(self.rfile.read(n) or b'{}') if n else {}
    def do_OPTIONS(self):
        self.send_response(204); self.send_header('Access-Control-Allow-Origin','*'); self.send_header('Access-Control-Allow-Methods','GET, POST, DELETE, OPTIONS'); self.send_header('Access-Control-Allow-Headers','Content-Type'); self.end_headers()
    def do_GET(self):
        p=urlparse(self.path); path=p.path; qs=parse_qs(p.query)
        try:
            if path in ('/api/today','/api/day'): return self.day(qs.get('date',[None])[0])
            if path=='/api/profile': return self.profile()
            if path=='/api/history': return self.history(int(qs.get('days',['30'])[0]))
            if path=='/api/steps': return self.steps(int(qs.get('days',['14'])[0]))
            if path=='/api/dishes': return self.dishes()
            if path=='/': self.path='/index.html'
            return super().do_GET()
        except Exception as e: send_json(self, {'error': str(e)}, 500)
    def do_POST(self):
        p=urlparse(self.path); body=self._body()
        try:
            if p.path=='/api/meal': return self.add_meal(body)
            if p.path=='/api/dish': return self.add_dish(body)
            if p.path=='/api/dish/use': return self.use_dish(body)
            if p.path=='/api/profile': return self.update_profile(body)
            if p.path=='/api/steps': return self.add_steps(body)
            if p.path=='/api/weight': return self.add_weight(body)
            send_json(self, {'error':'not found'}, 404)
        except Exception as e: send_json(self, {'error': str(e)}, 500)
    def do_DELETE(self):
        p=urlparse(self.path); qs=parse_qs(p.query)
        try:
            if p.path=='/api/meal/item':
                db=get_db(); db.execute('DELETE FROM food_items WHERE id=?',(int(qs.get('id',[0])[0]),)); db.commit(); db.close(); return send_json(self, {'ok':True})
            if p.path=='/api/meal':
                db=get_db(); db.execute('DELETE FROM meals WHERE id=?',(int(qs.get('id',[0])[0]),)); db.commit(); db.close(); return send_json(self, {'ok':True})
            send_json(self, {'error':'not found'}, 404)
        except Exception as e: send_json(self, {'error': str(e)}, 500)
    def profile(self):
        db=get_db(); row=db.execute('SELECT * FROM profile WHERE id=1').fetchone(); db.close(); send_json(self, dict(row) if row else {})
    def update_profile(self, b):
        allowed=['weight_kg','height_cm','age','activity','activity_multiplier','bmr','tdee','deficit','target_kcal','protein_ratio','carbs_ratio','fat_ratio','goal']
        sets=[]; vals=[]
        for k in allowed:
            if k in b: sets.append(f'{k}=?'); vals.append(b[k])
        db=get_db()
        if sets: vals.append(1); db.execute(f"UPDATE profile SET {', '.join(sets)}, updated_at=CURRENT_TIMESTAMP WHERE id=?", vals); db.commit()
        row=db.execute('SELECT * FROM profile WHERE id=1').fetchone(); db.close(); send_json(self, dict(row))
    def day(self, date=None):
        date = date or today(); db=get_db()
        prof=db.execute('SELECT target_kcal, protein_ratio, carbs_ratio, fat_ratio FROM profile WHERE id=1').fetchone()
        meals=db.execute('SELECT id, meal_type, note, created_at FROM meals WHERE date=? ORDER BY id',(date,)).fetchall()
        result={'date':date,'target':dict(prof) if prof else {'target_kcal':1950},'meals':[],'totals':{'kcal':0,'protein':0,'carbs':0,'fat':0}}
        for m in meals:
            items=[dict(r) for r in db.execute('SELECT id, name, kcal, protein, carbs, fat, quantity FROM food_items WHERE meal_id=? ORDER BY id',(m['id'],)).fetchall()]
            totals={'kcal':sum(i['kcal'] for i in items),'protein':sum(i['protein'] or 0 for i in items),'carbs':sum(i['carbs'] or 0 for i in items),'fat':sum(i['fat'] or 0 for i in items)}
            result['meals'].append({'id':m['id'],'type':m['meal_type'],'note':m['note'],'items':items,'totals':totals})
            for k,v in totals.items(): result['totals'][k]+=v
        result['remaining']=result['target']['target_kcal']-result['totals']['kcal']; db.close(); send_json(self,result)
    def history(self, days=30):
        db=get_db(); rows=[dict(r) for r in db.execute('SELECT * FROM daily_totals ORDER BY date DESC LIMIT ?',(days,)).fetchall()]; prof=db.execute('SELECT target_kcal FROM profile WHERE id=1').fetchone(); db.close(); send_json(self, {'target': prof['target_kcal'] if prof else 1950, 'days': rows})
    def steps(self, days=14):
        db=get_db(); rows=[dict(r) for r in db.execute('SELECT date, steps FROM steps_log ORDER BY date DESC LIMIT ?',(days,)).fetchall()]; db.close(); send_json(self, rows)
    def dishes(self):
        db=get_db(); rows=[dict(r) for r in db.execute('SELECT * FROM dishes ORDER BY times_used DESC, name').fetchall()]; db.close(); send_json(self, rows)
    def add_meal(self,b):
        date=b.get('date') or today(); mt=b.get('meal_type','snack'); items=b.get('items',[]); db=get_db()
        cur=db.execute('INSERT INTO meals (date, meal_type, note) VALUES (?,?,?)',(date,mt,b.get('note'))); mid=cur.lastrowid
        for it in items:
            db.execute('INSERT INTO food_items (meal_id,name,kcal,protein,carbs,fat,quantity) VALUES (?,?,?,?,?,?,?)',(mid,it.get('name','Aliment'),int(it.get('kcal',0)),it.get('protein',0),it.get('carbs',0),it.get('fat',0),it.get('quantity','')))
        db.commit(); db.close(); send_json(self, {'ok':True,'meal_id':mid}, 201)
    def add_dish(self,b):
        name=(b.get('name') or '').strip()
        if not name: return send_json(self, {'error':'name required'}, 400)
        db=get_db()
        cur=db.execute('''INSERT INTO dishes (name, description, kcal, protein, carbs, fat, default_quantity, photo, times_used)
                          VALUES (?,?,?,?,?,?,?,?,0)''', (
            name, b.get('description',''), int(b.get('kcal') or 0), float(b.get('protein') or 0),
            float(b.get('carbs') or 0), float(b.get('fat') or 0), b.get('default_quantity') or '1 portion', b.get('photo')
        ))
        db.commit(); row=db.execute('SELECT * FROM dishes WHERE id=?',(cur.lastrowid,)).fetchone(); db.close(); send_json(self, dict(row), 201)
    def use_dish(self,b):
        dish_id=int(b.get('dish_id') or 0); date=b.get('date') or today(); mt=b.get('meal_type','snack')
        db=get_db(); dish=db.execute('SELECT * FROM dishes WHERE id=?',(dish_id,)).fetchone()
        if not dish:
            db.close(); return send_json(self, {'error':'dish not found'}, 404)
        cur=db.execute('INSERT INTO meals (date, meal_type, note) VALUES (?,?,?)',(date,mt,'Plat ajouté depuis la bibliothèque'))
        mid=cur.lastrowid
        db.execute('''INSERT INTO food_items (meal_id,name,kcal,protein,carbs,fat,quantity)
                      VALUES (?,?,?,?,?,?,?)''', (mid,dish['name'],dish['kcal'],dish['protein'],dish['carbs'],dish['fat'],dish['default_quantity']))
        db.execute('UPDATE dishes SET times_used=COALESCE(times_used,0)+1, updated_at=CURRENT_TIMESTAMP WHERE id=?',(dish_id,))
        db.commit(); db.close(); send_json(self, {'ok':True,'meal_id':mid,'dish_id':dish_id}, 201)
    def add_steps(self,b):
        db=get_db(); db.execute('INSERT OR REPLACE INTO steps_log (date, steps) VALUES (?,?)',(b.get('date') or today(), int(b['steps']))); db.commit(); db.close(); send_json(self, {'ok':True}, 201)
    def add_weight(self,b):
        db=get_db(); db.execute('INSERT OR REPLACE INTO weight_log (date, weight_kg) VALUES (?,?)',(b.get('date') or today(), float(b['weight_kg']))); db.commit(); db.close(); send_json(self, {'ok':True}, 201)

if __name__ == '__main__':
    init_db()
    print('Calories server running on http://0.0.0.0:8888')
    ThreadingHTTPServer(('0.0.0.0',8888), Handler).serve_forever()
