# Gym-Notes

A **Local-first Progressive Web App (PWA)** designed as a fast, dark-mode gym companion (inspired by Alpha Progression) focused on **Next Workout Notes**, **weekly working-weight & e1RM progression**, and **body measurement tracking**.

Hosted privately on `flex5` behind **Tailscale Serve** (`HTTPS`), with full **Workbox Service Worker** offline caching so it opens and works 100% offline in the gym without VPN or network access.

---

## Highlights

- **Next Workout Notes (Two-Level System)**:
  - **Day Note** pinned at the top of each training day with 1-tap editing.
  - **Next Workout Note** highlighted directly under each exercise (archived into the workout log when saving and updated for next week).
  - **Technique & Joint Cues** — collapsible persistent reminders per exercise (grip, scapular plane, knee/wrist/lower-back cues).
- **Fast Weekly Logging (Post-Workout)**:
  - One compact entry per exercise: working weight (`standard kg`, `+added kg`, or `resistance band` label), flexible reps input (`9, 9, 8` or `3×10`), overall **RIR (0–5)**, live **e1RM (Epley, classic or RIR-adjusted)**, and previous workout reference.
  - Session-level **Deload** flag and **Joint / Feel** note.
- **Progression & Body Measurements**:
  - Exercise charts tracking working weight and e1RM with an inline-editable dashed **Goal Line**.
  - Tracker for 5 body metrics (**Weight, Waist, Chest, Biceps, Thigh**) with deltas, weekly weight pace (`kg/week`), and trend charts (including Weight vs. Waist overlay).
- **Program Editor & Archive**:
  - Full UI CRUD for training days and exercises (add, edit, reorder, delete, configure load type & goal weight).
  - Workout archive with 1-tap **AI Coach Markdown Report** copy.
- **Offline-First & Private**:
  - 100% local storage in **IndexedDB (Dexie.js)** with strict **Zod**-validated JSON backup export/import.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | React 19 + TypeScript + Vite 6 |
| **Styling** | Tailwind CSS v4 (dark graphite UI, `tabular-nums`) |
| **Local Storage** | IndexedDB via `dexie` + `dexie-react-hooks` |
| **Validation & Tests** | `zod`, `vitest` |
| **Charts & Icons** | `recharts`, `lucide-react` |
| **PWA / Offline** | `vite-plugin-pwa` (Workbox service worker) |
| **Container** | Multi-stage Docker (`node:22.14.0-alpine3.21` → `nginxinc/nginx-unprivileged:1.27.4-alpine3.21`, non-root `USER 101`, `read_only: true`) |

---

## Deployment on `flex5`

```bash
docker compose up -d --build
tailscale serve --bg --https=11443 http://127.0.0.1:11080
```

## Verification

```bash
npm run typecheck
npm test
npm run build
```
