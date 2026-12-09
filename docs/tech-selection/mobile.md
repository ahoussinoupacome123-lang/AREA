# Mobile technology selection

- **Owner:** Murchid
- **Date:** 2026-12-01
- **Practical evidence:** three PoCs in [`mobile/poc/`](../../mobile/poc/), each a
  screen that calls `GET /ping` on a server address typed by the user, each
  built to an installable APK inside Docker by
  [`mobile/poc/build-apks.sh`](../../mobile/poc/build-apks.sh)

> A comparison copied from a blog is not evidence. Only what we ran ourselves is.

## 1. What we actually need

The Android client **consumes and monitors** workflows. It lists them, enables
and disables them, and shows what they did. **Building workflows is out of
scope**: the builder is web only.

| Requirement | Why it matters here |
| ----------- | ------------------- |
| Targets Android | Required. iOS is allowed but is a bonus side quest, not scope |
| The user can configure the **server's network address** | Explicitly required by the subject |
| Produces an **installable APK** from the delivered stack | The documentation must state the command and the resulting artifact |
| Meets **WCAG AA** | An accessibility audit report is committed at the final milestone |
| Usable in **at least two languages** | Across the whole main flow, from registration to creating an AREA |
| Reads the catalogue from the discovery endpoint | Never hard-coded |
| Holds no business logic | Rules belong to the application server |
| Feature parity with the web client | Quotas are counted on the **less complete** client |

## 2. Candidates considered

| Candidate | Version | Who tried it | Where the evidence is |
| --------- | ------- | ------------ | --------------------- |
| Native Android: Kotlin + Jetpack Compose | Kotlin 2.3.20, AGP 9.0.1, Compose BOM 2024.12.01 | Murchid | [`mobile/poc/kotlin-compose/`](../../mobile/poc/kotlin-compose/) |
| Flutter | Flutter 3.44.0 | Murchid | [`mobile/poc/flutter/`](../../mobile/poc/flutter/) |
| React Native | React Native 0.88.1, React 19.3 | Murchid | [`mobile/poc/react-native/`](../../mobile/poc/react-native/) |

All three implement the same screen: a text field for the server address, a
**Ping** button, and the response shown in a live region so a screen reader
announces it. All three were built in the same Docker image
(`ghcr.io/cirruslabs/flutter:stable`, which ships the Android SDK 36 and JDK 21),
with nothing installed on the host.

## 3. Criteria

| Criterion | Weight | Why this criterion |
| --------- | ------ | ------------------ |
| Time to a running APK | 2 | Four weeks to the MVP; a slow build loop slows every change |
| Accessibility support | 3 | WCAG AA is required and audited on both clients |
| Internationalisation support | 2 | Two languages on the whole main flow |
| Build reproducibility inside the delivered stack | 3 | The subject requires the APK to come out of Docker Compose |
| Team familiarity, and what we want to learn | 2 | Nobody in the team has shipped any of the three; the team knows JS/TS |
| Security | 3 | The app holds a session and goes through an OIDC/OAuth2 redirect |

Weights: 3 = could sink a milestone on its own, 2 = costs us time, 1 = nice to have.

## 4. Comparison

Measured on the PoCs:

| Measure | Kotlin + Compose | Flutter | React Native |
| ------- | ---------------- | ------- | ------------ |
| Lines written for the screen | 71 | 62 | 46 |
| Release APK size | **6.5 MB** | 47 MB | 55 MB |
| Third-party packages pulled in | AndroidX / Compose only | 27 pub packages + engine | **859 npm packages** |
| First build, cold caches | 786 s (downloads Gradle 9 and AGP) | 332 s | 771 s (downloads Node, npm, Gradle) |
| Rebuild, warm Gradle cache | 96 s | n/a | n/a |
| Toolchains needed | JDK + Android SDK | Flutter SDK + JDK + Android SDK | Node + JDK + Android SDK |
| Two languages | Built in (`values-fr/strings.xml`, done in the PoC) | Official `flutter_localizations` + ARB files | Third-party library (i18next or react-intl) |
| Accessibility | Native semantics, TalkBack | Own semantics tree, mapped to TalkBack | Native views, `accessibility*` props |

