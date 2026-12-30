#!/usr/bin/env bash
# 把站点同步进 hancic-nginx 镜像的静态目录（发布流水线第一步）。
#
# 用法: scripts/deploy-static.sh [目标目录]
#   默认目标: ../hancic-nginx/static/tg
# 之后: cd ../hancic-nginx && git add -A && git commit && git tag vX.Y.Z && git push origin main vX.Y.Z
#       （tag 触发 CI 构建镜像 → app-deploy 部署到 bj/usa）
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="${1:-../hancic-nginx/static/tg}"

rm -rf "$DEST"
mkdir -p "$DEST"
cp index.html viewer.html styles.css catalog.css favicon.ico "$DEST/"
cp -r src vendor assets "$DEST/"

echo "synced -> $DEST"
du -sh "$DEST"
