#!/usr/bin/env bash
set -u
SK=$(cd "$(dirname "$0")" && pwd)
cd "$SK" || exit 1

echo "=== 1) 未填模板（应报错但不崩） ==="
T1=$(mktemp -d)
cp templates/*.md "$T1"/
node check.mjs "$T1" --profile plugin > "$T1/out.txt" 2>&1
echo "[exit=$?]"
head -8 "$T1/out.txt"
tail -1 "$T1/out.txt"
rm -rf "$T1"

echo "=== 2) 填好的插件专题（应 0 major） ==="
T2=$(mktemp -d)
mkdir -p "$T2/_src/示例"
cat > "$T2/00_选题卡.md" <<'EOF'
# 选题卡 · dsh-free-search 文档

## 1 读者
第一次装 DSH 插件的开发者

## 2 用途
写插件介绍文档，读者照着能装、能配、能用

## 3 要回答的问题
Q1 · 怎么装
Q2 · 有哪些引擎、怎么选
Q3 · 报错怎么办

## 4 不写什么
内部实现细节、源码架构

## 5 文体
插件文档
EOF
cat > "$T2/01_素材账本.md" <<'EOF'
# 素材账本 · dsh-free-search 文档

## 源表
| 源表名 | 实际位置 | 主键口径 |
| --- | --- | --- |
| repo | profiles/desktop/node_modules/dsh-free-search | 文件:行 |

## Q1 · 怎么装

| ID | 断言 | 定位 | 状态 | 证据 | 矛盾 | 变更 |
| --- | --- | --- | --- | --- | --- | --- |
| Q1-01 | 插件 ID 是 web-search-free | repo:profile/cordis.patch.yml:142 | 一手已核 | `- id: web-search-free` | — | — |

## Q2 · 有哪些引擎、怎么选

| ID | 断言 | 定位 | 状态 | 证据 | 矛盾 | 变更 |
| --- | --- | --- | --- | --- | --- | --- |
| Q2-01 | 默认回退链共 11 个引擎 | repo:lib/engine_meta.js:229 | 一手已核 | `DEFAULT_CHAIN_ENABLED = [exa, tavily, ...]` | — | — |
| Q2-02 | 知乎引擎需要 ZHIHU_API_KEY | repo:lib/index.js:2193 | 一手已核 | `throw new EngineSkip("Zhihu requires ZHIHU_API_KEY")` | — | — |

## Q3 · 报错怎么办

| ID | 断言 | 定位 | 状态 | 证据 | 矛盾 | 变更 |
| --- | --- | --- | --- | --- | --- | --- |
| Q3-01 | 失败信息以 fs-quality-fetch 开头 | repo:lib/fetch_provider.js:1 | 自测 | 实测输出 `Error: fs-quality-fetch: could not fetch ...` | — | — |
EOF
cat > "$T2/02_能力矩阵.md" <<'EOF'
# 能力矩阵 · dsh-free-search · v0.9.99（2026-12-07）

| 能力 | 用户怎么说 | 入口 | 实现定位 | 限制 | 状态 |
| --- | --- | --- | --- | --- | --- |
| 网页搜索 | 「搜一下」 | tool:web_search | lib/index.js:3856 | 默认只跑免 key 引擎 | 一手已核 |
| 知乎站内 | 「搜知乎」 | config:zhihuApiKey | lib/index.js:2002 | 需 ZHIHU_API_KEY | 一手已核 |
| 抓取网页 | 「打开这个链接」 | tool:web_fetch | lib/fetch_provider.js:1 | PDF 不直抓 | 一手已核 |

## 不覆盖
| 能力 | 为什么不写 | 检索式 |
| --- | --- | --- |
| 登录态搜索 | 无浏览器登录能力 | 搜 "cookie" 无实现 |
EOF
cat > "$T2/03_变更与缺口.md" <<'EOF'
# 变更与缺口 · dsh-free-search 文档

## 未决
无

## 缺口

### 缺口-二手
无

### 缺口-没查到
- 官方文档没有写额度上限，检索式：site:deepseek.com free search quota

### 缺口-冲突
无

## 变更
- 2026-12-07 · Q2-01 · 初建 · —
EOF
mkdir -p "$T2/_src/示例"
printf '$ node check.mjs --selftest\nselftest: OK (5 assertions, 3 fixtures)\n' > "$T2/_src/示例/check.txt"
node check.mjs "$T2" --profile plugin --expect-entries 4
echo "[exit=$?]"
rm -rf "$T2"

echo "=== 3) --docs 引用核对 ==="
T3=$(mktemp -d)
mkdir -p "$T3/docs"
echo '{}' > "$T3/docs/package.json"
cat > "$T3/00_选题卡.md" <<'EOF'
# 选题卡 · 引用测试

## 1 读者
开发者

## 2 用途
写文档

## 3 要回答的问题
Q1 · 装法

## 4 不写什么
实现

## 5 文体
README
EOF
cat > "$T3/01_素材账本.md" <<'EOF'
# 素材账本 · 引用测试

## 源表
| 源表名 | 实际位置 | 主键口径 |
| --- | --- | --- |
| repo | docs | 文件:行 |

## Q1 · 装法

| ID | 断言 | 定位 | 状态 | 证据 | 矛盾 | 变更 |
| --- | --- | --- | --- | --- | --- | --- |
| Q1-01 | 入口在 package.json | repo:package.json:1 | 一手已核 | `{}` | — | — |
| Q1-02 | 另一个文件存在 | repo:missing.js:3 | 一手已核 | `x` | — | — |
EOF
cat > "$T3/03_变更与缺口.md" <<'EOF'
# 变更与缺口 · 引用测试

## 未决
无

## 缺口

### 缺口-二手
无

### 缺口-没查到
无

### 缺口-冲突
无
EOF
node check.mjs "$T3" --docs "$T3/docs"
echo "[exit=$?]"
rm -rf "$T3"