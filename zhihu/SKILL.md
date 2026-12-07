---
name: zhihu
description: 动手前先查别人走过的路。固定流程：先多轮检索并建立候选清单，再统一研读知乎/CSDN/GitHub/官方文档，最后自己验证（实跑一次 / 一手原文 / 官方页自验）。适用于实现新功能、改不熟悉的第三方插件、验证机制是否生效、排查说不清的故障、技术选型与规范调研，尤其是引擎、构建、打包、热更新这类黑盒；写「资料搜集 / 方案对比」类文档时同样适用。用户说「开始做 / 动手 / 验证 / 查一下原因 / 研究一下 / 调研一下 / 先搜集资料」时触发。
---

# 检索先行

动手前先查别人走过的路：不重复造轮子，不踩别人踩过的坑。

## 触发条件

- 实现新功能，或改不熟悉的第三方插件
- 验证一个机制到底生不生效
- 排查说不清原因的故障
- 技术选型、规范调研，或要写「资料搜集 / 方案对比」类文档
- 涉及引擎、构建、打包、热更新这类黑盒

判断标准：这件事**别人大概率做过**，就先查。

两类任务侧重不同：代码黑盒类防重造轮子、防踩坑；调研类要先摸清方案总量，防「只读前三条就开写」。

## 流程

检索（只发现）→ 研读（统一读）→ 验证（自己跑）。

### 阶段 1 · 检索

目标：铺开关键词、建立候选清单。不要顺着第一篇文章或第一个仓库往下深挖。

**查询角度**（一次并行 5–8 条，每条换一个角度，不要换同义词重发）：

| # | 角度 | 怎么写 |
| --- | --- | --- |
| 1 | 中文原词 | 原词 + 同义词 |
| 2 | 站内实践 | `site:zhihu.com <关键词>`，显式 engines |
| 3 | 英文术语 | 英文同义词 + 领域词 |
| 4 | 官方一手 | `<产品> official docs`、`site:<官方域名>` |
| 5 | 标准法规 | 标准号、法规名（版本年必须核） |
| 6 | 机制报错 | 报错原文 + 机制名 + 版本号 |
| 7 | 同类仓库 | GitHub 仓库 / 插件 / 模板 |
| 8 | 工具链 | 相关 CLI / linter / 脚手架 |
| 9 | 反例与坑 | `<方案> 坑 / 失败 / 不生效 / 常见错误` |
| 10 | 时效 | 加年份，或用 `timeRange` |
| 11 | 方案对比 | `A vs B`、`<领域> 选型` |
| 12 | 缺口自查 | 把命中标题里的新词回灌再搜 |

**查询词要带机制专名**（Luban、Cargo、Pak Mount、Live Coding、Stat Block），抽象词（一致性、连续性）命中率差。

**候选清单**（阶段 1 唯一产物）：

| 来源 | 一手/二手 | 标题/仓库 | 链接 | 对应哪条线索 | 可抓性 | 优先级 |
| --- | --- | --- | --- | --- | --- | --- |
| 知乎 / CSDN / GitHub / 官方文档 / 标准 | ... | ... | ... | ... | 直抓 / 需换源 / 付费登录 | 高 / 中 / 低 |

**信源红线**：SEO 农场、工具推广页（降重 / 代写 / AI 检测）、无署名转载、纯营销页，只当线索，不进结论。搜「AI 味 / 写作规范」这类词时尤其容易被它们淹没。

**完成条件**：已覆盖问题、报错、机制、版本等角度；新增查询只返回重复项或无关项；候选清单已列出主要文章、仓库和官方来源。此时仍停在检索阶段，尚未精读。

#### 工具