The build times are single runs on one laptop; they show an order of magnitude,
not a benchmark.

Scores from 1 to 5:

| Criterion | Weight | Kotlin + Compose | Flutter | React Native |
| --------- | ------ | ---------------- | ------- | ------------ |
| Time to a running APK | 2 | 4 | 4 | 2 |
| Accessibility support | 3 | 5 | 4 | 4 |
| Internationalisation support | 2 | 5 | 4 | 3 |
| Build reproducibility | 3 | 4 | 4 | 3 |
| Team familiarity | 2 | 2 | 2 | 5 |
| Security | 3 | 5 | 4 | 2 |
| **Weighted total (out of 75)** | | **64** | **56** | **47** |

## 5. Security review

| Candidate | Defaults observed | Concern | Mitigation if we pick it |
| --------- | ----------------- | ------- | ------------------------ |
| Kotlin + Compose | Cleartext HTTP blocked; we had to opt in with `usesCleartextTraffic`. We set `allowBackup="false"` ourselves | None found beyond the cleartext choice | Allow cleartext in debug builds only; HTTPS in release |
| Flutter | Cleartext blocked; `INTERNET` permission missing from the release manifest. **`allowBackup` not set, so app data is backed up by default** | A session token saved by the app could leave the phone in a backup | Set `allowBackup="false"`; store tokens with `flutter_secure_storage` |
| React Native | Cleartext allowed in debug only, through a manifest placeholder. `allowBackup="false"`. **The JavaScript bundle ships readable in the APK** (`assets/index.android.bundle`, 1 MB) | 859 npm packages to audit; client code readable by anyone with the APK | `npm audit` in CI; never put a secret in the client (true for all three) |

Points checked on every candidate:

- **Token storage.** Kotlin reaches the Android Keystore directly. Flutter
  (`flutter_secure_storage`) and React Native (`react-native-keychain`) reach it
  through a third-party plugin.
- **Cleartext HTTP.** Blocked by default on all three (Android 9+). A
  configurable server address means we cannot allow-list one host, so the
  decision is: cleartext allowed in debug builds for the LAN demo, HTTPS only in
  release.
- **OAuth2/OIDC redirect.** All three rely on the same underlying library,
  AppAuth (PKCE, system browser through Custom Tabs). Kotlin uses AppAuth-Android
  directly; the others wrap it (`flutter_appauth`, `react-native-app-auth`).
  How the redirect comes back is the subject of Murchid's question in
  [`architecture-questions.md`](../architecture-questions.md).
- **Logs in release.** `Log.d`, `print` and `console.log` all reach logcat in a
  release build unless stripped. Rule for every candidate: never log a token.
- **Dependency weight.** From a handful of Google-maintained libraries (Kotlin)
  to 859 npm packages (React Native).

## 6. What we ran ourselves

```sh
./mobile/poc/build-apks.sh            # builds the three, or name one: kotlin-compose | flutter | react-native
```

```
kotlin-compose exit=0 time=96s    (warm cache; first run 786s)
flutter        exit=0 time=332s
react-native   exit=0 time=771s
-rw-r--r--  47207636  flutter.apk
-rw-r--r--   6478368  kotlin-compose.apk
-rw-r--r--  55475909  react-native.apk
```

The APKs land in `mobile/poc/apks/` (not committed).

### The Kotlin APK run on a real phone

![The Kotlin PoC answering 200 {"status":"ok"} on an Android phone](../../mobile/poc/evidence/kotlin-ping-on-device.jpg)

Installed on an Android phone, pointed at the FastAPI spike running on a
laptop on the same Wi-Fi (`http://192.168.1.138:8080`), and the app answered
`200 {"status":"ok"}`. This exercises the whole requirement at once: an
installable APK, a **server address typed by the user**, and a call to a server
discovered only at runtime.

The screenshot also shows the interface in **French**, picked from the phone's
own locale through `values-fr/strings.xml`, with no code: the two-language
requirement works on a real device, not only in theory.

