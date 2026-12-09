# M5 — Android skeleton with a configurable server address

- **Owner:** Murchid
- **Done when:** the APK installs and pings the server
- **Date verified:** 2026-12-09

## What was built

`mobile/` holds the Android client itself, separate from the throw-away
comparison PoCs in `mobile/poc/`.

- The server address is **typed by the user**, validated (anything that is not
  an absolute `http://` or `https://` URL is refused), persisted between
  launches, and tested against `GET /ping`.
- `AreaApi` is the single place the client talks to the server, with bounded
  timeouts so a wrong address fails fast instead of freezing the screen. The
  rest of the endpoints arrive with the OpenAPI contract (M8).
- **Two languages ship from the first commit** (`values/` and `values-fr/`), so
  F6 is not a retrofit.
- The screen is laid out for the WCAG AA audit (F7): a visible label on the
  field rather than a placeholder standing in for one, a polite live region so
  a screen reader announces the result, and a scrolling screen so a large font
  size never traps content.

## How to build it

```sh
./mobile/build-apk.sh      # builds inside Docker, nothing installed on the host
# -> mobile/app/build/outputs/apk/release/app-release.apk   (6.5 MB)
```

## Evidence

![The AREA client reporting the server as reachable, on an Android phone](evidence/m5-server-reachable-on-device.jpg)

Installed on an Android phone, pointed at the FastAPI spike running on a
laptop on the same Wi-Fi (`http://10.50.13.144:8080`), the client reports
**"Serveur joignable"**.

Two things that screenshot proves at once:

1. **The acceptance criterion:** the APK installs, and it reaches a server
   whose address was unknown until the user typed it.
2. **The two-language requirement, on a real device.** The interface is in
   French because the phone's locale is French. No code chooses it; the
   resource qualifier does. The same build shows English on an English phone.

## What this does not prove

The client talks to the spike, not to the real application server, which does
not exist yet (M1 is not delivered). Everything after this — login (M15),
listing workflows (M24) — waits on the OpenAPI contract.
