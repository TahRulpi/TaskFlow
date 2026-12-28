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

## 5. Optional: turn on the Claude Quest Helper
The Quest Helper works without this, using its built-in planner. To have Claude plan quests instead:

1. Create an API key at [platform.claude.com](https://platform.claude.com) (a Console account, separate from claude.ai). API calls are billed to that account.
2. In Render, open **taskflow-api** → **Environment** → **Add Environment Variable**: key `ANTHROPIC_API_KEY`, value your key. Save and redeploy.
3. Optionally set `AI_MODEL` to choose the model (default `claude-opus-5-6`).

The key stays on the server. The API logs `AI Quest Helper: on (...)` at startup when it's set.

## Updating
Every `git push` to `main` redeploys automatically.

## Troubleshooting
| What you see | Why | Fix |
|---|---|---|
| "Can't reach the TaskFlow API" on the first visit | The API was asleep | Wait a minute and try again |
| "Stats are offline" | The analytics service is still waking up | Refresh after a few seconds |
| API logs show `ECONNREFUSED` or SSL errors | Wrong or missing DATABASE_URL | Re-copy it from Neon, including `?sslmode=require` |
| "Failed to fetch" on login | The site is calling the wrong API address | Check the API log line `Allowed browser origins:`; it must list your site's `https://...onrender.com` address |
| Quest Helper says "built-in planner" | No `ANTHROPIC_API_KEY` on taskflow-api | See step 5 |
