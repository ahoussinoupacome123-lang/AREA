#!/bin/sh
# Builds the three mobile PoC APKs inside Docker, with nothing installed on the host.
# Usage: ./mobile/poc/build-apks.sh [kotlin-compose|flutter|react-native]...
# Output: mobile/poc/apks/<toolkit>.apk
set -e

IMAGE=ghcr.io/cirruslabs/flutter:stable
NODE_VERSION=22.12.0
cd "$(dirname "$0")"
mkdir -p apks

run() {
    docker run --rm \
        -v "$PWD":/work \
        -v area-poc-gradle:/root/.gradle \
        -v area-poc-npm:/root/.npm \
        -v area-poc-pub:/root/.pub-cache \
        -w "/work/$1" "$IMAGE" sh -c "$2; status=\$?; chown -R $(id -u):$(id -g) /work; exit \$status"
}

build_kotlin() {
    run kotlin-compose "./gradlew --no-daemon assembleRelease \
        && cp app/build/outputs/apk/release/app-release.apk ../apks/kotlin-compose.apk"
}

build_flutter() {
    run flutter "flutter pub get && flutter build apk --release \
        && cp build/app/outputs/flutter-apk/app-release.apk ../apks/flutter.apk"
}

build_react_native() {
    run react-native "curl -fsSL https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-x64.tar.xz \
            | tar -xJ -C /opt && export PATH=/opt/node-v$NODE_VERSION-linux-x64/bin:\$PATH \
        && npm ci && cd android && ./gradlew --no-daemon assembleRelease \
        && cp app/build/outputs/apk/release/app-release.apk ../../apks/react-native.apk"
}

for target in "${@:-kotlin-compose flutter react-native}"; do
    for t in $target; do
        echo "== $t"
        case "$t" in
            kotlin-compose) build_kotlin ;;
            flutter) build_flutter ;;
            react-native) build_react_native ;;
            *) echo "unknown target: $t" >&2; exit 1 ;;
        esac
    done
done
ls -la apks
