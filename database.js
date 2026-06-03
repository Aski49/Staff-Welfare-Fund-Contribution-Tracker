/**
 * ============================================================
 *  HCMSL Tracker — Database Layer (IndexedDB)
 *  High Commission of Maldives in Sri Lanka
 *  Staff Welfare Fund & Contribution Tracker
 * ============================================================
 *
 *  Stores:
 *    - staff          : { id, name, title, dept, email, phone, monthlyContribution, createdAt }
 *    - contributions  : { id, staffId, staffName, staffTitle, month, year, amount, date, notes, createdAt }
 *    - expenditure    : { id, type, desc, amount, date, category, remarks, createdAt }
 *
 *  Usage (all methods return Promises):
 *    DB.staff.add(obj)       → added record
 *    DB.staff.getAll()       → array
 *    DB.staff.get(id)        → record | undefined
 *    DB.staff.update(id,obj) → updated record
 *    DB.staff.delete(id)     → true
 *    DB.staff.clear()        → true
 *    (same API for DB.contributions and DB.expenditure)
 *
 *    DB.ready               → Promise that resolves when DB is open
 *    DB.exportAll()         → { staff, contributions, expenditure }
 *    DB.importAll(data)     → replaces all data
 * ============================================================
 */

const DB = (() => {
  const DB_NAME    = 'HCMSLTracker';
  const DB_VERSION = 1;
  const STORES     = ['staff', 'contributions', 'expenditure'];

  let _db = null;

  /* ── open ────────────────────────────────────────────────── */
  const ready = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      STORES.forEach(name => {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id', autoIncrement: false });
        }
      });
    };

    req.onsuccess = (e) => {
      _db = e.target.result;
      resolve(_db);
    };

    req.onerror = () => reject(req.error);
  });

  /* ── generic store helpers ───────────────────────────────── */
  function _tx(storeName, mode) {
    return _db.transaction([storeName], mode).objectStore(storeName);
  }

  function _wrap(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror  = () => reject(req.error);
    });
  }

  function _storeAPI(storeName) {
    return {

      /** Add a new record. Assigns a unique numeric id and createdAt timestamp. */
      add(data) {
        const record = { ...data, id: Date.now() + Math.floor(Math.random() * 1000), createdAt: new Date().toISOString() };
        return ready.then(() => _wrap(_tx(storeName, 'readwrite').add(record))).then(() => record);
      },

      /** Fetch every record in the store. */
      getAll() {
        return ready.then(() => _wrap(_tx(storeName, 'readonly').getAll()));
      },

      /** Fetch a single record by id. */
      get(id) {
        return ready.then(() => _wrap(_tx(storeName, 'readonly').get(Number(id))));
      },

      /** Merge updates into an existing record. */
      update(id, changes) {
        return ready.then(() =>
          _wrap(_tx(storeName, 'readonly').get(Number(id)))
        ).then(existing => {
          if (!existing) throw new Error(`Record ${id} not found in ${storeName}`);
          const updated = { ...existing, ...changes, id: existing.id };
          return ready.then(() => _wrap(_tx(storeName, 'readwrite').put(updated))).then(() => updated);
        });
      },

      /** Delete a record by id. */
      delete(id) {
        return ready.then(() => _wrap(_tx(storeName, 'readwrite').delete(Number(id)))).then(() => true);
      },

      /** Remove all records from the store. */
      clear() {
        return ready.then(() => _wrap(_tx(storeName, 'readwrite').clear())).then(() => true);
      },

      /**
       * Query records with optional filter functions.
       * Example: DB.contributions.query({ year: 2025, month: 'January' })
       *          DB.contributions.query(c => c.staffId === 123)
       */
      query(filterOrObj) {
        return this.getAll().then(all => {
          if (typeof filterOrObj === 'function') return all.filter(filterOrObj);
          return all.filter(record =>
            Object.entries(filterOrObj).every(([k, v]) => v === '' || v === undefined || record[k] == v)
          );
        });
      },
    };
  }

  /* ── export / import ────────────────────────────────────── */
  async function exportAll() {
    const [staff, contributions, expenditure] = await Promise.all(
      STORES.map(s => _storeAPI(s).getAll())
    );
    return { staff, contributions, expenditure, exportedAt: new Date().toISOString() };
  }

  async function importAll(data) {
    for (const storeName of STORES) {
      const store = _storeAPI(storeName);
      await store.clear();
      const records = data[storeName] || [];
      for (const r of records) {
        await ready.then(() => _wrap(_tx(storeName, 'readwrite').put(r)));
      }
    }
    return true;
  }

  /* ── seed demo data (runs only if DB is empty) ──────────── */
  async function seedIfEmpty() {
    const existing = await _storeAPI('staff').getAll();
    if (existing.length > 0) return; // already has data

    const staffSeed = [
      { name: 'Aski Ahamed',     title: 'Third Secretary',      dept: 'Administration', email: 'aski@hcmaldives.lk',   phone: '+94 11 234 5671', monthlyContribution: 5000 },
      { name: 'Fathimath Riyaz', title: 'Second Secretary',     dept: 'Consular',       email: 'fathimath@hcmaldives.lk', phone: '+94 11 234 5672', monthlyContribution: 6000 },
      { name: 'Ibrahim Waheed',  title: 'First Secretary',      dept: 'Political',      email: 'ibrahim@hcmaldives.lk', phone: '+94 11 234 5673', monthlyContribution: 7000 },
      { name: 'Aminath Shafeeu', title: 'Attaché',              dept: 'Administration', email: 'aminath@hcmaldives.lk', phone: '+94 11 234 5674', monthlyContribution: 4000 },
      { name: 'Hassan Zareer',   title: 'Deputy High Commissioner', dept: 'Executive',  email: 'hassan@hcmaldives.lk',  phone: '+94 11 234 5675', monthlyContribution: 10000 },
    ];

    const addedStaff = [];
    for (const s of staffSeed) {
      const r = await _storeAPI('staff').add(s);
      addedStaff.push(r);
    }

    const months = ['January', 'February', 'March', 'April', 'May'];
    const year   = new Date().getFullYear();
    for (const staff of addedStaff) {
      for (const month of months) {
        await _storeAPI('contributions').add({
          staffId:   staff.id,
          staffName: staff.name,
          staffTitle: staff.title,
          month, year,
          amount: staff.monthlyContribution,
          date:  `${year}-${String(months.indexOf(month)+1).padStart(2,'0')}-05`,
          notes: 'Regular monthly contribution',
        });
      }
    }

    const expSeed = [
      { type:'debit',  desc:'National Day Event',       amount:45000, date:`${year}-01-26`, category:'Events',      remarks:'Venue & catering' },
      { type:'debit',  desc:'Office Supplies',          amount:8500,  date:`${year}-02-10`, category:'Operations',  remarks:'Stationery & printer ink' },
      { type:'debit',  desc:'Staff Iftar Dinner',       amount:32000, date:`${year}-03-15`, category:'Events',      remarks:'Ramadan gathering' },
      { type:'credit', desc:'External Donation',        amount:15000, date:`${year}-04-01`, category:'Income',      remarks:'Received from MNDF delegation' },
      { type:'debit',  desc:'Transport – Airport Run',  amount:4200,  date:`${year}-04-18`, category:'Transport',   remarks:'VIP arrival' },
      { type:'debit',  desc:'Farewell Lunch – Ibrahim', amount:18000, date:`${year}-05-20`, category:'Events',      remarks:'Outgoing staff farewell' },
    ];
    for (const e of expSeed) await _storeAPI('expenditure').add(e);
  }

  /* ── public API ─────────────────────────────────────────── */
  return {
    ready,
    staff:         _storeAPI('staff'),
    contributions: _storeAPI('contributions'),
    expenditure:   _storeAPI('expenditure'),
    exportAll,
    importAll,
    seedIfEmpty,
  };
})();