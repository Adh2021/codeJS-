# PocketJS Offline IDE

PocketJS is a lightweight offline PWA for writing and running HTML, CSS, and JavaScript on iPhone or iPad.

## Features

- Three built-in files: index.html, style.css, and script.js
- JavaScript autocomplete for keywords, browser globals, common members, variables, functions, snippets, and simple object properties
- Live preview
- Captured console output and runtime errors
- Automatic indentation, bracket pairing, line numbers, undo, and redo
- Local project saving
- Import and export using `.pocketjs.json` files
- Adjustable font size and word wrapping
- Service worker for offline use

## Run it

A service worker will not work when opening `index.html` directly from the Files app. The folder must be served once over HTTP or HTTPS.

### Easiest local test on a computer or local shell

From this folder:

```bash
python3 -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

### Install on iPhone or iPad

1. Host this folder on any HTTPS static host, or serve it from a device on your local network.
2. Open the site in Safari.
3. Tap Share.
4. Tap Add to Home Screen.
5. Launch PocketJS once while online.
6. It will continue working offline afterward.

## Important iOS limitation

iOS does not allow a downloaded ZIP or loose local HTML file to install itself as a PWA. Safari requires the app to be served over HTTP/HTTPS before Add to Home Screen and service-worker offline caching can work.

## Files

- `index.html` — app interface
- `style.css` — app styling
- `app.js` — editor, autocomplete, projects, preview, console
- `manifest.json` — PWA metadata
- `service-worker.js` — offline cache
- `icon-192.png` and `icon-512.png` — app icons stored in the project root
