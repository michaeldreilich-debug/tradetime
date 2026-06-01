# TradeTime

Trading-Lernzeit-Tracker als PWA fürs iPhone.

## Features (V1)

- Timer mit Start / Pause / Stop — übersteht App-Schließen und Bildschirm-Sperre
- Manueller Modus zum Nachtragen von Zeiten
- 6 Kategorien (Video, BIAS, Research, Live, Journal, Sonstiges)
- Notizen pro Session
- Wochen-Statistik (Stunden + Sessions)
- Verlauf mit Tag-Gruppierung
- Sessions bearbeiten oder löschen
- Backup-Export / Import als JSON
- Offline-fähig (Service Worker)
- iOS Home-Screen Installation (PWA, Fullscreen)

## Lokal testen

```bash
cd "Timer App"
python3 -m http.server 8080
```

Dann im Browser öffnen: `http://localhost:8080`

Für iPhone-Test über LAN:
```bash
ipconfig getifaddr en0   # Mac-IP herausfinden
```
Auf dem iPhone Safari öffnen: `http://192.168.x.x:8080`

## GitHub Pages Deployment

### 1. Repo lokal initialisieren

```bash
cd "Timer App"
git init
git add .
git commit -m "Initial TradeTime PWA"
```

### 2. Repo auf GitHub.com anlegen

- Gehe auf https://github.com/new
- Repository-Name: `tradetime`
- **Public** (Pages braucht public bei Free-Account)
- KEIN README / .gitignore / License — die existieren schon lokal
- "Create repository"

### 3. Lokal verknüpfen und pushen

```bash
git branch -M main
git remote add origin https://github.com/DEIN-USERNAME/tradetime.git
git push -u origin main
```

### 4. GitHub Pages aktivieren

- Im Repo → Settings → Pages
- Source: **Deploy from a branch**
- Branch: `main` / Ordner: `/ (root)`
- Save

Nach 1-2 Minuten ist die App live unter:
```
https://DEIN-USERNAME.github.io/tradetime
```

### 5. Auf iPhone installieren

1. Im **Safari** (nicht Chrome!) die URL öffnen
2. Teilen-Button (Quadrat mit Pfeil nach oben)
3. "Zum Home-Bildschirm" → "Hinzufügen"
4. App-Icon erscheint auf dem Home-Screen
5. Tippen → öffnet im Vollbild wie eine native App

## Updates pushen

Wenn du den Code änderst:
```bash
git add .
git commit -m "Update"
git push
```

Beim nächsten App-Öffnen lädt iOS die neue Version automatisch (Service Worker macht das im Hintergrund).

## Datenstruktur

Alle Sessions liegen lokal in IndexedDB auf dem iPhone. Sie werden **nicht** an GitHub oder irgendeinen Server geschickt. Backup → Settings → "Backup exportieren" lädt eine JSON-Datei, die du z.B. in iCloud Drive ablegen kannst.

## Tech-Stack

- Vanilla HTML / CSS / JavaScript (kein Build-Tool)
- IndexedDB für Persistenz
- Service Worker für Offline-Cache
- Web App Manifest für Home-Screen-Installation
