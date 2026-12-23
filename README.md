# Cricket

Kuruvinatham Kuruvi Boys Cricket Tournament Registration Web App (Tamil, mobile-first, Google Sheets backend).

## Features

- Mobile-first Tamil tournament home page with quick 3-field team registration
- Auto-filled single-page A4 printable registration form with 15 blank player rows (PDF download + print)
- Google Sheets backend via Google Apps Script (`google-apps-script/Code.gs`)
- Separate unlinked organizer dashboard for viewing, searching, calling, and managing registered teams
- Ready for deployment on both **Vercel** and **Render**

## Google Sheets Setup

1. Create a new Google Sheet.
2. Go to **Extensions -> Apps Script**, replace `Code.gs` with `google-apps-script/Code.gs`, and save.
3. Click **Deploy -> New deployment -> Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone
4. Copy the Web App URL (ending in `/exec`).
5. Optional: Add `API_SECRET` under **Project Settings -> Script Properties** and match it in `GOOGLE_SHEET_SECRET`.

## Local Development

```bash
npm install
cp .env.example .env
# Set GOOGLE_SHEET_WEBAPP_URL in .env
npm start
```

## Deploy to Vercel

1. Import this GitHub repository in Vercel.
2. Add environment variable `GOOGLE_SHEET_WEBAPP_URL` (and optional `GOOGLE_SHEET_SECRET`).
3. Deploy (uses `vercel.json`).

## Deploy to Render

1. Create a new **Blueprint** or **Web Service** in Render connected to this GitHub repository.
2. Set environment variable `GOOGLE_SHEET_WEBAPP_URL` (and optional `GOOGLE_SHEET_SECRET`).
3. Deploy (uses `render.yaml` / `npm start`).
