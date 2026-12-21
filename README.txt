MY LIFE DESIGN — FOUNDATION V2

Package contents:
- index.html
- manifest.webmanifest
- sw.js
- icon-192.png
- icon-512.png

Important:
This is the Phase 1 FOUNDATION build, not the completed application.
It preserves the existing localStorage key `my-life-design-v1` and migrates
schema version 1 to version 2 without intentionally replacing unreadable data.

Included:
- Existing editorial visual direction
- Responsive mobile-first navigation
- Foundation data model
- Safe load checks and verified localStorage saves
- IndexedDB media store foundation
- JSON backup including media
- Validated restore with pre-restore backup
- Journal create / list / edit / move-to-trash
- Basic global search foundation
- PWA manifest and versioned service worker

Before replacing files:
1. Download the current live app files as a separate backup.
2. Keep a copy of the current `index.html`, `manifest.webmanifest`, and `sw.js`.
3. Upload all five files in this package to the repository root.
4. Wait for GitHub Pages deployment.
5. Open the app and verify HOME, JOURNAL save/edit/reload, and backup export.
6. Do not clear browser/site data during testing.

This build does not yet implement all GOALS, ACTION, PHILOSOPHY, COLLECTION,
REWARDS, notification, trash-management, or calendar details. Those are
subsequent development phases.

Storage caution:
Browser storage can still be cleared by the user, browser settings, or device
failure. Export backups regularly.
