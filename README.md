# Elevate

Elevate is a student placement portal. Students can build a résumé from their profile, showcase projects and certificates, read interview experiences, and download placement preparation material.

For a file-by-file guide, feature diagrams, and line-by-line examples, read [the code walkthrough](explain.md).

## Run locally

Use Node.js 22.12 or newer. To save student accounts, uploads, and personal settings, start MongoDB locally or set `MONGODB_URI` to your database connection string. The demo workspace also runs without MongoDB.

```sh
npm ci
npm start
```

Open the [local portal](http://localhost:3000). Choose **Explore Demo Profile** to try the dashboard as a guest, or **Sign In** to use an account. The seeded local demo login is `aarav@elevate.edu` with password `password123`.

### Configuration

The default setup needs no environment file. To override a setting, copy [.env.example](.env.example) to `.env` in the project root and restart the server.

| Variable | Default and purpose |
| --- | --- |
| `PORT` | Express listens on `3000`. |
| `MONGODB_URI` | Defaults to `mongodb://127.0.0.1:27017/elevate`. |
| `JWT_SECRET` | Signs login tokens. Set a stable random secret in production. Local development can use a generated `.elevate-session-key` file. |
| `GEMINI_API_KEY` | Enables Gemini résumé analysis and text-only placement suggestions. If unset, signed-in students with a previously saved key can still use it. |

## Deploying Elevate

Express serves the built React dashboard, the landing page, and the API. One Node web service and one MongoDB database are enough.

1. Create a MongoDB Atlas database and an application user with read/write access to the Elevate database. Copy its driver connection string and include the database name, for example `/elevate`. [Atlas connection guide](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/)
2. Push the project to your own Git repository. Keep `.env` and `.elevate-session-key` private. In Render, create a **Web Service** from the repository root. Use Node 24.x, build with `npm ci --include=dev && npm run build`, start with `node server.js`, and set the health check path to `/api/health`. [Render Express guide](https://render.com/docs/deploy-node-express-app)
3. Set `NODE_ENV=production`, `MONGODB_URI`, and `JWT_SECRET` in the service environment. Generate the signing secret once with a password manager and keep it across redeploys. Add `GEMINI_API_KEY` there if you want the AI features. In Atlas Network Access, allow the ranges listed under **Connect → Outbound** for this service. [Render environment variables](https://render.com/docs/configure-environment-variables) · [Outbound IP ranges](https://render.com/docs/outbound-ip-addresses)
4. After deployment, sign up with a test account, upload a résumé, sign out and back in, download it, and open a study PDF. Production requires a reachable database and skips the local demo login. Accounts, uploaded résumés, and study PDFs persist in Atlas.

For a class demo, Render’s free service sleeps after 15 minutes without inbound traffic. A study refresh that becomes due while it sleeps can run when the service wakes. An always-on instance can run those checks throughout the day. [Render free service limits](https://render.com/docs/free)

## How the dashboard uses data

| Feature | Behavior |
| --- | --- |
| Profile and portfolio | The profile holds academic details, skills, projects, and certificates. Project cards show the title, status, and technologies. Hover over a card or activate **Project details** to see its points. |
| Résumé uploads | A signed-in upload saves a version and makes it active. Text-based PDFs and TXT files support extraction. DOC and DOCX files support storage and download. The upload limit is 10 MiB. |
| Résumé builder | Select saved projects and certificates, edit the draft, then download a PDF. Phones have a collapsible live preview pinned above the form. Larger screens show the preview beside the editor. |
| Interview Hub | The server fetches candidate write-ups from GeeksforGeeks on request and caches them in memory for 15 minutes. After a failed refresh it keeps the last successful list and can retry on a request after one minute. Cards link to the article and a related YouTube search. |
| Study library | While the server runs, it checks Jeff Erickson’s *Algorithms* collection when due, saves new or changed chapter PDFs, and retries a failed refresh after 15 minutes. A successful check schedules the next one in 24 hours. Chapters use MongoDB when connected at startup, or `.study-library/` for the local demo. |
| Placement drives | Students can search employer postings and Gemini suggestions by company or role. The server shares one daily search across visitors. See [how placement suggestions work](#how-placement-suggestions-work). |

Project descriptions come from the uploaded résumé. The parser joins bullets split across lines and keeps their wording. Gemini can help identify headings, skills, and credentials. Matching project titles merge across uploads and re-analysis. Older accounts can recover original points from saved résumé text or file bytes on sign-in or profile refresh.

The parser reads the résumé’s skills section, project technologies and certification entries directly, including when Gemini returns partial results or reaches its quota. For an existing upload, choose **Re-analyze resume** in **Resume & Certificates** to import missing entries.

The interview and study collections link back to their publishers. [GeeksforGeeks interview archive](https://www.geeksforgeeks.org/category/experiences/interview-experiences/) · [Algorithms chapters and permissions](https://jeffe.cs.illinois.edu/teaching/algorithms/)

## How placement suggestions work

The first dashboard visit after 24 hours checks ten employer boards on Greenhouse and Lever. The server looks for India-based technical roles with early-career titles and checks descriptions for graduation-year and experience restrictions. Each employer card links to that posting. Some employers publish no batch requirement, so students should read the qualifications before applying.

The dashboard shows up to ten results. Seven employer matches are enough to skip Gemini for that visit. Below seven, the route can fill spare places with separately labeled Gemini suggestions using the existing daily search budget. A suggestion may link to a general careers page. During loading or when neither source supplies results, the browser can still show unexpired suggestions from the December 2026 demo.

- A job with a published cutoff stays eligible through that cutoff. Date-only deadlines use the end of the day in India. A successful board check removes a withdrawn posting even if its original deadline is later.
- An undated posting displays **Not Disclosed** and needs another successful check after 24 hours. A failed check can keep a previously saved dated job through its deadline.
- MongoDB stores the employer and Gemini checks separately across deployments. Local development without MongoDB uses ignored files beside the server. The Network panel response for `/api/drives/live` shows which source supplied the results.

## Where to make changes

Express serves the HTML shell, static files, JSON API, and built React dashboard from one port. React Router handles dashboard navigation. The browser scripts still manage sign-in, uploads, and the portfolio forms.

| Area | Start here |
| --- | --- |
| Startup and routes | [server.js](server.js) connects storage and starts the library refresh. [server/app.js](server/app.js) builds the Express app and mounts [API routes](server/routes/). |
| Page layout and browser interactions | [client/index.html](client/index.html), [portal styles](client/css/styles.css), [dashboard interactions](client/js/app.js), and [browser authentication](client/js/auth.js). |
| React dashboard | [client/dashboard/main.jsx](client/dashboard/main.jsx) defines routes. The résumé builder, interview feed, study library, and PDF export live in [client/dashboard/](client/dashboard/). |
| Résumé import and project matching | [resume-parser.js](server/resume-parser.js) extracts text and metadata. [project-points.js](server/project-points.js) reads the original points. The browser and server share [project matching](client/js/projects.js). |
| Stored files and account data | [server/models/](server/models/) defines students and résumés. [server/storage/](server/storage/) contains saved résumé lookup, recovery of older project points, and the MongoDB and disk stores for study PDFs. |
| External feeds | [interview-feed.js](server/interview-feed.js) reads the interview archive. [study-library.js](server/study-library.js) discovers chapters, schedules refreshes, and serves PDFs. |

## Development

| Command | What it does |
| --- | --- |
| `npm start` | Build the dashboard into `dist/` and start Express. |
| `npm run dev` | Build once and restart Node when its server modules change. |
| `npm run build` | Rebuild the React dashboard after editing `client/dashboard/`. Express serves changes to `client/index.html`, `client/js/`, and `client/css/` directly on reload. |
| `npm test` | Run the Node test suite for the API, authentication, résumé parsing, project matching, and feed refresh behavior. |
| `npm run check` | Check JavaScript syntax and run the Vite production build. |

## API reference

All paths below start with `/api`. Send `Authorization: Bearer <token>` for account operations. Send résumé uploads as multipart form data using the field `resume`.

| Purpose | Method and path |
| --- | --- |
| Service readiness | `GET /health` |
| Account and profile | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PUT /auth/profile` |
| Add portfolio entries | `POST /auth/profile/projects`, `POST /auth/profile/certificates` |
| Recruiter or admin directory | `GET /users` |
| Parse or upload a résumé | `POST /resume/parse` returns extracted data for guests and saves a version for signed-in students. |
| Re-analyze or download a saved résumé | `POST /resume/reparse`, `GET /resume/download`. Both use the owner’s active résumé by default. |
| Interview articles | `GET /interviews` |
| Study chapters | `GET /study-library`, `GET /study-library/:id/pdf`. Append `?download=1` to download the PDF. |
| Drive suggestions | `GET /drives/live` |
