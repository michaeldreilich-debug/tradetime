// Timer with timestamp persistence — survives app close / device lock

const Timer = {
  state: null,           // null | { startTimestamp, category, note, isPaused, pausedAt, totalPausedMs }
  tickHandle: null,
  onTick: null,          // (elapsedSeconds) => void
  onStateChange: null,   // (state) => void

  async init() {
    const saved = await DB.getActiveTimer();
    if (saved) {
      this.state = saved;
      if (!saved.isPaused) this._startTicking();
      this._emit();
    }
  },

  isActive() {
    return this.state !== null;
  },

  isRunning() {
    return this.state !== null && !this.state.isPaused;
  },

  isPaused() {
    return this.state !== null && this.state.isPaused;
  },

  getElapsedSeconds() {
    if (!this.state) return 0;
    const now = this.state.isPaused ? this.state.pausedAt : Date.now();
    const total = now - this.state.startTimestamp - this.state.totalPausedMs;
    return Math.max(0, Math.floor(total / 1000));
  },

  async start(category, note) {
    this.state = {
      startTimestamp: Date.now(),
      category,
      note: note || '',
      isPaused: false,
      pausedAt: null,
      totalPausedMs: 0
    };
    await DB.setActiveTimer(this.state);
    this._startTicking();
    this._emit();
  },

  async pause() {
    if (!this.state || this.state.isPaused) return;
    this.state.isPaused = true;
    this.state.pausedAt = Date.now();
    await DB.setActiveTimer(this.state);
    this._stopTicking();
    this._emit();
  },

  async resume() {
    if (!this.state || !this.state.isPaused) return;
    const pauseDuration = Date.now() - this.state.pausedAt;
    this.state.totalPausedMs += pauseDuration;
    this.state.isPaused = false;
    this.state.pausedAt = null;
    await DB.setActiveTimer(this.state);
    this._startTicking();
    this._emit();
  },

  async updateNote(note) {
    if (!this.state) return;
    this.state.note = note;
    await DB.setActiveTimer(this.state);
  },

  async updateCategory(category) {
    if (!this.state) return;
    this.state.category = category;
    await DB.setActiveTimer(this.state);
    this._emit();
  },

  async stop() {
    if (!this.state) return null;
    const seconds = this.getElapsedSeconds();
    const snapshot = {
      category: this.state.category,
      note: this.state.note,
      duration: seconds
    };
    await this.cancel();
    return snapshot;
  },

  async cancel() {
    this._stopTicking();
    this.state = null;
    await DB.clearActiveTimer();
    this._emit();
  },

  _startTicking() {
    this._stopTicking();
    const tick = () => {
      if (this.onTick) this.onTick(this.getElapsedSeconds());
    };
    tick();
    this.tickHandle = setInterval(tick, 1000);
  },

  _stopTicking() {
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  },

  _emit() {
    if (this.onStateChange) this.onStateChange(this.state);
  }
};

// Format seconds → HH:MM:SS
function formatTime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}

// Re-sync timer display when app becomes visible again (iOS may pause JS)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Timer.isRunning() && Timer.onTick) {
    Timer.onTick(Timer.getElapsedSeconds());
  }
});
