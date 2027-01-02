#!/usr/bin/env bash
# 把站点同步到任意静态目录（发布用）。
#
# 用法: scripts/deploy-static.sh [目标目录]
#   默认目标: ./dist
#
# 之后把 dist/ 交给你的静态托管即可：
#   - GitHub Pages: 推到 gh-pages 分支或用 Actions 部署
#   - Netlify / Vercel: 指向 dist/ 作为 publish directory
#   - Nginx / 对象存储: rsync 过去
#
# 站点是纯静态的：没有构建步骤、没有后端、没有数据库。
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="${1:-./dist}"

rm -rf "$DEST"
mkdir -p "$DEST"
cp index.html viewer.html styles.css catalog.css favicon.ico "$DEST/"
cp -r src vendor assets "$DEST/"

echo "synced -> $DEST"
du -sh "$DEST"
