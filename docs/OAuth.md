# OAuth Flow

CF2Git uses GitHub's **Authorization Code Grant with PKCE (S256)** through the Vercel broker in `api/oauth/`.

## Flow

1. The extension creates a random PKCE verifier, its SHA-256 challenge, and an extension CSRF state. It stores the verifier and state in `browserApi.storage.session`.
2. The extension opens `/api/oauth/authorize`, passing the verifier, challenge, extension state, and browser-generated redirect URI to the broker over HTTPS.
3. The broker validates the redirect URI and verifies that the supplied challenge matches the verifier. It stores the flow data in a unique, 10-minute, `Secure; HttpOnly; SameSite=Lax` cookie on the broker host.
4. The broker redirects to GitHub with the PKCE challenge and a separate random nonce as `state`. The verifier and extension state are not included in GitHub-visible state.
5. GitHub returns an authorization code and nonce to `/api/oauth/callback`. The broker uses the nonce to find the cookie, clears it, and exchanges the code using the cookie-held verifier.
6. The broker redirects the resulting token, username, and original extension state to the validated extension redirect URI. The extension checks its state, stores the token, and removes its temporary session keys in a `finally` block.

The cookie is browser-held, short-lived broker state; the Vercel application does not need a database or KV store. If the user cancels before callback, the cookie expires after 10 minutes.

## Redirect URI validation

The broker accepts only these extension redirect patterns:

- Chrome/Edge extension URI: `chrome-extension://<32-character-id>/oauth-callback`
- Chromium identity redirect: `https://<32-character-id>.chromiumapp.org/oauth-callback`
- Firefox identity redirect: `https://<40-character-sha1>.extensions.allizom.org/oauth-callback`

The GitHub OAuth App callback URL is configured separately as `OAUTH_CALLBACK_URL` and must be the exact HTTPS broker URL ending in `/api/oauth/callback`. Missing, malformed, localhost, or non-HTTPS values fail closed.

## Token handling

The broker necessarily receives the GitHub access token transiently from GitHub during the code exchange. It does not persist the token; it redirects it to the extension's identity callback, where the browser intercepts the redirect. The token is then stored in extension-local storage. Do not describe the flow as one where the broker never sees the token.

## Environment variables

### Vercel server-side

| Variable | Description |
|----------|-------------|
| `GITHUB_CLIENT_ID` | GitHub OAuth App client ID |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth App client secret; never commit it |
| `OAUTH_CALLBACK_URL` | Exact HTTPS callback URL registered with the GitHub OAuth App, ending in `/api/oauth/callback` |

### Extension build-time

| Variable | Description |
|----------|-------------|
| `VITE_OAUTH_BROKER_URL` | HTTPS origin of the Vercel broker, embedded into the extension at build time |

The callback URL and `VITE_OAUTH_BROKER_URL` must point to the same deployed broker. For release builds, configure `VITE_OAUTH_BROKER_URL` as a GitHub Actions secret; configure the other three values in Vercel's project environment.

## Broker endpoints

### `GET /api/oauth/authorize`

Requires `redirect_uri`, extension `state`, `code_challenge`, `code_challenge_method=S256`, and `code_verifier`. It validates these values, sets the short-lived HttpOnly cookie, and redirects to GitHub with only the broker nonce and PKCE challenge.

### `GET /api/oauth/callback`

Receives GitHub's `code` and broker nonce. It finds and clears the matching cookie, exchanges the code, and redirects the result to the extension URI.
