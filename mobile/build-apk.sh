#!/bin/sh
# Builds the Android client APK inside Docker, with nothing installed on the host.
# Usage: ./mobile/build-apk.sh
# Output: mobile/app/build/outputs/apk/release/app-release.apk
set -e

IMAGE=ghcr.io/cirruslabs/flutter:stable   # ships the Android SDK 36 and JDK 21
cd "$(dirname "$0")"

docker run --rm \
    -v "$PWD":/work \
    -v area-mobile-gradle:/root/.gradle \
    -w /work "$IMAGE" sh -c \
    "./gradlew --no-daemon assembleRelease; status=\$?; chown -R $(id -u):$(id -g) /work; exit \$status"

ls -la app/build/outputs/apk/release/app-release.apk
