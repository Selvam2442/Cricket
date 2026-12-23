# Cricket

Kuruvinatham Kuruvi Boys Cricket Tournament Registration Web App (Tamil, mobile-first, hosted on **Vercel** with **Google Sheets** backend).

## Live Deployment (Vercel)

- Public Registration Site: https://kvm2027.vercel.app
- Auto-pushes to `main` deploy automatically on Vercel.

## Features

- Mobile-first Tamil tournament home page with quick 3-field team registration
- Auto-filled single-page A4 printable registration form with 15 blank player rows (PDF download + print)
- Google Sheets backend via Google Apps Script (`google-apps-script/Code.gs`)
- Separate unlinked organizer dashboard for viewing, searching, calling, and managing registered teams
- Deployed on **Vercel** with fast global CDN delivery

## Google Sheets Setup

1. Create a new Google Sheet.
2. Go to **Extensions -> Apps Script**, replace `Code.gs` with `google-apps-script/Code.gs`, and save.
3. Click **Deploy -> New deployment -> Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone
4. Copy the Web App URL (ending in `/exec`).
5. Add it as `GOOGLE_SHEET_WEBAPP_URL` in Vercel **Settings -> Environment Variables** (and optional `GOOGLE_SHEET_SECRET`).

## Local Development

```bash
npm install
cp .env.example .env
# Set GOOGLE_SHEET_WEBAPP_URL in .env
npm start
```
