# Elevate, explained

If you open just two files first, open [server.js](server.js) and [client/dashboard/InterviewFeed.jsx](client/dashboard/InterviewFeed.jsx). The first starts the application. The second is a small example of a complete screen: it fetches articles, remembers what you type, filters the titles, and displays cards.

## Reading guide

- [File guide](#file-guide) — what each file owns and where its output goes.
- [Startup and navigation](#startup-and-navigation) — how an address becomes a page.
- [Accounts and sessions](#accounts-and-sessions) — how a student signs in and stays signed in.
- [Uploading a résumé](#uploading-a-résumé) and [Reading original project points](#reading-original-project-points) — follow a PDF from the file picker to a project card.
- [Portfolio forms](#portfolio-forms) and [Building and downloading a résumé](#building-and-downloading-a-résumé) — the difference between a saved profile and an editable draft.
- [Interview articles](#interview-articles), [Study PDFs](#study-pdfs), and [Placement drives](#placement-drives) — where each list comes from and when it changes.
- [Reading JavaScript line by line](#reading-javascript-line-by-line) — real statements explained in execution order.

The diagrams use Mermaid. GitHub renders them in the Markdown preview. Every diagram also has a written walkthrough. Source links include line numbers from this revision.

## File guide

### Starting, building, and checking the app

| File | What it does and where its work goes |
| --- | --- |
| [README.md](README.md) | The operating guide. Use it for installation, environment variables, npm commands, and the HTTP route list. |
| [package.json](package.json) | Declares packages and npm scripts. Running `npm start` first runs `prestart` to build the React dashboard, then starts `server.js`. |
| [package-lock.json](package-lock.json) | Records the resolved dependency tree. `npm ci` uses it so two installations use the same package versions. |
| [.env.example](.env.example) | Lists settings you can copy to a local `.env`. The server reads them through `server/config.js`. |
| [.gitignore](.gitignore) | Tells Git which local files to leave out, including dependencies, the build, downloaded files, and private configuration. |
| [vite.config.mjs](vite.config.mjs) | Tells Vite to start at the dashboard’s React entry and write browser-ready JavaScript, CSS, and other assets into `dist/`. |
| [server.js](server.js) | Connects to MongoDB, chooses storage for study PDFs, starts Express, and schedules library refreshes. Tests can import the app without starting those jobs. |
| [scripts/check.js](scripts/check.js) | Walks the project directories and runs Node’s syntax checker on JavaScript files. The npm check command follows it with a Vite build, which also checks that JSX can compile. |

### What runs in the browser

| File | What it does and where its work goes |
| --- | --- |
| [client/index.html](client/index.html) | Defines the landing page, profile panels, forms, dialogs, and places for React to render. Its script tags load the browser helpers and dashboard bundle. |
| [client/css/styles.css](client/css/styles.css) | Styles the page shell, navigation, profile, cards, forms, and smaller screens. For example, `.project-status-badge` keeps “Completed” on one line next to long titles. |
| [client/css/stroke-text.css](client/css/stroke-text.css) | Controls how the animated heading’s text and SVG layers sit together. Its matching browser code is `stroke-text.js`. |
| [client/css/logo.png](client/css/logo.png) | The brand image used by the page header and favicon. It has no executable code. |
| [client/js/data.js](client/js/data.js) | Provides sample students, projects, certificates, drives, and browser storage key names. The dashboard reads these when you explore the demo. |
| [client/js/utils.js](client/js/utils.js) | Small shared operations such as finding an element by ID, validating form fields, and escaping text before inserting it into HTML. |
| [client/js/auth.js](client/js/auth.js) | Collects login and signup input, calls the account API, stores the token and public profile, and updates the account menu. Tells the dashboard when the session changes. |
| [client/js/app.js](client/js/app.js) | Connects the HTML controls to their actions. It renders the portfolio, handles résumé upload and download, saves certificates, and requests drive suggestions. |
| [client/js/projects.js](client/js/projects.js) | Shared by browser and server. Builds a comparison key from each title and combines duplicate entries’ points, descriptions, and technologies into one project. |
| [client/js/stroke-text.js](client/js/stroke-text.js) | Reads the heading’s animation settings, builds SVG letters, measures them, and uses GSAP to animate the strokes and fill. |
| [client/dashboard/main.jsx](client/dashboard/main.jsx) | Connects URLs to React components. It manages sidebar navigation, scroll position, the current profile, and the builder draft shared with the active page. |
| [client/dashboard/ResumeBuilder.jsx](client/dashboard/ResumeBuilder.jsx) | Converts a profile into editable form values, lets the student include or omit entries, and uses the selected content for both preview and export. |
| [client/dashboard/downloadResume.js](client/dashboard/downloadResume.js) | Turns the builder’s selected content into a pdfmake document with fonts, section rules, and page breaks. Returns a PDF download to the browser. |
| [client/dashboard/InterviewFeed.jsx](client/dashboard/InterviewFeed.jsx) | Requests interview articles, filters titles by the search text, and renders article and YouTube search links. |
| [client/dashboard/StudyLibrary.jsx](client/dashboard/StudyLibrary.jsx) | Filters chapter titles, looks up the chapter selected in the URL, and opens its saved PDF in a preview or download. |
| [client/dashboard/ResourceCard.jsx](client/dashboard/ResourceCard.jsx) | Both feeds pass their search results to this grid. Phones show four cards per page. On larger screens the first three cards appear with a control to expand the list. |
| [client/dashboard/useDashboardFeed.js](client/dashboard/useDashboardFeed.js) | A React hook shared by both feeds. Fetches JSON, stores data or an error, schedules the next request, and cancels work when the component leaves the page. |
| [client/dashboard/workspace.css](client/dashboard/workspace.css) | Styles the React screens, including resource grids, the PDF reader, and the builder’s editor and preview. Its media queries adapt the layout to screen width. |

### What runs on the server

| File | What it does and where its work goes |
| --- | --- |
| [server/app.js](server/app.js) | Builds the Express app, serves public assets, mounts feature routes under `/api`, and turns uncaught request errors into HTTP responses. |
| [server/config.js](server/config.js) | Reads environment settings, resolves the database address, and supplies a stable signing secret. A local install can generate its key once and reuse it after a restart. |
| [server/db.js](server/db.js) | Opens or closes the Mongoose connection, reports whether it is connected, and creates the demo student locally if needed. |
| [server/middleware/auth.js](server/middleware/auth.js) | Signs and verifies session tokens. Protected routes receive the verified identity in `req.user`. Role checks also guard the staff directory. |
| [server/routes/accounts.js](server/routes/accounts.js) | Receives registration, login, profile edits, and portfolio additions. It validates input and uses the User model to read or save it. |
| [server/routes/resumes.js](server/routes/resumes.js) | Handles upload, re-analysis, and download. It coordinates parsing and storage, selects the owner’s file, and sends back extracted data or the original file. |
| [server/routes/drives.js](server/routes/drives.js) | Requests drive suggestions from Gemini, checks the returned list, and supplies labeled samples when it cannot use a provider response. |
| [server/gemini.js](server/gemini.js) | Reads the server key, sends a prompt to Gemini, and reads its JSON reply. |
| [server/resume-parser.js](server/resume-parser.js) | Reads PDF or TXT bytes, obtains optional metadata from Gemini, extracts skills and certificates, calls the project parser, and prepares a résumé record and a profile reference. |
| [server/project-points.js](server/project-points.js) | Scans the original lines, identifies project headings and metadata, and joins wrapped lines into the correct bullet. Returns projects to the parser or to older-profile recovery. |
| [server/storage/resumes.js](server/storage/resumes.js) | Finds a named or active file belonging to a student. It can recover missing original points from the saved text or original bytes of older uploads. |
| [server/models/User.js](server/models/User.js) | Defines the student record, embedded projects and certificates, and résumé references. It also hashes passwords, merges projects safely, and prepares public profile data. |
| [server/models/Resume.js](server/models/Resume.js) | Defines one stored upload, including the owner, filename, original bytes, extracted text, and parsed fields. This is where a downloadable original lives. |
| [server/models/index.js](server/models/index.js) | Exports `User` and `Resume` together so a route can import both from one place. |
| [server/interview-feed.js](server/interview-feed.js) | Reads the GeeksforGeeks archive, extracts article links and dates, and keeps a recent successful list in memory for the interview endpoint. |
| [server/study-library.js](server/study-library.js) | Finds chapter links, checks for updated PDFs, schedules refreshes, and serves the chapter list and PDF routes. Delegates persistence to the selected store. |
| [server/storage/study-library.js](server/storage/study-library.js) | Implements the same chapter operations for MongoDB and disk. The refresh code can list chapters, read bytes, save updates, and record its last successful check with either store. |
| [server/read-response.js](server/read-response.js) | Reads a remote response in chunks up to a byte limit. The interview feed and study library use it before parsing or saving downloaded content. |

### Where the checks live

| File | What it exercises |
| --- | --- |
| [tests/app.test.js](tests/app.test.js) | Browser helpers, HTML element IDs, model behavior, authentication, and HTTP responses from a local Express test server. |
| [tests/projects.test.js](tests/projects.test.js) | Merging repeated project titles, preserving details and links, and giving original points priority over an older summary. |
| [tests/resume-parser.test.js](tests/resume-parser.test.js) | Extracting supported text, handling provider errors, identifying sections, and keeping wrapped bullets under the right project. |
| [tests/interview-feed.test.js](tests/interview-feed.test.js) | Refreshing a fake archive, sharing concurrent requests, keeping cached results during an outage, and handling malformed entries. |
| [tests/study-library.test.js](tests/study-library.test.js) | Discovering and updating sample chapters in a temporary disk store, handling a failed download, and serving the saved PDF over HTTP. |

`node_modules/` holds installed libraries. `dist/` holds Vite output. `.study-library/` is runtime data for the disk-backed demo. For a lasting code change, edit the source file in the tables above and use the build command from the README.

## Startup and navigation

One Node process serves both the page and the API. The landing page starts as HTML. React takes over dashboard routing after its built script loads.

```mermaid
flowchart TD
  A["npm start"] --> B["Vite builds client/dashboard/main.jsx"]
  B --> C["server.js starts"]
  C --> D["server/db.js opens MongoDB"]
  C --> E["server/app.js serves the requested URL"]
  E --> F["client/index.html"]
  F --> G["client/js/app.js binds buttons and forms"]
  F --> H["dist/dashboard.js runs the React router"]
  G -->|"Explore Demo Profile"| H
  H --> I["main.jsx selects the dashboard section"]
```

| Step in the code | What happens here |
| --- | --- |
| [vite.config.mjs L8](vite.config.mjs#L8) | Vite follows imports starting at this file. JSX, dashboard CSS, and imported fonts become assets Express can serve. |
| [server.js L8](server.js#L8) | Wait for the connection attempt before choosing MongoDB or disk storage for study chapters. |
| [app.js L17](server/app.js#L17) | A direct visit to `/dashboard/resume` also receives the HTML shell. This lets a bookmark or browser refresh open the same React route. |
| [index.html L486](client/index.html#L486) | The classic browser scripts load in order. Shared data and helpers exist when the auth and dashboard scripts start. |
| [app.js L648](client/js/app.js#L648) | The demo button opens the dashboard. The main launch button checks whether a student is signed in. |
| [main.jsx L20](client/dashboard/main.jsx#L20) | The current URL controls whether the landing page or dashboard is visible. |
| [main.jsx L148](client/dashboard/main.jsx#L148) | The route table maps the résumé URL to the builder and library URLs to an optional document ID. |
| [main.jsx L140](client/dashboard/main.jsx#L140) | The desktop sidebar and mobile menu use the same section links. Choosing a link scrolls to its heading. Scrolling by hand updates the highlighted link. The résumé builder opens on its own page. |

## Accounts and sessions

Signing up creates the student record. Signing in checks the password and returns a token. The browser sends that token on later requests so the server can identify the student.

```mermaid
sequenceDiagram
  participant B as Browser / auth.js
  participant A as routes/accounts.js
  participant U as models/User.js
  participant M as middleware/auth.js
  B->>A: POST /api/auth/login with email and password
  A->>U: Find student and compare password
  U-->>A: Password matches
  A->>M: Sign session token
  A-->>B: Token and public student profile
  B->>M: GET /api/auth/me with token
  M->>A: Verified student identity
  A-->>B: Refreshed profile
```

| Step in the code | What happens here |
| --- | --- |
| [auth.js L400](client/js/auth.js#L400) | The form handler validates the fields and builds multipart form data. That format can carry a résumé as well as text. |
| [accounts.js L11](server/routes/accounts.js#L11) | The server validates the input again, checks for an existing email, and creates a student. An optional upload can initialize their portfolio. |
| [User.js L126](server/models/User.js#L126) | Before a changed password is saved, bcrypt creates the value that will be stored in MongoDB. |
| [accounts.js L98](server/routes/accounts.js#L98) | On login, compare the submitted password with the account’s stored hash. A failed comparison returns HTTP 401. |
| [User.js L149](server/models/User.js#L149) | Prepare the profile sent to the browser. Remove the password hash, Gemini key, and internal version number. |
| [auth.js L14](server/middleware/auth.js#L14) | Create a signed token containing the account identity and role with an expiry. |
| [auth.js L332](client/js/auth.js#L332) | Save the token and profile, refresh the menu, close the modal, and tell the rest of the page who signed in. Both signup and login use this function. |
| [auth.js L519](client/js/auth.js#L519) | Add the token to the request. If that same session receives a 401, clear it and prompt the student to sign in again. |
| [auth.js L47](server/middleware/auth.js#L47) | After verification, the next route can read the account ID from `req.user`. |
| [accounts.js L223](server/routes/accounts.js#L223) | The staff directory also checks the role before listing users. |
| [auth.js L499](client/js/auth.js#L499) | Logout clears this session’s browser data and resets the profile UI. Other open tabs also watch for token changes. |

## Uploading a résumé

Suppose a student selects `campus-cv.pdf`. Three different things come out of that upload: a downloadable original, a small version entry on the profile, and extracted portfolio data.

```mermaid
sequenceDiagram
  participant B as Browser / app.js
  participant R as routes/resumes.js
  participant P as resume-parser.js
  participant T as project-points.js
  participant DB as MongoDB
  B->>R: POST /api/resume/parse with a file
  R->>P: Read uploaded bytes
  P->>T: Find projects in extracted text
  T-->>P: Projects and their original points
  P-->>R: Parsed data, file record, profile reference
  R->>DB: Save file and merge signed-in profile
  DB-->>R: Updated profile
  R-->>B: JSON response
  B->>B: Update cached profile and redraw cards
```

| Step in the code | What happens here |
| --- | --- |
| [app.js L549](client/js/app.js#L549) | Use the field name `resume`. The server listens for that exact field when it reads multipart uploads. |
| [resumes.js L13](server/routes/resumes.js#L13) | Optional authentication supports two paths. A guest API call receives extracted data. A signed-in call can save the file under its owner. The dashboard’s version-upload button requires sign-in. |
| [resume-parser.js L11](server/resume-parser.js#L11) | Read a text-based PDF with pdf-parse or decode a text file as UTF-8. Word files can be stored and downloaded. Scanned image pages need a separate text recognition step. |
| [resume-parser.js L54](server/resume-parser.js#L54) | Pass the original text and any project hints to the local parser. The original lines supply the displayed bullets. |
| [resume-parser.js L89](server/resume-parser.js#L89) | Prepare a record containing the original file bytes, extracted text, and parsed fields. The smaller reference points to this record. |
| [resumes.js L21](server/routes/resumes.js#L21) | Write the original to MongoDB. The following profile update selects the active version and puts its reference first in résumé history. |
| [User.js L111](server/models/User.js#L111) | Merge projects against the current profile version. If another save wins the race, reread the profile and try again. |
| [app.js L438](client/js/app.js#L438) | Use the returned student profile to update the browser cache and the portfolio view. |
| [resumes.js L35](server/routes/resumes.js#L35) | Re-analysis reads an existing upload and updates extracted profile data. It can run without uploading another file. |
| [resumes.js L9](server/storage/resumes.js#L9) | Select an owned file by its requested name or the active reference. Older accounts can fall back to a saved filename or a current-version flag. |
| [resumes.js L57](server/routes/resumes.js#L57) | Downloading a saved version sends its original bytes with the appropriate filename. The résumé builder has a separate PDF download flow. |

## Reading original project points

Consider the following text extracted from a PDF. The first bullet spans two lines because of the page width.

```mermaid
flowchart LR
  A["Project title and technologies"] --> B["readProjectHeading"]
  C["Bullet plus wrapped line"] --> D["addProjectLine"]
  B --> E["Project with name, stack, status and points"]
  D --> E
  E --> F["projects.js merges matching titles"]
  F --> G["app.js renders one project card"]
```

| Step in the code | What happens here |
| --- | --- |
| [project-points.js L56](server/project-points.js#L56) | Read trimmed lines in order and remember the current project. A heading such as `EDUCATION` ends the project block. |
| [project-points.js L11](server/project-points.js#L11) | Read a title, inline technologies, and a printed status. It also handles a technology list wrapped onto the next line before a date. |
| [project-points.js L37](server/project-points.js#L37) | A bullet marker starts a point. A continuation adds its text to the last point. A labeled status or stack field updates the matching field of the project. |
| [projects.js L4](client/js/projects.js#L4) | Build a matching key from the title by normalizing case, whitespace, and dash variants. The display title keeps its original spelling. |
| [projects.js L22](client/js/projects.js#L22) | Keep distinct original points and use them for the description. A legacy entry can still display its saved description. |
| [resumes.js L30](server/storage/resumes.js#L30) | On sign-in or profile refresh, check older uploads for missing points. The version check protects an update made concurrently by another request. |
| [app.js L373](client/js/app.js#L373) | Use a list for original points and a paragraph for an older or manually entered description. The details element opens on hover or tap. |

```text
PROJECTS
Campus Map (Active) | React, SQLite | 2026
• Mapped 16 rooms across
two campus buildings.
```

This yields one **Campus Map** card, status **Active**, two technologies, and one point: “Mapped 16 rooms across two campus buildings.”

## Portfolio forms

Projects and certificates can come from a résumé or from a form. The form follows a different path depending on who is using it.

```mermaid
flowchart TD
  A["app.js reads Add Project or Add Certification"] --> B{"Signed in?"}
  B -->|"Yes"| C["auth.js sends profile request"]
  C --> D["routes/accounts.js validates input"]
  D --> E["User model updates MongoDB"]
  E --> F["auth.js caches returned profile"]
  B -->|"Demo"| G["app.js updates this visit's data"]
  F --> H["app.js redraws the list"]
  G --> H
  F --> I["main.jsx refreshes the React profile"]
```

| Step in the code | What happens here |
| --- | --- |
| [app.js L468](client/js/app.js#L468) | Read the form name, description, comma-separated technologies, and status. Disable the controls while saving. |
| [auth.js L699](client/js/auth.js#L699) | Send the project to the account API through the shared profile-save function. Certificates have their own endpoint. |
| [accounts.js L187](server/routes/accounts.js#L187) | Validate the name, technologies, and status before merging the entry into the signed-in profile. |
| [accounts.js L204](server/routes/accounts.js#L204) | Prepend a new certificate only when the matching entry is absent. Concurrent submissions can reuse the saved result. |
| [app.js L511](client/js/app.js#L511) | In the guest path, update the in-memory project list for this visit. |
| [auth.js L666](client/js/auth.js#L666) | Accept a response for the current account, save its public data locally, and notify React with the profile event. |
| [app.js L286](client/js/app.js#L286) | Show the first résumé or certificate and put remaining rows in an expandable list. Project cards use their own native details control. |
| [accounts.js L157](server/routes/accounts.js#L157) | The profile update API also accepts academic details and replacement lists. It validates the record before returning it. |

## Building and downloading a résumé

The builder starts with an editable copy of the profile. Both the preview and the exported PDF read the same selected content.

```mermaid
flowchart LR
  A["main.jsx supplies profile and draft"] --> B["createResumeDraft"]
  B --> C["Student edits fields or selects entries"]
  C --> D["saveDraft updates React state"]
  D --> E["buildResumeContent"]
  E --> F["ResumePreview"]
  E --> G["downloadResume.js"]
  G --> H["PDF downloaded in browser"]
```

| Step in the code | What happens here |
| --- | --- |
| [main.jsx L143](client/dashboard/main.jsx#L143) | Provide the child route with the current profile, the draft for this owner, and the function to save edits during this visit. |
| [ResumeBuilder.jsx L47](client/dashboard/ResumeBuilder.jsx#L47) | Copy the student’s name, education, skills, projects, and certificates into fields the form can edit. Guests begin with demo data. |
| [ResumeBuilder.jsx L31](client/dashboard/ResumeBuilder.jsx#L31) | Group skills under an explicit category when supplied. Otherwise use the category patterns and put unmatched skills in Other Skills. |
| [ResumeBuilder.jsx L66](client/dashboard/ResumeBuilder.jsx#L66) | Each saved row has an ID. A checkbox changes whether to include that entry. The student can also type a new row. |
| [ResumeBuilder.jsx L168](client/dashboard/ResumeBuilder.jsx#L168) | Make an updated draft with the edited field. React renders the new result immediately. |
| [ResumeBuilder.jsx L98](client/dashboard/ResumeBuilder.jsx#L98) | Discard omitted or empty entries, format education, and produce one set of values for the preview and PDF. |
| [ResumeBuilder.jsx L107](client/dashboard/ResumeBuilder.jsx#L107) | Render the same résumé content beside the desktop form or in the collapsible phone preview. |
| [ResumeBuilder.jsx L160](client/dashboard/ResumeBuilder.jsx#L160) | Load the PDF exporter when the student chooses Download PDF. |
| [downloadResume.js L14](client/dashboard/downloadResume.js#L14) | Add the section heading, its bottom border, and the section rows. Empty sections produce no heading. |
| [downloadResume.js L46](client/dashboard/downloadResume.js#L46) | Create an A4 document locally and download it using the student’s name in the filename. |

## Interview articles

Typing “engineer” filters the articles already loaded in the browser. Refreshing the articles themselves involves a separate request.

```mermaid
flowchart LR
  A["InterviewFeed.jsx"] --> B["useDashboardFeed.js"]
  B --> C["GET /api/interviews"]
  C --> D["interview-feed.js"]
  D -->|"When due"| E["GeeksforGeeks archive"]
  E --> D
  D -->|"Cached list and dates"| A
  A --> F["Filter titles and render ResourceGrid"]
```

| Step in the code | What happens here |
| --- | --- |
| [InterviewFeed.jsx L8](client/dashboard/InterviewFeed.jsx#L8) | Ask the shared hook for the server’s latest available list. |
| [useDashboardFeed.js L14](client/dashboard/useDashboardFeed.js#L14) | The hook fetches JSON on mount, schedules another request, and aborts when the page leaves. Normally it polls about once a minute. |
| [app.js L26](server/app.js#L26) | Call the cached feed. Return HTTP 503 when there has been no successful fetch yet. |
| [interview-feed.js L8](server/interview-feed.js#L8) | Read the archive data embedded in the HTML, accept interview article URLs, and collect a distinct entry per link with its date when valid. |
| [interview-feed.js L50](server/interview-feed.js#L50) | Once the 15-minute cache expires, share one refresh among arriving requests. On failure the server keeps its last good result and permits another attempt after one minute. |
| [InterviewFeed.jsx L11](client/dashboard/InterviewFeed.jsx#L11) | Compare the lowercased title with the search term. Each matching card links to the article and to a YouTube search based on its title. |
| [ResourceCard.jsx](client/dashboard/ResourceCard.jsx) | Each phone grid tracks its own page. Changing the search starts it on page one. On larger screens the arrow previews or expands the matching cards. |

## Study PDFs

The server collects PDFs in the background. The library screen searches saved chapter metadata and reads the selected file from Elevate.

```mermaid
flowchart TD
  A["server.js starts library timer"] --> B["study-library.js reads collection page"]
  B --> C["Check each chapter for changes"]
  C --> D["storage/study-library.js"]
  D -->|"Database available at startup"| E["MongoDB"]
  D -->|"Local demo"| F["Disk"]
  G["StudyLibrary.jsx requests list"] --> H["GET /api/study-library"]
  H --> D
  G -->|"Open or download"| I["GET /api/study-library/:id/pdf"]
  I --> D
```

| Step in the code | What happens here |
| --- | --- |
| [server.js L16](server.js#L16) | Start the background checks when the server is listening. Closing it stops the timer. |
| [study-library.js L12](server/study-library.js#L12) | Find numbered chapter PDFs in the allowed book directory and use the source URL to derive a stable chapter ID. |
| [study-library.js L41](server/study-library.js#L41) | Send the saved cache validator when available. HTTP 304 lets the server reuse saved bytes. For a downloaded PDF it checks the signature and compares a content hash. |
| [study-library.js L12](server/storage/study-library.js#L12) | Read and write metadata and PDF bytes in MongoDB. The disk store implements the same operations with JSON files and PDFs. |
| [study-library.js L76](server/study-library.js#L76) | Refresh when due. A successful check schedules the next one in 24 hours. A failed check retries in 15 minutes, and saved files remain readable. |
| [StudyLibrary.jsx L14](client/dashboard/StudyLibrary.jsx#L14) | Match the route’s document ID to one of the saved chapter records. The search box filters titles locally. |
| [StudyLibrary.jsx L25](client/dashboard/StudyLibrary.jsx#L25) | The preview uses the chapter PDF URL. The download link adds a query parameter to request a file attachment. |
| [study-library.js L97](server/study-library.js#L97) | Choose the HTTP disposition and return the stored bytes with a PDF content type. |

## Placement drives

The placement list contains provider-generated suggestions or labeled sample listings. The employer link is where the student can confirm an opening.

```mermaid
flowchart LR
  A["app.js requests drive suggestions"] --> B["routes/drives.js"]
  B --> C["gemini.js selects a key"]
  C -->|"Key available"| D["Gemini JSON request"]
  D --> E["Check company and role fields"]
  E --> F["Drives and source returned to app.js"]
  B -->|"No usable result"| G["Sample drives"]
  G --> F
  F --> H["Render cards and filter by search"]
```

| Step in the code | What happens here |
| --- | --- |
| [app.js L221](client/js/app.js#L221) | Request drives and record which session made the request. A newer request or a different account prevents a stale response from replacing the display. |
| [drives.js L62](server/routes/drives.js#L62) | Resolve the key, try the configured models, and accept listings with company and role fields. |
| [gemini.js L1](server/gemini.js#L1) | Read the optional server key from the environment. Anonymous drive requests use sample listings. |
| [gemini.js L6](server/gemini.js#L6) | Send the prompt and read the JSON response. Provider errors are mapped to readable feedback. |
| [drives.js L77](server/routes/drives.js#L77) | Supply the local examples when the provider cannot return a usable list. |
| [app.js L63](client/js/app.js#L63) | Search the full list by company, role, or eligibility. Phones show four matches per page. Tapping Details opens the full listing and its application action. |

## Reading JavaScript line by line

Each excerpt below is copied from its linked file. The line notes follow the same order as the code, so you can keep the guide and the source open side by side.

### Searching articles as you type

[client/dashboard/InterviewFeed.jsx lines 8–11](client/dashboard/InterviewFeed.jsx#L8-L11)

```js
const { data, error } = useDashboardFeed('/api/interviews');
const [query, setQuery] = useState('');
const term = query.trim().toLowerCase();
const matches = (data?.experiences || []).filter(item => item.title.toLowerCase().includes(term));
```

- **L8** Call the shared feed hook. Destructuring picks out the response data and the error flag.
- **L9** `useState` gives the component a search string and a setter. The initial search is empty.
- **L10** Remove surrounding spaces and lowercase the query so “ Infosys ” and “infosys” match.
- **L11** If data has not arrived, start with an empty list. Otherwise `filter` keeps articles whose lowercase title contains the search term. An empty term matches every title.

### Sending a request for the signed-in student

[client/js/auth.js lines 520–525](client/js/auth.js#L520-L525)

```js
const headers = new Headers(options.headers);
if (token) headers.set("Authorization", "Bearer " + token);
const response = await fetch(path, { ...options, headers });
if (response.status === 401 && token && token === getToken()) {
  const email = currentUser?.email;
  clearSession();
```

- **L520** Copy any headers the caller supplied, such as its content type.
- **L521** If this is a signed-in request, put the session token in the Authorization header.
- **L522** `await` waits for the HTTP response. The spread copies options such as method and body, then supplies the updated headers.
- **L523** Handle an expired session only if this response belongs to the token still in use. A late response from the previous account must not sign out the next student.
- **L524** Remember the email so the sign-in form can offer it again.
- **L525** Clear the old token and profile before prompting for a new login.

### Joining a wrapped project bullet

[server/project-points.js lines 45–53](server/project-points.js#L45-L53)

```js
const text = (field ? field[2] : line.slice(marker?.[0].length || 0)).trim();
if (!text && !marker) return previousKind;
const points = project.points;
if (!field && !marker && previousKind && (previousKind === 'bullet' || !sentenceEnd.test(points.at(-1)))) {
  points[points.length - 1] = (points.at(-1) + ' ' + text).trimStart();
  return previousKind;
}
points.push(text);
return marker ? 'bullet' : 'paragraph';
```

- **L45** For a labeled field take its value. Otherwise remove the bullet marker if present, then trim the text.
- **L46** An empty field with no bullet contributes no text. Keep the preceding point type.
- **L47** `points` refers to this project’s own array of original résumé points.
- **L48** A plain line can continue the previous point. An explicit bullet stays open for wrapped text. An ordinary paragraph needs an unfinished sentence.
- **L49** Replace the last point with its old text, a space, and the continuation. `at(-1)` reads the last item.
- **L50** The continuation keeps its original kind.
- **L52** For a new point, append the text to the end of the array. A standalone bullet marker can start a point whose text arrives on the following line.
- **L53** Remember whether this new point began with a bullet marker.

### Saving projects when two requests arrive together

[server/models/User.js lines 113–119](server/models/User.js#L113-L119)

```js
const current = await this.findById(userId).select('projects __v').lean();
if (!current) return null;
const projects = mergeProjects([...(current.projects || []), ...additions]);
const user = await this.findOneAndUpdate({ _id: userId, __v: current.__v ?? null }, {
  ...update, $set: { ...update.$set, projects }, $inc: { __v: 1 }
}, { returnDocument: 'after', runValidators: true });
if (user) return user;
```

- **L113** Read the account’s current projects and its version number. `lean()` returns plain data for the merge.
- **L114** If the account no longer exists, return an empty result to the route.
- **L115** Combine saved and incoming entries, then merge the ones with matching titles.
- **L116** Only update the account if its version still matches the one just read.
- **L117** Save the merged list and other requested fields, and increment the version in the same database update.
- **L118** Apply validators and ask MongoDB for the updated account.
- **L119** Return on success. If another request changed the version first, the surrounding loop reads the new data and retries.

### Turning form edits into a preview

[client/dashboard/ResumeBuilder.jsx lines 124–129](client/dashboard/ResumeBuilder.jsx#L124-L129)

```js
const { profile, draft, saveDraft } = useOutletContext();
const initial = useMemo(() => createResumeDraft(profile), [profile]);
const value = draft || initial;
const resume = buildResumeContent(value);
const [downloading, setDownloading] = useState(false);
const [downloadError, setDownloadError] = useState('');
```

- **L124** Read the current profile, any existing draft, and the save function from the dashboard’s router context.
- **L125** Create initial form fields from the profile. `useMemo` reuses this result while the profile stays the same.
- **L126** Show the student’s edited draft if one exists. Otherwise show the initial fields.
- **L127** Build the selected résumé content. Both the preview and the download handler use this object.
- **L128** Remember whether PDF generation is in progress so the button can show the correct state.
- **L129** Keep the error text for this download attempt. An empty string means there is no message to show.

### Keeping a project status on one line

[client/css/styles.css lines 1209–1212](client/css/styles.css#L1209-L1212)

```css
.project-card .project-status-badge {
  flex: none;
  white-space: nowrap;
}
```

- **L1209** Match only a status badge inside a project card. The HTML produced by `renderProjects` uses these two classes.
- **L1210** In the flex header, let the badge keep its natural width when the title is long.
- **L1211** Keep the letters of “Completed” or “Active” on one line.
- **L1212** End this rule. The neighboring title has its own rule allowing it to shrink and wrap.

## Where data lives

| Data | Lifetime and owner |
| --- | --- |
| Account, projects, certificates, résumé history | MongoDB. The signed-in student’s ID identifies the owner. |
| Original résumé | Its own MongoDB résumé record. The profile holds references to versions, including the active one. |
| Login token and cached public profile | Browser local storage. Sign-out clears the current session. The server still verifies the token on protected API requests. |
| Builder edits | React state attached to the current dashboard visit and owner. Downloading produces a file on the student’s device. |
| Guest portfolio edits | In-memory demo state for the current visit. |
| Candidate articles | An in-memory server cache. A server restart clears it and the next request fetches again. |
| Preparation PDFs | MongoDB or disk, selected at server startup. Saved chapters survive a process restart when that storage persists. |

## How to check a change

Run `npm test` for behavior and `npm run check` for syntax and the dashboard build. If a change concerns the UI, also follow the normal user action. For example, after editing project cards, add a project in the demo, hover over it on desktop, open **Project details** with the keyboard, then check that the same project appears in the résumé builder. For a parser change, start with a small text résumé whose expected bullets you can write down before running the parser.