| 工具 | 用途 | 关键用法 |
| --- | --- | --- |
| `free_search_test` | 引擎体检 | 不传 engines；可用性会随时间和额度变化 |
| `web_search` | 一般检索 | 单发，自动兜底 |
| `advanced_search` | 指定引擎 / 时间窗 | `engine=...`、`timeRange=day/week/month/year/3d/2mo` |
| `multi_search` | 多引擎并发、站内检索 | 站内**必须**显式 `engines=` |
| `research` | 一次拿多篇全文 + 证据分级 | `depth=2~3` |
| `cache_search` | 查已抓过的页面 | 别重复抓 |
| `domain_search` | 垂直源直查 | 包 / 论文 / CVE / 财报 / 法律 / 标准 |
| `platform_search` | 平台站内 | github / reddit / hn / v2ex / bilibili / stackoverflow / wikipedia / npm / youtube / vimeo / juejin / douban / qiita / x |
| `video_search` | 视频检索 | — |
| `web_fetch` | 抓单页 | 直连 → 浏览器渲染 → exa → firecrawl |
| `ops_bash` | curl / git / 脚本 | 见 GitHub 与抓取两节 |

**站内检索模板**：

```text
multi_search(engines=["tavily","exa","firecrawl"], query="site:zhihu.com <关键词>", maxResults=8)
```

- `tavily` / `exa` / `firecrawl` 认 `site:`；`parallel` / `keenable` / `anysearch` 不认，会把站内查询污染成全网。
- 被多个引擎同时命中的结果（`[seen in: ...]`）优先读，但它只代表覆盖面广，不代表结论正确。
- `zhihu_global` / `zhihu_site` 是知乎数据开放平台 MCP 引擎（需 `ZHIHU_API_KEY`，在 Settings → Plugins → Free Search 配置）。有 key 时优先：站内检索直出中文，`zhihu_global` 支持时间过滤；官方有每日免费额度。
- 英文查询必须显式写 engine（`exa` / `tavily`），默认路由可能落到 bing。
- `web_search` 带 `site:` 时，若兜底到 bing 会被污染；站内检索仍走 `multi_search`。

**按需求选源**：

| 想要 | 用 |
| --- | --- |
| 中文实践笔记 | `zhihu_global`（有 key）/ `multi_search` 站内 / tavily、exa |
| 英文一手资料 | exa、tavily（摘要最厚） |
| 官方文档 / 标准原文 | `web_fetch` 直抓官方页，或 `site:<官方域名>` |
| 仓库 / 代码 / 模板 | `platform_search(github)` 短词；长查询走 GitHub API |
| 论文 / 标准 / 预印本 | `domain_search`：arxiv、openalex、crossref、s2、pubmed、dblp |
| 版本 / 漏洞 / 发布 | `domain_search`：endoflife、nvd、osv、github_releases |
| 论坛讨论 | `platform_search`：reddit、hn、v2ex |
| 多源证据包 | `research` |

引擎特长：exa 摘要厚、常带整段原文；tavily 站内最准但有每日额度；firecrawl 反爬站和 PDF 强、Markdown 干净；parallel 一般检索；anysearch / keenable 中文宽查询备用；bing 中文市场但忽略 `site:`；deepseek-official 召回广但只有标题（需 key）；you / ddg / searxng 常受限。

### 阶段 2 · 研读

按候选清单的相关性批量读，不按搜索顺序随读随停。先读决定骨架的 5–8 篇：一份官方一手 + 一份规范/标准 + 一份同类实现 + 一份踩坑笔记。

每篇只提四类信息：

- 可复用的实现、模板、脚手架
- 明确的坑、限制、前置条件
- 与其他来源冲突的结论
- 需要自己验证的点

剩余候选不再产生新线索时结束。

### 阶段 3 · 验证

知乎、CSDN、GitHub 都是线索，不是结论。拿到线索必须自己验。

| 任务类型 | 验证手段 |
| --- | --- |
| 代码 / 机制 / 打包 | 真跑一次，读直接结果 |
| 规范 / 文档 / 选型 | 一手原文 + 链接可达性（GET）+ 版本核实 |
| 数据 / 结论 | 自己复算，别信转述 |
| 环境 / 版本差异 | 可复现命令 + 时间戳 |

链接自验用 GET 看**状态码 + 正文长度**；正文 < 2 KB 或命中空壳文案即判无效。HEAD 不可靠，别用。

## 三条来源

### 一、知乎

直链 `zhuanlan.zhihu.com/p/<id>`、`www.zhihu.com/question/<id>` 一律 403。

**拿全文走国际版路由**：

```text
https://www.zhihu.com/en/article/<文章id>
https://www.zhihu.com/en/answer/<回答id>
```

