// TradeTime — main app orchestrator

const MIN_DURATION_SECONDS = 60;
const CATEGORIES = ['Video', 'BIAS', 'Research', 'Live', 'Journal', 'Sonstiges'];

const App = {
  selectedCategory: 'Video',
  mode: 'timer',
  lastSavedSession: null,
  undoTimeout: null,
  editingSessionId: null,
  editingCategory: 'Video',

  async init() {
    await DB.open();
    await Timer.init();

    this._wireTabs();
    this._wireModeToggle();
    this._wireCategories();
    this._wireTimer();
    this._wireManual();
    this._wireToast();
    this._wireSettings();
    this._wireEditModal();

    Timer.onTick = (s) => this._updateTimerDisplay(s);
    Timer.onStateChange = (state) => this._renderTimerControls(state);

    // Initial render
    this._updateWeekChip();
    this._renderTimerControls(Timer.state);
    this._updateTimerDisplay(Timer.getElapsedSeconds());
    await this._refreshStats();
    await this._refreshHistory();
    await this._refreshLastBackup();

    // Re-render every minute (in case week changes)
    setInterval(() => this._updateWeekChip(), 60000);
  },

  // ---------- Navigation ----------
  _wireTabs() {
    document.querySelectorAll('.tab-bar .tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        document.querySelectorAll('.tab-bar .tab').forEach(t => t.classList.toggle('active', t === btn));
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById('screen-' + tab).classList.add('active');
        if (tab === 'history') this._refreshHistory();
        if (tab === 'timer') this._refreshStats();
        if (tab === 'settings') this._refreshLastBackup();
      });
    });
  },

  // ---------- Mode toggle (Timer / Manual) ----------
  _wireModeToggle() {
    document.querySelectorAll('.mode-toggle button').forEach(btn => {
      btn.addEventListener('click', () => {
        if (Timer.isActive()) {
          this._showToast('Timer läuft — erst stoppen', null);
          return;
        }
        const mode = btn.dataset.mode;
        this.mode = mode;
        document.querySelectorAll('.mode-toggle button').forEach(b => b.classList.toggle('active', b === btn));
        document.getElementById('timer-mode').classList.toggle('hidden', mode !== 'timer');
        document.getElementById('manual-mode').classList.toggle('hidden', mode !== 'manual');
      });
    });
  },

  // ---------- Categories ----------
  _wireCategories() {
    document.querySelectorAll('#categories .cat').forEach(btn => {
      btn.addEventListener('click', async () => {
        const cat = btn.dataset.cat;
        this.selectedCategory = cat;
        document.querySelectorAll('#categories .cat').forEach(c => c.classList.toggle('active', c === btn));
        if (Timer.isActive()) {
          await Timer.updateCategory(cat);
        }
      });
    });
  },

  // ---------- Timer mode ----------
  _wireTimer() {
    document.getElementById('note-input').addEventListener('input', (e) => {
      if (Timer.isActive()) Timer.updateNote(e.target.value);
    });
  },

  _renderTimerControls(state) {
    const controls = document.getElementById('timer-controls');
    const status = document.getElementById('timer-status');
    const noteInput = document.getElementById('note-input');

    if (!state) {
      controls.innerHTML = '<button class="btn btn-primary" id="btn-start">Start</button>';
      status.innerHTML = '&nbsp;';
      status.className = 'timer-status';
      document.getElementById('btn-start').addEventListener('click', () => this._handleStart());
      // restore selected category indicator
      document.querySelectorAll('#categories .cat').forEach(c =>
        c.classList.toggle('active', c.dataset.cat === this.selectedCategory)
      );
    } else {
      // sync category UI to active timer
      this.selectedCategory = state.category;
      document.querySelectorAll('#categories .cat').forEach(c =>
        c.classList.toggle('active', c.dataset.cat === state.category)
      );
      noteInput.value = state.note || '';

      if (state.isPaused) {
        controls.innerHTML = `
          <button class="btn" id="btn-resume">Fortsetzen</button>
          <button class="btn btn-primary" id="btn-stop">Stop</button>
        `;
        status.innerHTML = '<span class="dot"></span>Pausiert';
        status.className = 'timer-status paused';
        document.getElementById('btn-resume').addEventListener('click', () => Timer.resume());
        document.getElementById('btn-stop').addEventListener('click', () => this._handleStop());
      } else {
        controls.innerHTML = `
          <button class="btn" id="btn-pause">Pause</button>
          <button class="btn btn-primary" id="btn-stop">Stop</button>
        `;
        status.innerHTML = '<span class="dot"></span>Läuft';
        status.className = 'timer-status running';
        document.getElementById('btn-pause').addEventListener('click', () => Timer.pause());
        document.getElementById('btn-stop').addEventListener('click', () => this._handleStop());
      }
    }
  },

  _updateTimerDisplay(seconds) {
    document.getElementById('timer-display').textContent = formatTime(seconds);
  },

  async _handleStart() {
    const note = document.getElementById('note-input').value;
    await Timer.start(this.selectedCategory, note);
  },

  async _handleStop() {
    const snapshot = await Timer.stop();
    if (!snapshot) return;
    document.getElementById('note-input').value = '';

    if (snapshot.duration < MIN_DURATION_SECONDS) {
      this._confirm(
        'Wirklich speichern?',
        `Nur ${snapshot.duration} Sekunden — das ist sehr kurz. Trotzdem speichern oder verwerfen?`,
        async () => { await this._saveSession(snapshot); },
        'Speichern',
        true
      );
    } else {
      await this._saveSession(snapshot);
    }
  },

  // ---------- Manual mode ----------
  _wireManual() {
    document.getElementById('btn-manual-save').addEventListener('click', async () => {
      const h = parseInt(document.getElementById('manual-hours').value) || 0;
      const m = parseInt(document.getElementById('manual-minutes').value) || 0;
      const duration = h * 3600 + m * 60;
      if (duration <= 0) {
        this._showToast('Bitte Zeit eingeben', null);
        return;
      }
      const note = document.getElementById('manual-note').value;
      await this._saveSession({
        category: this.selectedCategory,
        note,
        duration
      });
      document.getElementById('manual-hours').value = '';
      document.getElementById('manual-minutes').value = '';
      document.getElementById('manual-note').value = '';
    });
  },

  // ---------- Save session ----------
  async _saveSession(snapshot) {
    const now = new Date();
    const session = {
      id: Date.now(),
      category: snapshot.category,
      note: snapshot.note || '',
      duration: snapshot.duration,
      date: localDateString(now),
      week: getISOWeek(now),
      month: now.getMonth() + 1,
      year: getISOWeekYear(now),
      createdAt: now.toISOString()
    };
    await DB.addSession(session);
    this.lastSavedSession = session;
    this._showToast('Session gespeichert', async () => {
      await DB.deleteSession(session.id);
      this.lastSavedSession = null;
      await this._refreshStats();
      await this._refreshHistory();
      this._hideToast();
    });
    await this._refreshStats();
    await this._refreshHistory();
  },

  // ---------- Stats ----------
  _updateWeekChip() {
    const now = new Date();
    document.getElementById('current-week').textContent = `KW ${getISOWeek(now)}`;
    const months = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
    document.getElementById('history-month').textContent = months[now.getMonth()];
  },

  async _refreshStats() {
    const now = new Date();
    const sessions = await DB.getSessionsForWeek(getISOWeekYear(now), getISOWeek(now));
    const totalSeconds = sessions.reduce((sum, s) => sum + s.duration, 0);
    const hours = (totalSeconds / 3600).toFixed(1).replace('.', ',');
    document.getElementById('stat-hours').innerHTML = `${hours}<span class="unit">h</span>`;
    document.getElementById('stat-sessions').textContent = sessions.length;
  },

  // ---------- History ----------
  async _refreshHistory() {
    const sessions = await DB.getAllSessions();
    const list = document.getElementById('history-list');

    if (sessions.length === 0) {
      list.innerHTML = '<div class="empty-state">Noch keine Sessions</div>';
      return;
    }

    sessions.sort((a, b) => b.id - a.id);

    const groups = {};
    for (const s of sessions) {
      if (!groups[s.date]) groups[s.date] = [];
      groups[s.date].push(s);
    }

    const today = localDateString(new Date());
    const yesterday = localDateString(new Date(Date.now() - 86400000));

    let html = '';
    for (const date of Object.keys(groups).sort().reverse()) {
      let label;
      if (date === today) label = `Heute · ${formatDateShort(date)}`;
      else if (date === yesterday) label = `Gestern · ${formatDateShort(date)}`;
      else label = formatDateLong(date);

      html += `<div class="day-header">${label}</div>`;
      for (const s of groups[date]) {
        const dotClass = ['Video', 'Live'].includes(s.category) ? '' : ['Sonstiges', 'Journal'].includes(s.category) ? 'soft' : 'dim';
        const time = formatDurationHuman(s.duration);
        const noteText = s.note ? ` · ${escapeHtml(s.note)}` : '';
        const timeOfDay = new Date(s.id).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
        html += `
          <button class="history-item" data-id="${s.id}" style="background:transparent;border:0;border-bottom:1px solid var(--border-soft);width:100%;text-align:left;cursor:pointer;font-family:inherit;color:inherit;">
            <div class="history-left">
              <div class="history-dot ${dotClass}"></div>
              <div class="history-info">
                <div class="cat-name">${escapeHtml(s.category)}</div>
                <div class="meta">${timeOfDay}${noteText}</div>
              </div>
            </div>
            <div class="history-time">${time}</div>
          </button>
        `;
      }
    }

    list.innerHTML = html;

    list.querySelectorAll('.history-item').forEach(el => {
      el.addEventListener('click', () => this._openEditModal(parseInt(el.dataset.id)));
    });
  },

  // ---------- Edit modal ----------
  _wireEditModal() {
    const modal = document.getElementById('edit-modal');
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this._closeEditModal();
    });
    document.querySelectorAll('#edit-categories .cat').forEach(btn => {
      btn.addEventListener('click', () => {
        this.editingCategory = btn.dataset.cat;
        document.querySelectorAll('#edit-categories .cat').forEach(c => c.classList.toggle('active', c === btn));
      });
    });
    document.getElementById('edit-save').addEventListener('click', () => this._saveEdit());
    document.getElementById('edit-delete').addEventListener('click', () => this._deleteEdit());
  },

  async _openEditModal(id) {
    const all = await DB.getAllSessions();
    const session = all.find(s => s.id === id);
    if (!session) return;
    this.editingSessionId = id;
    this.editingCategory = session.category;

    const time = new Date(session.id).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
    document.getElementById('edit-subtitle').textContent = time;

    document.querySelectorAll('#edit-categories .cat').forEach(c =>
      c.classList.toggle('active', c.dataset.cat === session.category)
    );

    document.getElementById('edit-hours').value = Math.floor(session.duration / 3600);
    document.getElementById('edit-minutes').value = Math.floor((session.duration % 3600) / 60);
    document.getElementById('edit-note').value = session.note || '';

    document.getElementById('edit-modal').classList.add('visible');
  },

  _closeEditModal() {
    document.getElementById('edit-modal').classList.remove('visible');
    this.editingSessionId = null;
  },

  async _saveEdit() {
    if (!this.editingSessionId) return;
    const all = await DB.getAllSessions();
    const session = all.find(s => s.id === this.editingSessionId);
    if (!session) return;
    const h = parseInt(document.getElementById('edit-hours').value) || 0;
    const m = parseInt(document.getElementById('edit-minutes').value) || 0;
    session.duration = h * 3600 + m * 60;
    session.category = this.editingCategory;
    session.note = document.getElementById('edit-note').value;
    await DB.updateSession(session);
    this._closeEditModal();
    await this._refreshStats();
    await this._refreshHistory();
    this._showToast('Session aktualisiert', null);
  },

  async _deleteEdit() {
    const id = this.editingSessionId;
    if (!id) return;
    this._confirm(
      'Session löschen?',
      'Diese Session wird unwiderruflich entfernt.',
      async () => {
        await DB.deleteSession(id);
        this._closeEditModal();
        await this._refreshStats();
        await this._refreshHistory();
        this._showToast('Session gelöscht', null);
      },
      'Löschen',
      true
    );
  },

  // ---------- Settings ----------
  _wireSettings() {
    document.getElementById('btn-export').addEventListener('click', async () => {
      const count = await Backup.export();
      this._showToast(`${count} Sessions exportiert`, null);
      await this._refreshLastBackup();
    });

    document.getElementById('btn-import').addEventListener('click', () => {
      document.getElementById('import-file').click();
    });

    document.getElementById('import-file').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const count = await Backup.import(file, 'merge');
        await this._refreshStats();
        await this._refreshHistory();
        this._showToast(`${count} Sessions importiert`, null);
      } catch (err) {
        this._showToast('Fehler: ' + err.message, null);
      }
      e.target.value = '';
    });

    document.getElementById('btn-clear').addEventListener('click', () => {
      this._confirm(
        'Alle Daten löschen?',
        'Diese Aktion löscht alle Sessions unwiderruflich. Erstelle vorher ein Backup, falls du die Daten behalten willst.',
        async () => {
          await DB.clearAllSessions();
          await this._refreshStats();
          await this._refreshHistory();
          this._showToast('Alle Daten gelöscht', null);
        },
        'Löschen',
        true
      );
    });
  },

  async _refreshLastBackup() {
    const s = await DB.getSetting('lastBackup');
    const el = document.getElementById('last-backup');
    if (!s) {
      el.textContent = 'nie';
    } else {
      el.textContent = new Date(s.timestamp).toLocaleDateString('de-DE', {
        day: '2-digit', month: '2-digit', year: 'numeric'
      });
    }
  },

  // ---------- Toast ----------
  _wireToast() {
    document.getElementById('toast-action').addEventListener('click', () => {
      if (this.toastAction) this.toastAction();
    });
  },

  _showToast(message, action) {
    clearTimeout(this.undoTimeout);
    document.getElementById('toast-msg').textContent = message;
    document.getElementById('toast-action').style.display = action ? '' : 'none';
    this.toastAction = action;
    document.getElementById('toast').classList.add('visible');
    this.undoTimeout = setTimeout(() => this._hideToast(), action ? 5000 : 2200);
  },

  _hideToast() {
    document.getElementById('toast').classList.remove('visible');
    this.toastAction = null;
  },

  // ---------- Confirm dialog ----------
  _confirm(title, text, onOk, okLabel = 'Bestätigen', isDanger = false) {
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-text').textContent = text;
    const okBtn = document.getElementById('confirm-ok');
    okBtn.textContent = okLabel;
    okBtn.classList.toggle('btn-danger', isDanger);
    okBtn.classList.toggle('btn-primary', !isDanger);

    const modal = document.getElementById('confirm-modal');
    modal.classList.add('visible');

    const close = () => modal.classList.remove('visible');
    const cancelBtn = document.getElementById('confirm-cancel');
    const cleanup = () => {
      okBtn.removeEventListener('click', okHandler);
      cancelBtn.removeEventListener('click', cancelHandler);
      modal.removeEventListener('click', backdropHandler);
    };
    const okHandler = async () => { cleanup(); close(); await onOk(); };
    const cancelHandler = () => { cleanup(); close(); };
    const backdropHandler = (e) => { if (e.target === modal) cancelHandler(); };

    okBtn.addEventListener('click', okHandler);
    cancelBtn.addEventListener('click', cancelHandler);
    modal.addEventListener('click', backdropHandler);
  }
};

// ---------- Helpers ----------

function localDateString(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ISO 8601 week (used in Germany — KW)
function getISOWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function getISOWeekYear(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  return d.getUTCFullYear();
}

function formatDateShort(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.`;
}

function formatDateLong(iso) {
  const [y, m, d] = iso.split('-');
  const date = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
  return date.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: 'long' });
}

function formatDurationHuman(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, '0')}`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// Init
document.addEventListener('DOMContentLoaded', () => App.init());

// Register service worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