**A real bug the device found, which the build never would have.** The first
run failed with a connection error: the address field was drawn **behind the
action bar**, so it could not be seen or edited, and the app kept the
emulator-only default `10.0.2.2`. Fixed by dropping the action bar and applying
`safeDrawingPadding()` — on `targetSdk 36` Android draws edge to edge, and an
app that ignores window insets hides its own first input. Worth remembering for
the real client, where the same mistake would hide a login field.

### All three APKs run on a real phone

The three were installed on the same Android phone, on the same Wi-Fi as the
laptop running the FastAPI spike, and pointed at the same address
(`http://10.50.13.144:8080`). Two answered; one refused to leave the phone.

| PoC | Result | Evidence |
| --- | ------ | -------- |
| Kotlin + Compose | `200 {"status":"ok"}` | [kotlin-ping-on-device.jpg](../../mobile/poc/evidence/kotlin-ping-on-device.jpg) |
| Flutter | `200 {"status":"ok"}` | [flutter-ping-on-device.jpg](../../mobile/poc/evidence/flutter-ping-on-device.jpg) |
| React Native | `Error: Network request failed` | [react-native-cleartext-blocked.jpg](../../mobile/poc/evidence/react-native-cleartext-blocked.jpg) |

**Why React Native failed, and why it is a finding rather than a bug of ours.**
We read the built manifests with `aapt2 dump xmltree`:

```
react-native.apk   android:usesCleartextTraffic=false
kotlin-compose.apk android:usesCleartextTraffic=true
flutter.apk        android:usesCleartextTraffic=true
```

We *had* set the placeholder to `true` in the `release` build type of
`android/app/build.gradle`. It was overridden. React Native's own Gradle plugin
pins it, in `AgpConfiguratorUtils.kt`:

```kotlin
getByName("debug").apply   { manifestPlaceholders["usesCleartextTraffic"] = "true"  }
getByName("release").apply { manifestPlaceholders["usesCleartextTraffic"] = "false" }
```

That block runs in `finalizeDsl`, **after** the application's own build file, so
a project setting cannot win against it. Clearing it needs a network security
config instead.

**What this means for AREA.** React Native's release default is the *safer*
one, and we say so. But our server address is typed by the user and will often
be a plain-HTTP host on a LAN, so with React Native the very first screen of
the product fights the framework, in exactly the build the evaluator installs.
Kotlin and Flutter accept one manifest attribute; React Native needs a security
config file and a documented exception. It is one more argument for the
toolkit we chose, found by running the thing rather than by reading about it.

Two problems met on the way, both now fixed in the script:

- The Flutter build failed because `flutter create` had fetched packages into a
  throw-away container; the script now runs `flutter pub get` and keeps the
  package cache in a Docker volume.
- The first version of the script reported success even when a build failed,
  because it returned the exit code of the final `chown`.

## 7. Decision

**We choose: native Android, Kotlin + Jetpack Compose.**

It scored highest on the three criteria that can sink a milestone: security,
accessibility and a reproducible build. It gives the smallest APK and the
smallest dependency tree, and two languages work with no extra library. What we
give up: the team knows JS/TS, not Kotlin, so the first weeks will be slower; no
code or skills are shared with the web client; and the iOS bonus is out of
reach.

## 8. Why we rejected the alternatives

| Rejected | Reason, in one sentence |
| -------- | ----------------------- |
| Flutter | It would make the iOS bonus possible, but for an Android-only scope it adds a second rendering engine (47 MB APK) and plugins for secure storage and login, with backups enabled by default. |
| React Native | It is the closest to the team's JS/TS skills, but 859 npm packages and a readable JS bundle are the largest attack surface of the three, for a client that holds a session. |

## 9. What would make us revisit this

- The team decides to chase the iOS bonus: Flutter becomes the better fit.
- By the MVP (16/12), the Android client lags the web client on features
  because of the Kotlin learning curve: quotas are counted on the less complete
  client, so speed of delivery would outweigh the security margin.
- The web client chooses React and a member other than Murchid has to work on
  mobile: React Native's shared skills would weigh more.