id 从原链接末尾抠：`/p/382888420` → `382888420`；`/answer/2336616978` → `2336616978`。

⚠️ `/en/` 是机器翻译的英文版：能判断内容、结构、技巧，**不能当中文原文引用**。要原话就换非知乎来源，或标注「取自知乎国际版机译」。`?language=zh` 无效。

**判空**（HTTP 200 也可能是空壳，三条一起看）：

1. 最终 URL 含 `/tardis/error` 或 `/404`
2. 正文 < 2 KB
3. 出现「没有知识存在的荒原」/「knowledge desert」

抓不到时按阶梯退：`/en/` → exa 厚摘要（用文章标题当查询词）→ 换非知乎来源。`/tardis/` 系列已失效，不要试。

### 二、GitHub

先查现成实现，能改别人的就别自己写。

短关键词走原生工具（2–4 个词，长查询常 0 结果）：

```text
platform_search(platform="github", query="unreal chunk pak")
```

查询式走 API：

```bash
Q='unreal chunk pak in:name,description'
curl -s -H "User-Agent: Mozilla/5.0" -H "Accept: application/vnd.github+json" \
  --get --data-urlencode "q=$Q" \
  --data-urlencode "sort=stars" --data-urlencode "per_page=5" \
  "https://api.github.com/search/repositories" \
| python -c "import json,sys;d=json.load(sys.stdin);print('total:',d.get('total_count'));[print(i['full_name'],i['stargazers_count'],(i.get('description') or '')[:100]) for i in d.get('items',[])]"
```

- 查询式**必须**带 `in:name,description`，否则常 `total_count=0`。
- `per_page` 取 5–6 并截断 description，避免超长字段淹没输出。
- 未认证限流不稳定：每轮 ≤4 条、间隔 10s+；403 后等分钟级再试。
- 重点看配套的模板、脚手架、示例工程。

### 三、非知乎中文来源

CSDN 认作者不认站：用作者专栏或首发链接，站内搜索搬运和洗稿多。博客园、掘金、InfoQ、V2EX、indienova 都能直抓。独立博客往往优于知乎：排版干净、能直抓、作者常就是插件作者本人。

UE 相关常看 `ue5wiki.com`、`imzlp.com`（HotPatcher 作者）。

## 抓取

`web_fetch` 的链路是：直连 → 系统浏览器渲染 → exa → firecrawl。JS 站和部分反爬站能抓，但不保证。

- **失败 ≠ 页面不存在**：先换源，或 `ops_bash` + curl 再试。
- PDF 不能直抓：`curl -o x.pdf` 落盘，再 `python -m pip install pypdf` 抽文本。
- 图片：`curl -o x.png` 落盘后 `read_image` 直接看。
- Cloudflare 站（fandom、wiki.gg、worldanvil、萌娘百科等）通常拿不到正文，换镜像或只取摘要。
- 搜索结果给的链接可能是错的 slug：拉站点 `sitemap.xml`，用正则筛标题关键词再试。

## 产出

结论写进当期文档，带出处：

```text
> 出处：<标题>（<URL>）
> 原文："……"
> 我们的验证：<用自己的数据验了什么，结论成立/不成立>
```

只写「查到了什么」不够，要写「用我们自己的数据验证后成立/不成立」。

| 产物 | 位置 |
| --- | --- |
| 阶段 1 候选清单 | `<专题目录>\00_资料搜集清单.md`，含检索角度、候选、空白项 |
| 阶段 2/3 结论 | 当期设计文档，逐条带 出处 / 原文 / 我们的验证 |

## 红线

1. 查得到就别自己造，尤其是别人已开源的模板 / Mod。
2. 摘要不等于结论，别人说的要自己验一遍。
3. 间接证据不算结论：「字段写对了」「别人调了同一个 API」都不等于结果正确，必须跑一次拿直接结果。
4. 结论要能复现：命令、路径、时间戳，别写「我试过了」。
5. 验证顺序：写 → 跑 → 读结果，同一条时间线；别拿历史产物跟新改动交叉比对。
6. 信源分账：SEO 农场、推广页、无署名转载不是证据；官方页 / 标准原文 / 法律文本才算。链接能打开也不等于内容已读。
