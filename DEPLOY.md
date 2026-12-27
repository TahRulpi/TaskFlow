# Deploying TaskFlow (free)

TaskFlow runs on free tiers:

| Part | Host | Free tier notes |
|---|---|---|
| Database | **Neon** (PostgreSQL) | Free forever, 0.5 GB |
| API + analytics | **Render** web services | Sleep after 15 min idle; the first visit after that takes about a minute |
| Website | **Render** static site | Always on |

Everything Render needs is in [`render.yaml`](render.yaml), so most of this is clicking.

## 1. Put the code on GitHub
Create an empty repository on github.com (no README or .gitignore), then from the project folder:

```bash
git remote add origin https://github.com/<your-username>/taskflow.git
git push -u origin main
```

## 2. Create the database (Neon)
1. Sign up at https://neon.tech and create a project (region: **Singapore**, closest to Dhaka).
2. On the project dashboard, click **Connect** and copy the connection string. It looks like
   `postgresql://user:password@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
3. Keep it private: it contains the database password.

The tables are created automatically the first time the API starts.

## 3. Deploy on Render
1. Sign up at https://render.com with your GitHub account.
2. **New → Blueprint**, then pick your `taskflow` repository.
3. Render reads `render.yaml` and shows 3 services. When it asks for **DATABASE_URL**, paste the Neon connection string.
4. Click **Apply**. The first build takes about 5 minutes.

Render generates `JWT_SECRET` itself, and connects the services to each other (API ↔ analytics ↔ website).

## 4. Open it
Your site is at `https://taskflow-web.onrender.com` (Render shows the exact address on the **taskflow-web** service).

If a name was already taken, Render adds a suffix. Everything still connects, because the services find each other by name.

## Updating
Every `git push` to `main` redeploys automatically.

## Troubleshooting
| What you see | Why | Fix |
|---|---|---|
| "Can't reach the TaskFlow API" on the first visit | The API was asleep | Wait a minute and try again |
| "Stats are offline" | The analytics service is still waking up | Refresh after a few seconds |
| API logs show `ECONNREFUSED` or SSL errors | Wrong DATABASE_URL | Re-copy it from Neon, including `?sslmode=require` |
