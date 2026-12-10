#!/bin/sh
# Safari(iPhone/iPad/Mac)版の Xcode プロジェクトを作る(macOS + Xcode が必要)。生成物は safari/ (git 管理外)。
# 例: sh scripts/safari.sh  → Xcode で safari/WebHabitat/WebHabitat.xcodeproj を開き、iOS シミュレーターで実行
# App Store 配布には Apple Developer Program(年額)の登録と署名が必要。
set -e
cd "$(dirname "$0")/.."
node scripts/build.mjs
xcrun safari-web-extension-converter extension --project-location safari --app-name WebHabitat \
  --bundle-identifier "${BUNDLE_ID:-com.webhabitat.app}" --swift --copy-resources --no-open --no-prompt --force
echo "作成: safari/WebHabitat"
