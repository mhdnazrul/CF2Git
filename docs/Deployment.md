# Deployment Guide

## Platform Requirements

- **Browsers:** Google Chrome (102+), Microsoft Edge (102+), Mozilla Firefox (140+)
- **Minimum version:** Chrome/Edge 102 (required for `chrome.storage.session` API support, May 2022); Firefox 140 (manifest minimum)
- **GitHub OAuth App:** Required for user authentication (see Section 1)
- **Distribution:** Pre-built ZIP files via GitHub Releases (recommended for end users)

### Notes

- **Codeforces statistics** are fetched exclusively from the official Codeforces API (`user.status`, `user.info`). No unofficial endpoints are used.
- **Statistics cache:** CF stats are cached for 10 minutes to reduce API load. Cache is stored in `chrome.storage.local` and cleared by the extension's Reset All action.

---

## 1. Register GitHub OAuth App

Navigate to **Settings → Developer settings → OAuth Apps → New OAuth App** (`https://github.com/settings/developers`).

### App Settings

| Field | Value |
|-------|-------|
| **Application name** | `CF2Git` |
| **Homepage URL** | `https://github.com/<your-username>/CF2Git` |
| **Application description** | *(optional)* Syncs Codeforces submissions to a GitHub repository |
| **Authorization callback URL** | `https://<vercel-deployment>.vercel.app/api/oauth/callback` |

**Important:** The callback URL must match your Vercel project's domain exactly. Configure that same full URL as Vercel's `OAUTH_CALLBACK_URL`; there is no localhost fallback.

### Scopes Requested

The extension requests the **`repo`** scope only:

- **`repo`** — Full control of public and private repositories (required to push code to the selected repo).

No other scopes are requested.

### Security Checklist

After creating the app, note the **Client ID** and generate a **Client Secret**. These are set as Vercel environment variables (never committed).

---

## 2. Environment Variables

### Vercel (Server-Side)

Set these in your Vercel project dashboard (**Settings → Environment Variables**):

| Variable | Value | Notes |
|----------|-------|-------|
| `GITHUB_CLIENT_ID` | `Iv23...` | From GitHub OAuth App page |
| `GITHUB_CLIENT_SECRET` | `****************` | From GitHub OAuth App page (generate one) |
| `OAUTH_CALLBACK_URL` | `https://<vercel-deployment>.vercel.app/api/oauth/callback` | Exact HTTPS callback registered with the GitHub OAuth App |

All three are required. The broker rejects a missing, malformed, localhost, or non-HTTPS callback URL.

### Extension (Build-Time)

Create a `.env` file in the project root (never commit it):

```
VITE_OAUTH_BROKER_URL=https://<vercel-deployment>.vercel.app
```

This tells the extension's background service worker where to find the OAuth broker.
For tagged builds, set the same value as the `VITE_OAUTH_BROKER_URL` GitHub Actions secret; the release workflow validates that the secret is a HTTPS origin.

---

## 3. Deploy Broker to Vercel

### Prerequisites

```bash
npm i -g vercel
vercel login
```

### Deploy

```bash
vercel --prod
```

The `vercel.json` at project root configures function timeouts (10s for authorize, 15s for callback). Ensure the `api/oauth/` directory is detected as serverless functions.

### Verify Endpoints

After deployment, verify the broker is reachable:

```bash
# Authorize endpoint (should return 400 — missing params)
curl -I https://<vercel-deployment>.vercel.app/api/oauth/authorize

# Callback endpoint (should return 302 — missing state)
curl -I https://<vercel-deployment>.vercel.app/api/oauth/callback
```

---

## 4. Build & Distribute

```bash
# Install dependencies
npm install

# Build the extension
npm run build

# The output is in dist/
```

The built extension in `dist/` can be:
- Loaded as an unpacked extension in Chrome (`chrome://extensions` → Load unpacked).
- Loaded as an unpacked extension in Edge (`edge://extensions` → Load unpacked).
- Loaded temporarily in Firefox 140+ (`about:debugging#/runtime/this-firefox` → Load Temporary Add-on).
- Packaged into a ZIP for distribution via GitHub Releases (see [Release-Guide.md](Release-Guide.md)).

`npm run build` and `npm run build:firefox` both replace `dist/`; build and load one target at a time.

---

## 5. Security Best Practices

| Practice | Implementation |
|----------|---------------|
| **PKCE (S256)** | GitHub receives the challenge and a random nonce; the verifier is held in a short-lived Secure, HttpOnly, SameSite cookie on the broker host |
| **CSRF protection** | Extension state is checked on callback; the broker nonce selects the matching cookie |
| **Token delivery** | Broker receives the token transiently during code exchange and redirects it to the validated extension identity URI; it does not persist the token |
| **Redirect URI validation** | Broker validates redirect URIs against a strict regex (`[a-p]{32}`) — rejects malicious URIs |
| **Session storage** | Extension verifier and state live in `storage.session` and are removed in `finally`; callback clears the broker cookie |
| **No secret leakage** | Client secret only referenced server-side on Vercel — never embedded in extension source |

### Threat Model

- **Compromised broker** — An attacker controlling the Vercel deployment can observe or alter the OAuth exchange, including the access token, before redirecting it. Keep Vercel access restricted and rotate the GitHub OAuth client secret if the deployment is compromised.
- **Compromised extension** — Token stored in `chrome.storage.local` (via `AppSettings`) — accessible only to the extension's own origin.
- **Network eavesdropping** — All broker communications are HTTPS. The broker receives the token as part of code exchange; it redirects the token to the browser-intercepted extension URI and does not persist it.

---

## 6. Screenshots Checklist

Capture the following for release notes or documentation:

- [ ] GitHub OAuth App settings page (showing App Name, Homepage URL, Callback URL)
- [ ] GitHub authorization consent screen (showing `repo` scope)
- [ ] Extension popup — GitHub Auth screen (`Login with GitHub` button)
- [ ] Extension popup — repository setup screen (after successful auth)
- [ ] Vercel environment variables page (showing `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` set)
- [ ] Vercel deployment log (showing successful deploy)
- [ ] Chrome extensions page (`chrome://extensions`) showing the loaded extension
- [ ] A successful sync in action (submission appearing in the GitHub repo)

---

## 7. Production Readiness Checklist

- [ ] GitHub OAuth App registered with correct callback URL
- [ ] `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `OAUTH_CALLBACK_URL` set in Vercel
- [ ] `.env` file created with `VITE_OAUTH_BROKER_URL`
- [ ] Broker deployed and endpoints verified
- [ ] Extension built with `npm run build` (no errors)
- [ ] Extension loaded in Chrome and full OAuth flow tested
- [ ] Sync runs on schedule (verified via `chrome://alarms`)
