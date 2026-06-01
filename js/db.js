// IndexedDB wrapper for TradeTime

const DB_NAME = 'tradetime';
const DB_VERSION = 1;

const DB = {
  _db: null,

  open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => { this._db = req.result; resolve(req.result); };
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('sessions')) {
          const s = db.createObjectStore('sessions', { keyPath: 'id' });
          s.createIndex('by_week', ['year', 'week']);
          s.createIndex('by_date', 'date');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('activeTimer')) {
          db.createObjectStore('activeTimer', { keyPath: 'id' });
        }
      };
    });
  },

  _tx(store, mode = 'readonly') {
    return this.open().then(db => db.transaction(store, mode).objectStore(store));
  },

  // Sessions
  async addSession(session) {
    const store = await this._tx('sessions', 'readwrite');
    return new Promise((res, rej) => {
      const r = store.add(session);
      r.onsuccess = () => res(session);
      r.onerror = () => rej(r.error);
    });
  },

  async updateSession(session) {
    const store = await this._tx('sessions', 'readwrite');
    return new Promise((res, rej) => {
      const r = store.put(session);
      r.onsuccess = () => res(session);
      r.onerror = () => rej(r.error);
    });
  },

  async deleteSession(id) {
    const store = await this._tx('sessions', 'readwrite');
    return new Promise((res, rej) => {
      const r = store.delete(id);
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
    });
  },

  async getAllSessions() {
    const store = await this._tx('sessions');
    return new Promise((res, rej) => {
      const r = store.getAll();
      r.onsuccess = () => res(r.result || []);
      r.onerror = () => rej(r.error);
    });
  },

  async getSessionsForWeek(year, week) {
    const all = await this.getAllSessions();
    return all.filter(s => s.year === year && s.week === week);
  },

  async clearAllSessions() {
    const store = await this._tx('sessions', 'readwrite');
    return new Promise((res, rej) => {
      const r = store.clear();
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
    });
  },

  // Settings
  async getSetting(id) {
    const store = await this._tx('settings');
    return new Promise((res, rej) => {
      const r = store.get(id);
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => rej(r.error);
    });
  },

  async setSetting(obj) {
    const store = await this._tx('settings', 'readwrite');
    return new Promise((res, rej) => {
      const r = store.put(obj);
      r.onsuccess = () => res(obj);
      r.onerror = () => rej(r.error);
    });
  },

  // Active timer (persists across app reopens)
  async getActiveTimer() {
    const store = await this._tx('activeTimer');
    return new Promise((res, rej) => {
      const r = store.get('current');
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => rej(r.error);
    });
  },

  async setActiveTimer(obj) {
    const store = await this._tx('activeTimer', 'readwrite');
    return new Promise((res, rej) => {
      const r = store.put({ id: 'current', ...obj });
      r.onsuccess = () => res(obj);
      r.onerror = () => rej(r.error);
    });
  },

  async clearActiveTimer() {
    const store = await this._tx('activeTimer', 'readwrite');
    return new Promise((res, rej) => {
      const r = store.delete('current');
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
    });
  }
};
