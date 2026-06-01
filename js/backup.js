// Backup: Export / Import all sessions as JSON

const Backup = {
  async export() {
    const sessions = await DB.getAllSessions();
    const payload = {
      app: 'TradeTime',
      version: 1,
      exportedAt: new Date().toISOString(),
      sessions
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `tradetime-backup-${today}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    await DB.setSetting({ id: 'lastBackup', timestamp: Date.now() });
    return sessions.length;
  },

  async import(file, mode = 'merge') {
    const text = await file.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch (e) {
      throw new Error('Datei ist kein valides JSON');
    }
    if (!payload.sessions || !Array.isArray(payload.sessions)) {
      throw new Error('Datei enthält keine Sessions');
    }

    if (mode === 'replace') {
      await DB.clearAllSessions();
    }

    let imported = 0;
    const existing = mode === 'merge' ? new Set((await DB.getAllSessions()).map(s => s.id)) : new Set();

    for (const s of payload.sessions) {
      if (existing.has(s.id)) continue;
      try {
        await DB.addSession(s);
        imported++;
      } catch (e) {
        // skip duplicates etc.
      }
    }
    return imported;
  }
};
