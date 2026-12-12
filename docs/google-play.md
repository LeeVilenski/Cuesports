# Publishing on Google Play

The Play app is a **Trusted Web Activity (TWA)**: a small Android app that opens https://cuesports.vercel.app
full-screen, with no browser bar, using Chrome on the phone. The game itself is still the website, so every
normal deploy to `main` updates the app for everyone straight away. A new Play upload is needed only when the
app's own settings change (name, icon, colours, package or version).

| What | Where |
| --- | --- |
| App settings (package, colours, icons, version) | `android/twa-manifest.json` |
| Build of the upload file (`.aab`) | `.github/workflows/android.yml` (Actions → "Android (Google Play)") |
| Link that proves the app and site belong together | `apps/web/public/.well-known/assetlinks.json` |
| Privacy policy (Play requires a URL) | https://cuesports.vercel.app/privacy.html |

- **Package name:** `app.vercel.cuesports.twa`. It can be changed in `android/twa-manifest.json` and
  `assetlinks.json` until the first upload, and never after.
- **Domain:** `cuesports.vercel.app`. The app is tied to it; moving to a custom domain later means changing
  `host` in the TWA manifest, serving `assetlinks.json` there too, and uploading a new version.

## 0. Make sure the site is public

The Android app shows exactly what a stranger's browser would. Open https://cuesports.vercel.app in a private
window. If it asks you to log in to Vercel, turn off Vercel Authentication in the Vercel project, under
Settings → Deployment Protection (or set it to cover preview deployments only).

## 1. Create the upload key (once, on your own computer)

Play signs the final app with its own key ("Play App Signing"). You sign each upload with an **upload key**.
Keep the file and passwords safe and private: in a password manager, not in the repository. If it is ever lost,
Play support can reset it.

It needs Java (`keytool`). If you don't have it, install a JDK such as Temurin 17 from https://adoptium.net.

```sh
keytool -genkeypair -v -keystore cuesports-upload.keystore -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000
```

It asks for a password (use the same one when it asks for the key password, if it does) and for your name and
location, which can be anything.

## 2. Give the key to the GitHub build

In GitHub: the repository → Settings → Secrets and variables → Actions → New repository secret. Add three:

| Secret | Value |
| --- | --- |
| `ANDROID_UPLOAD_KEYSTORE` | The keystore file as base64: `base64 -i cuesports-upload.keystore` on macOS, `base64 -w0 cuesports-upload.keystore` on Linux, or `[Convert]::ToBase64String([IO.File]::ReadAllBytes("cuesports-upload.keystore"))` in Windows PowerShell |
| `ANDROID_KEYSTORE_PASSWORD` | The keystore password |
| `ANDROID_KEY_PASSWORD` | The key password (the same one, unless you chose a different one) |

## 3. Build the app

Actions → "Android (Google Play)" → **Run workflow** on `main`. Optionally give a version name such as `1.0.0`.
When it finishes, download the artifact from the run page. It holds:

- `app-release-bundle.aab`: the file to upload to Play.
- `app-release-signed.apk`: the same app, to install directly on an Android phone for a quick test.

The run summary shows the upload key's SHA-256 fingerprint.

Each run gets the next version code (the run number), which Play needs to be higher on every upload.

## 4. Set up the app in Play Console

At https://play.google.com/console:

1. **Create app:** name "Cuesports", type **Game**, **Free**, and accept the declarations.
2. **Set up your app** (the dashboard's checklist):
   - **Privacy policy:** `https://cuesports.vercel.app/privacy.html`
   - **App access:** all functionality is available without special access.
   - **Ads:** no ads.
   - **Content rating:** fill in the questionnaire (category Game; no violence, gambling, user content or
     sharing of location).
   - **Target audience:** pick the ages you want. Choosing under-13s adds Families policy requirements, so
     13+ is simplest.
   - **Data safety:** "No" to collecting and to sharing data. The game stores progress only on the device.
   - **Government apps, financial features, health:** no.
3. **Store listing:** short description (up to 80 characters), full description, the 512×512 app icon
   (`apps/web/public/icon-512.png`), a 1024×500 feature graphic, and at least 2 phone screenshots.
4. **Testing → Internal testing → Create release:** Play offers Play App Signing; accept it. Upload
   `app-release-bundle.aab`.

## 5. Link the app to the site (so there is no browser bar)

After the first upload, open **Test and release → App integrity → App signing** in Play Console. Copy the
**SHA-256 certificate fingerprint** of both the **App signing key** and the **Upload key**, and put them into
`apps/web/public/.well-known/assetlinks.json`:

```json
"sha256_cert_fingerprints": [
  "AA:BB:...:FF",
  "11:22:...:99"
]
```

Deploy to `main`, then check https://cuesports.vercel.app/.well-known/assetlinks.json shows them. Until this
is done the app works, but shows a small address bar at the top.

## 6. Testing and release

- **Internal testing:** add yourself (and anyone else) by email, open the opt-in link on an Android phone, and
  install from Play. Check it opens full-screen with no address bar.
- **New personal developer accounts** (created after November 2023) must run a **closed test with at least 12
  testers for 14 days in a row** before they can apply for production access. Organisation accounts skip
  this. Play Console shows what applies on the dashboard.
- **Production:** create a release with the same `.aab` (or a newer one) and send it for review. Reviews
  usually take from a few hours to a few days.

## Later updates

- Game changes: just deploy the website. Nothing to do on Play.
- App settings changes: edit `android/twa-manifest.json`, run the workflow, upload the new `.aab`.
- Play requires apps to target a recent Android version each year. When it warns about this, update
  `BUBBLEWRAP_VERSION` (and the build-tools and platform versions it needs) in the workflow and rebuild.
