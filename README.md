<div align="center">
  <img src="src/assets/cf2git-mark.png" alt="CF2Git mark" width="128" />
  <h1>CF2Git</h1>
  </div>
  <div align="center">
  <p><strong>Automatically sync your accepted Codeforces solutions to GitHub.</strong></p>

[![Latest Tag Version](https://img.shields.io/github/v/tag/mhdnazrul/CF2Git?style=for-the-badge&color=007ACC&label=version)](https://github.com/mhdnazrul/CF2Git/tags)
[![Release Badge](https://img.shields.io/github/v/release/mhdnazrul/CF2Git?style=for-the-badge&color=blue&label=release)](https://github.com/mhdnazrul/CF2Git/releases)
[![License Badge](https://img.shields.io/badge/License-MIT-success.svg?style=for-the-badge)](https://github.com/mhdnazrul/CF2Git/blob/main/LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![Chrome Extension MV3](https://img.shields.io/badge/Chrome%20Extension-MV3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/)
[![Stars Badge](https://img.shields.io/github/stars/mhdnazrul/CF2Git?style=for-the-badge&color=yellow)](https://github.com/mhdnazrul/CF2Git/stargazers)
[![Forks Badge](https://img.shields.io/github/forks/mhdnazrul/CF2Git?style=for-the-badge&color=orange)](https://github.com/mhdnazrul/CF2Git/network/members)
[![Issues Badge](https://img.shields.io/github/issues/mhdnazrul/CF2Git?style=for-the-badge&color=red)](https://github.com/mhdnazrul/CF2Git/issues)

[Quick Start](#quick-start) • [Features](#features) • [Screenshots](#screenshots) • [Installation](#installation) • [Architecture](#architecture-overview) • [Troubleshooting](#troubleshooting)

---
</div>

## Quick Start

1. **Download the latest release** from the [Releases page](https://github.com/mhdnazrul/CF2Git/releases) (current series: `v3.0.1`).
2. **Extract the browser-specific ZIP:**
   - `CF2Git-Chrome-X.X.X.zip`
   - `CF2Git-chromium based-X.X.X.zip` (Chromium-based browsers, including Edge)
   - `CF2Git-Firefox-X.X.X.zip`
3. **Load the extracted folder into your browser:**
   - **Chrome:** `chrome://extensions` → enable **Developer mode** → **Load unpacked**
   - **Edge:** `edge://extensions` → enable **Developer mode** → **Load unpacked**
   - **Firefox (140+):** `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → select `manifest.json`
4. **Setup:** Open **CF2Git** → connect **GitHub** → enter your **Codeforces handle** → link a **repository**.
5. **Solve & Sync:** Solve a problem on Codeforces — it automatically appears on GitHub on the next sync poll.

> No manual copying, no manual committing. The extension runs in the background.

---

## Overview

**CF2Git** is a browser extension for competitive programmers. It bridges Codeforces solving activity with GitHub by detecting accepted submissions and pushing their source code to a repository of your choice. The repository was previously named `CodeforcesSync`; old GitHub repository URLs redirect to this **CF2Git** project.

---

## Features

- **Automated syncing** — Accepted submissions are detected and pushed to GitHub automatically.
- **Real-time streak tracking** — Built-in dashboard shows your current streak, best streak, and weekly calendar.
- **Smart language detection** — Parses Codeforces language tags (GNU C++20, PyPy 3, etc.) and maps them to standard file extensions (`.cpp`, `.py`, `.js`, ...).
- **Cloudflare bypass** — Uses your active Codeforces tab session to fetch source code without triggering Cloudflare blocks.
- **Custom subdirectories** — Organize solutions into a specific folder (e.g., `solutions/`) via the popup settings.
- **Rate-limit aware** — Respects GitHub secondary rate limits and Codeforces API limits with automatic backoff.
- **OAuth authentication** — GitHub OAuth via a Vercel broker. The broker receives the access token transiently during the code exchange but does not persist it.
- **Dashboard analytics** — View your solving stats: current streak, best streak, weekly progress, and Codeforces statistics (rating, rank, problems solved).

---

## Screenshots

| Welcome | GitHub Auth | Repository Setup |
| :---: | :---: | :---: |
| ![Welcome](public/UI/page%201%20-%20Welcome.png) | ![GitHub Auth](public/UI/Page%202%20-%20Github%20Connection.png) | ![Repository](public/UI/Page%204%20-%20Repository%20Setup.png) |

| Codeforces Auth | Dashboard | Settings |
| :---: | :---: | :---: |
| ![Codeforces](public/UI/page%203-%20Codeforces%20Connection.png) | ![Dashboard](public/UI/page%205%20-%20finish%20to%20main%20Dashboard.png) | ![Settings](public/UI/page%206%20-%20main%20page%20to%20setting%20page.png) |

---

## Installation

### Prerequisites

- **Google Chrome** (102+), **Microsoft Edge** (Chromium-based), or **Mozilla Firefox** (140+)
- **A GitHub account** with a repository to store solutions
- **A Codeforces account** (the handle you solve problems under)

### Option 1: GitHub Releases (Recommended)

1. Go to the [Releases page](https://github.com/mhdnazrul/CF2Git/releases).
2. Download the browser-specific `CF2Git-Chrome-X.X.X.zip`, `CF2Git-chromium based-X.X.X.zip`, or `CF2Git-Firefox-X.X.X.zip`.
3. Extract the ZIP file to a folder on your computer.
4. In Chrome, open `chrome://extensions`; in Edge, open `edge://extensions`. Enable **Developer mode** and select **Load unpacked**.
5. In Firefox 140+, open `about:debugging#/runtime/this-firefox`, select **Load Temporary Add-on**, and choose `manifest.json` from the extracted folder.
6. Pin CF2Git to the toolbar for easy access.

### Option 2: Build from Source

```bash
# Clone the repository
git clone https://github.com/mhdnazrul/CF2Git.git CF2Git
cd CF2Git

# Install dependencies
npm install

# Build for Chrome / Edge
npm run build

# Or build for Firefox 140+
npm run build:firefox

# Each build writes to dist/ and replaces the previous browser build.
# Load dist/ as an unpacked extension in the matching browser.
```

---

## Configuration

### 1. Create a GitHub Repository

Create a new public or private repository on GitHub (e.g., `Codeforces-Solutions`). This is where your solutions will be uploaded.

### 2. Set Up OAuth

The extension uses GitHub OAuth to authenticate. You need to register an OAuth App:

1. Go to **GitHub Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Set **Application name** to `CF2Git`.
3. Set **Homepage URL** to `https://github.com/mhdnazrul/CF2Git` (or your fork's repository page).
4. Set **Authorization callback URL** to `https://<your-vercel-deployment>.vercel.app/api/oauth/callback`.
5. Generate a **Client Secret** and note the **Client ID**.
6. Configure `OAUTH_CALLBACK_URL` on Vercel to exactly match the callback URL above. Also set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` there.
7. Set `VITE_OAUTH_BROKER_URL` in the build environment to the broker's HTTPS origin (`.env` locally; repository Actions secret for releases). See [Deployment](docs/Deployment.md).

### 3. Link Your Accounts

Click the CF2Git icon in your browser toolbar and follow the onboarding wizard:

1. **Connect GitHub** — Click "Login with GitHub" to start OAuth.
2. **Connect Codeforces** — Enter your Codeforces handle.
3. **Link Repository** — Enter your GitHub repository URL (e.g., `https://github.com/owner/repo` or `owner/repo`).
4. **Done** — The dashboard appears with your stats.

### 4. Start Solving

Keep a Codeforces tab open in your browser while solving. The extension uses your active session to fetch source code and bypass Cloudflare. Solved problems will appear in your repository automatically.

---

## Usage

### Dashboard

The dashboard shows:

- **Current streak** — Consecutive days with at least one accepted submission.
- **Best streak** — Your longest streak ever recorded.
- **Weekly calendar** — A 7-day grid showing which days you solved problems.
- **Codeforces statistics** — Up to 100,000 recent submissions, accepted count, unique solved-problem count, acceptance rate, current/max rating and rank, and counts for WA, TLE, runtime, compilation, memory, output-limit, and presentation errors. Stats are cached for 10 minutes.

### Syncing

- The background service worker polls the Codeforces API (`user.status`) every **60 seconds** via Chrome Alarms.
- New accepted submissions are detected, their source code is fetched (via your active CF tab or the RSS feed), and uploaded to your GitHub repository.
- Already-synced submissions are tracked to avoid duplicates.
- If a GitHub API call fails (network error, rate limit), the sync engine retries up to **3 times** with exponential backoff.

### Settings

Access settings from the gear icon in the header:

- **Change repository** — Update the linked GitHub repository.
- **Set subdirectory** — Store solutions in a specific folder.
- **Reset all** — Clear extension data and sign out; the Light/Dark preference is preserved.

---

## Architecture Overview

```text
┌─────────────────────────────────────────────────────────────┐
│                   Chrome Extension (MV3)                    │
│                                                             │
│  ┌──────────┐   ┌───────────┐   ┌───────────────────────┐   │
│  │  Popup   │   │  Service  │   │    Content Scripts    │   │
│  │ (React)  │◄──┤  Worker   │──►│  (injected into CF)   │   │
│  └────┬─────┘   └─────┬─────┘   └───────────────────────┘   │
│       │               │                                     │
│       ▼               ▼                                     │
│  ┌──────────┐   ┌───────────┐                               │
│  │ Settings │   │   Sync    │   ┌───────────────────────┐   │
│  │  Store   │   │  Engine   │──►│    GitHub REST API    │   │
│  └──────────┘   └─────┬─────┘   └───────────────────────┘   │
│                       │                                     │
│                       ▼                                     │
│              ┌──────────────────┐                           │
│              │  Codeforces API  │                           │
│              │   + RSS Feed     │                           │
│              └──────────────────┘                           │
└───────────────────────┬─────────────────────────────────────┘
                        │
                        ▼
               ┌──────────────────┐
               │   Vercel OAuth   │
               │  Broker (auth)   │
               └──────────────────┘
```

### Key Modules

| Module | Location | Purpose |
| :--- | :--- | :--- |
| Background | `src/background/` | Service worker lifecycle, alarm scheduling, message routing |
| Sync Engine | `src/sync/` | Submission polling, deduplication, retry with exponential backoff |
| GitHub | `src/github/` | GitHub REST API client, token management, file upload |
| Codeforces | `src/codeforces/` | Codeforces API client, RSS feed parser |
| Storage | `src/storage/` | Settings persistence with schema versioning |
| Statistics | `src/statistics/` | Streak calculation, weekly calendar computation |
| Browser | `src/browser/` | Abstracts `chrome.*` APIs behind typed interfaces |
| Popup UI | `src/ui/` | React application (dashboard, settings, onboarding) |

See [Architecture](docs/Architecture.md) for detailed documentation.

---

## Project Structure

```text
CF2Git/
├── api/oauth/           # Vercel serverless functions for OAuth broker
├── docs/                # Documentation
│   ├── Architecture.md
│   ├── OAuth.md
│   ├── GitHub-Integration.md
│   ├── Codeforces-Integration.md
│   ├── Sync-Engine.md
│   ├── Statistics.md
│   ├── Caching.md
│   ├── Repository-Validation.md
│   ├── Security.md
│   ├── Deployment.md
│   ├── Development.md
│   ├── Release-Guide.md
│   ├── Troubleshooting.md
│   ├── FAQ.md
│   └── Roadmap.md
├── public/              # Static assets (icons, screenshots)
├── src/                 # Source code
│   ├── background/      # Service worker
│   ├── browser/         # Browser API abstraction
│   ├── cfstats/         # Codeforces statistics module
│   ├── codeforces/      # Codeforces API client
│   ├── content/         # Injected content scripts
│   ├── github/          # GitHub API client
│   ├── shared/          # Shared utilities, types, helpers
│   ├── statistics/      # Streak and calendar computation
│   ├── storage/         # Settings persistence
│   ├── sync/            # Sync engine
│   └── ui/              # React popup application
├── .github/             # Issue templates, community files
├── vite.config.ts       # Vite build configuration
├── tsconfig.json        # TypeScript configuration
└── package.json         # Dependencies and scripts
```

---

## Development

```bash
# Install dependencies
npm install

# Development build (watch mode)
npm run dev

# Production build
npm run build

# Lint
npm run lint
```

### Environment Variables

Create a `.env` file in the project root:

```env
VITE_OAUTH_BROKER_URL=https://<your-vercel-deployment>.vercel.app
```

For tagged release builds, configure the same value as the `VITE_OAUTH_BROKER_URL` GitHub Actions secret. Vercel separately requires `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and the exact `OAUTH_CALLBACK_URL`. See [Development](docs/Development.md) and [Deployment](docs/Deployment.md).

---

## Troubleshooting

| Problem | Solution |
| :--- | :--- |
| **Code not syncing** | Ensure a Codeforces tab is open in your browser. The extension needs your active session to fetch source code. |
| **Cloudflare blocked** | Keep `codeforces.com` actively open. The content script requires the live DOM to extract submission source. |
| **OAuth fails** | Verify your Vercel broker is deployed and environment variables (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`) are set correctly. |
| **Statistics not loading** | CF stats are fetched from the official Codeforces API. If the API is down, stats will not load. The extension retries on next poll cycle. |

See [Troubleshooting](docs/Troubleshooting.md) for more details.

---

## FAQ

**Q: Does this work on Firefox?**  
A: Yes. Firefox 140+ is supported.

**Q: Is my GitHub token safe?**  
A: The token is stored in extension-local storage. The Vercel broker receives it transiently from GitHub during the OAuth code exchange and redirects it to the extension; the broker does not persist it.

**Q: Can I choose which submissions get synced?**  
A: Currently, all accepted verdicts are synced. Selective syncing is on the roadmap.

**Q: What if I solve a problem without a Codeforces tab open?**  
A: The submission won't be synced until the next poll cycle detects it. If the source cannot be fetched via your active tab, the extension falls back to the RSS feed (which does not include source code, only metadata).

See [FAQ](docs/FAQ.md) for more answers.

---

## Limitations

- **Active tab required** for source code fetching — the extension relies on your Codeforces session.
- **Accepted verdicts only** — Only "Accepted" (OK) submissions are synced. Other verdicts are ignored.
- **100K submission limit** — Codeforces API returns a maximum of 100,000 recent submissions. Users with more may see partial statistics.
- **No bulk backfill** — Only submissions made after installation are synced. Historical submissions are not backfilled.

---

## Roadmap

- [ ] Selective syncing (per-contest, per-problem)
- [ ] "Sync Now" button for manual refresh
- [ ] All Submissions Sync (sync all accepted submissions, not just recent)
- [ ] Custom commit messages
- [ ] Chrome Web Store and Firefox Add-ons (AMO) submission

See [Roadmap](docs/Roadmap.md) for details.

---

## Security

- GitHub tokens are stored in `chrome.storage.local` — accessible only to the extension.
- OAuth uses PKCE (S256). GitHub receives only a random state nonce; the verifier is held in a short-lived Secure, HttpOnly, SameSite cookie on the broker domain. The broker receives the access token transiently during code exchange and redirects it to the extension without persisting it.
- All communications are HTTPS.
- The extension requests the minimum required permissions (`storage`, `alarms`, `identity`, `scripting`, host permissions).
- No third-party analytics, tracking, or telemetry.

See [Security](docs/Security.md) for the full security model.

---

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Engineering Constitution](docs/ENGINEERING_CONSTITUTION.md) before starting.

1. Fork the repository.
2. Create a feature branch (`git checkout -b feature/amazing-feature`).
3. Commit your changes (`git commit -m 'Add amazing feature'`).
4. Push to the branch (`git push origin feature/amazing-feature`).
5. Open a Pull Request.

---

## License

Distributed under the MIT License. See [LICENSE](LICENSE) for details.

---
<div align="center">

Made with ❤️ by [Nazrul](https://github.com/mhdnazrul)  
[GitHub](https://github.com/mhdnazrul/CF2Git) • [Issues](https://github.com/mhdnazrul/CF2Git/issues) • [Discussions](https://github.com/mhdnazrul/CF2Git/discussions)
<div>
