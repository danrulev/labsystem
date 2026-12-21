#!/usr/bin/env bash
# Сборка проекта для всех платформ. Бинарники → protocols/build/
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/protocols"
FRONTEND_DIR="$ROOT_DIR/frontend-react"
BUILD_DIR="$BACKEND_DIR/build"

mkdir -p "$BUILD_DIR"

echo "📦 Сборка React..."
(
  cd "$FRONTEND_DIR"
  if [ ! -d node_modules ]; then
    npm install
  fi
  npm run build
)
echo "✅ React собран: $FRONTEND_DIR/dist"

# Копируем dist в backend/frontend-react/dist (если используется embed)
if [ -d "$BACKEND_DIR/frontend-react" ]; then
  rm -rf "$BACKEND_DIR/frontend-react/dist"
  cp -r "$FRONTEND_DIR/dist" "$BACKEND_DIR/frontend-react/dist"
  echo "✅ dist скопирован в backend для embed"
fi

echo ""
echo "🔨 Сборка Go-бинарников..."

build() {
  local goos="$1"
  local goarch="$2"
  local output="$3"
  echo "  → $goos/$goarch → $output"
  (
    cd "$BACKEND_DIR"
    GOOS="$goos" GOARCH="$goarch" CGO_ENABLED=0 \
      go build -ldflags="-s -w" -o "$BUILD_DIR/$output" ./cmd/...
  )
}

build linux   amd64 labsystem-linux-amd64
build darwin  amd64 labsystem-darwin-amd64
build darwin  arm64 labsystem-darwin-arm64
build windows amd64 labsystem-windows-amd64.exe

echo ""
echo "✅ Готово. Бинарники в: $BUILD_DIR"
ls -la "$BUILD_DIR"