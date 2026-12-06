# 🔄 GitHub Actions CI/CD Guide — Hen Management System

This guide documents the automated **Continuous Integration & Continuous Deployment (CI/CD)** pipeline set up for the **Hen Management System** repository ([Sakir02/Hen-Managment](https://github.com/Sakir02/Hen-Managment)).

---

## 📌 Overview

The CI/CD pipeline runs on **GitHub Actions**. Every time code is pushed or a Pull Request is submitted, GitHub automatically creates clean virtual machines (runners) to test, lint, and build the project.

- **GitHub Repository**: [https://github.com/Sakir02/Hen-Managment](https://github.com/Sakir02/Hen-Managment)
- **Actions Live Dashboard**: [https://github.com/Sakir02/Hen-Managment/actions](https://github.com/Sakir02/Hen-Managment/actions)
- **Workflow File Location**: `.github/workflows/main.yml`

---

## ⚙️ Trigger Rules

The CI pipeline runs automatically on:
1. **Push** to `main` branch
2. **Push** to `wip/sakir` branch
3. **Pull Requests** targeting `main`

---

## 🏗️ Pipeline Architecture

The pipeline runs two parallel jobs:

```
                          ┌───────────────────────────┐
                          │   Push to main / wip/sakir│
                          └─────────────┬─────────────┘
                                        │
                    ┌───────────────────┴───────────────────┐
                    ▼                                       ▼
        ┌───────────────────────┐               ┌───────────────────────┐
        │  Backend CI (Django)  │               │ Web Admin CI (React)  │
        ├───────────────────────┤               ├───────────────────────┤
        │ 1. Setup Python 3.11  │               │ 1. Setup Node.js 20   │
        │ 2. Cache & Install    │               │ 2. Cache & Install    │
        │    pip dependencies   │               │    npm dependencies   │
        │ 3. Run Django System  │               │ 3. Run Oxlint check   │
        │    Check (manage.py)  │               │ 4. Run Vite build     │
        └───────────┬───────────┘               └───────────┬───────────┘
                    │                                       │
                    └───────────────────┬───────────────────┘
                                        ▼
                           All Checks Passed (✔)
                                        │
                                        ▼
                        Continuous Deployment (CD)
```

---

## 📋 Job Specifications

### Job 1: `Backend CI (Django)`
- **Runner**: `ubuntu-latest`
- **Working Directory**: `./backend`
- **Steps**:
  1. **Checkout Code**: Uses `actions/checkout@v4` to download repository files.
  2. **Set up Python 3.11**: Configures Python with pip caching for ultra-fast runs.
  3. **Install Dependencies**: Upgrades pip and runs `pip install -r requirements.txt`.
  4. **Run Django System Checks**:
     ```bash
     python manage.py check
     ```
     Validates all Django app configurations, models, and settings without requiring an external database connection.

### Job 2: `Web Admin CI (Vite + React)`
- **Runner**: `ubuntu-latest`
- **Working Directory**: `./web`
- **Steps**:
  1. **Checkout Code**: Uses `actions/checkout@v4`.
  2. **Set up Node.js 20**: Configures Node.js with npm caching targeting `web/package.json`.
  3. **Install Dependencies**: Runs `npm install`.
  4. **Run Linter**:
     ```bash
     npm run lint
     ```
     Executes Oxlint to catch JavaScript and React errors.
  5. **Build Web Application**:
     ```bash
     npm run build
     ```
     Bundles all assets using Vite to ensure production builds succeed without missing imports or type errors.

---

## 🚀 Setting Up Continuous Deployment (CD)

Once the tests pass, GitHub Actions can automatically deploy your applications.

### 1. Web Admin Auto-Deployment (Vercel)
Vercel provides native GitHub integration:
1. Go to [vercel.com](https://vercel.com) and log in with GitHub (`Sakir02`).
2. Click **Add New** ➔ **Project** ➔ Import `Hen-Managment`.
3. Set **Root Directory** to `web`.
4. Framework Preset: **Vite**.
5. Click **Deploy**.
> Any future push to `main` that passes CI will be deployed automatically within seconds.

### 2. Backend Auto-Deployment (Render / Railway)
To trigger automated backend deployments via GitHub Actions:
1. In [Render.com](https://render.com), go to your Web Service settings and copy your **Deploy Hook URL**.
2. On GitHub, navigate to:
   👉 `https://github.com/Sakir02/Hen-Managment/settings/secrets/actions`
3. Click **New repository secret**:
   - **Name**: `RENDER_DEPLOY_HOOK`
   - **Secret**: Paste the deploy hook URL from Render.
4. Add the deployment step to your workflow:
   ```yaml
   deploy-backend:
     name: Deploy Backend to Render
     needs: backend-checks
     if: github.ref == 'refs/heads/main' && github.event_name == 'push'
     runs-on: ubuntu-latest
     steps:
       - name: Trigger Webhook
         run: curl -X POST "${{ secrets.RENDER_DEPLOY_HOOK }}"
   ```

---

## 🛠️ Troubleshooting Common Failures

| Error | Root Cause | Solution |
| :--- | :--- | :--- |
| **`python manage.py check` fails** | Syntax error in `models.py` or missing app import in `settings.py` | Run `python manage.py check` locally in `./backend` and fix the referenced file. |
| **`npm run lint` fails** | Unused variables or invalid JSX syntax | Run `npm run lint` in `./web` to see the exact line number, then fix the code. |
| **`npm run build` fails** | Missing package in `package.json` or broken file import path | Check if a newly added component was imported with a typo or missing extension. |
| **Workflow doesn't trigger** | Branch name does not match trigger list | Ensure you are pushing to `main` or `wip/sakir`. |

---

## 📝 Best Practices for Team Members

1. **Never commit broken builds to `main`**: Always work on a feature branch (e.g. `wip/sakir`) and test via PR.
2. **Review CI Status before merging**: Ensure all green checkmarks (✔) are present on the GitHub PR page.
3. **Keep requirements.txt updated**: Whenever you install a new Python package, run:
   ```bash
   pip freeze > requirements.txt
   ```
4. **Keep package.json updated**: Always install web packages with `npm install <package> --save`.
