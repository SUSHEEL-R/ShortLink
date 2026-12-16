# SHORTLINK – Smart URL Shortener with Automated CI/CD Pipeline

A full-stack SaaS-style URL Shortener built with **Node.js**, **Express.js**, **MongoDB**, **HTML5/CSS3/JavaScript**, **Jest + Supertest**, **Docker & Docker Compose**, **Postman**, and **Jenkins CI/CD**.

---

## Features

- **Modern SaaS Dashboard**: Responsive dark-glass UI with custom navigation, smooth animations, live metrics, and analytics charts.
- **URL Shortening & Custom Aliases**: Generate unique 6-character short codes (e.g., `http://localhost:3000/abc123`) or choose a custom alias.
- **Automatic Redirection & Click Tracking**: Visiting any short URL redirects (`302`) to the destination while incrementing click count and recording the last accessed timestamp.
- **Instant QR Code Generation**: Every short link includes an instant downloadable PNG QR code.
- **URL History & Management**: Search, copy, preview QR codes/details, open, or delete shortened links.
- **Automated CI/CD Pipeline**: Pushing to GitHub automatically triggers Jenkins to install dependencies, run Jest tests, build the Docker image (`shortlink:latest`), deploy via Docker Compose, and verify `/api/health`.

---

## Project Structure

```text
ShortLink/
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── backend/
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   │   └── urlController.js
│   ├── middleware/
│   │   ├── errorHandler.js
│   │   └── validateUrl.js
│   ├── models/
│   │   └── Url.js
│   ├── routes/
│   │   └── urlRoutes.js
│   ├── app.js
│   └── server.js
├── scripts/
│   └── build-check.js
├── tests/
│   └── url.test.js
├── postman/
│   └── ShortLink.postman_collection.json
├── Dockerfile
├── docker-compose.yml
├── Jenkinsfile
├── package.json
├── .dockerignore
├── .gitignore
├── .env.example
└── README.md
```

---

## Quick Start (Docker Compose – Recommended)

Run both the ShortLink application and MongoDB with a single command:

```bash
docker compose up --build -d
```

Check running containers:

```bash
docker compose ps
```

Open the application in your browser:

```text
http://localhost:3000
```

Stop the containers:

```bash
docker compose down
```

---

## Local Development Setup (Without Docker)

### 1. Prerequisites
- **Node.js** v18+ (tested with v22)
- **MongoDB** running locally on `mongodb://localhost:27017`

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (never commit `.env` to GitHub):

```bash
cp .env.example .env
```

### 3. Install Dependencies & Run
```bash
npm install
npm start
```

For hot-reloading during development:
```bash
npm run dev
```

---

## Running Automated Tests (Jest + Supertest)

```bash
npm test
```

To generate the JUnit XML report (`test-results/junit.xml`) used by Jenkins:

```bash
npm run test:ci
```

---

## REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/shorten` | Create a new short URL + QR code |
| `GET` | `/api/urls` | Get all shortened URLs |
| `GET` | `/api/urls/:id` | Get details & QR code for one URL |
| `DELETE` | `/api/urls/:id` | Delete a shortened URL |
| `GET` | `/api/analytics` | Get total URLs, clicks, top & recent links |
| `GET` | `/api/health` | Health check endpoint (`200 OK`) |
| `GET` | `/:shortCode` | Redirect (`302`) to original URL & track click |

### Example `POST /api/shorten` Request
```json
{
  "originalUrl": "https://www.example.com/products/electronics/mobile-phones"
}
```

---

## Postman API Testing

1. Open **Postman**.
2. Click **Import** and select `postman/ShortLink.postman_collection.json`.
3. Ensure `baseUrl` is set to `http://localhost:3000`.
4. Run **1. Generate Short URL** first — it automatically saves `urlId` and `shortCode` into collection variables for the remaining requests.

---

## GitHub & Jenkins CI/CD Setup (Beginner Guide)

### 1. Push Code to GitHub
```bash
git init
git add .
git commit -m "Initial commit: ShortLink app with Docker and Jenkins CI/CD"
git branch -M main
git remote add origin https://github.com/<your-username>/shortlink.git
git push -u origin main
```

### 2. Configure Jenkins
1. Install required Jenkins plugins: **Git**, **GitHub**, **Pipeline**, **JUnit**, and **Docker Pipeline**.
2. Ensure Docker and Node.js are available to the Jenkins agent user.
3. In Jenkins, click **New Item** → enter `ShortLink-Pipeline` → select **Pipeline** → **OK**.
4. Under **Build Triggers**, check **GitHub hook trigger for GITScm polling**.
5. Under **Pipeline**:
   - **Definition**: `Pipeline script from SCM`
   - **SCM**: `Git`
   - **Repository URL**: Your GitHub repo URL
   - **Branch Specifier**: `*/main`
   - **Script Path**: `Jenkinsfile`
6. Click **Save**.

### 3. Configure GitHub Webhook
1. Open your GitHub repository → **Settings** → **Webhooks** → **Add webhook**.
2. **Payload URL**: `http://<your-jenkins-host>:8080/github-webhook/` *(if Jenkins is local, expose it with ngrok or deploy Jenkins on a public VM)*.
3. **Content type**: `application/json`
4. **Which events**: `Just the push event`
5. Click **Add webhook**.

### 4. Pipeline Stages Executed Automatically
1. **STAGE 1: CHECKOUT** — Pulls latest code from GitHub.
2. **STAGE 2: INSTALL DEPENDENCIES** — Runs `npm ci` / `npm install`.
3. **STAGE 3: TEST** — Runs `npm run test:ci` and publishes `test-results/junit.xml`. **If any test fails, the pipeline stops immediately and does not build or deploy.**
4. **STAGE 4: BUILD** — Runs `npm run build` asset verification.
5. **STAGE 5: DOCKER BUILD** — Builds and tags `shortlink:latest`.
6. **STAGE 6: DEPLOY** — Restarts containers with `docker compose up --build -d`.
7. **STAGE 7: VERIFICATION** — Verifies container status and polls `http://localhost:3000/api/health`.
