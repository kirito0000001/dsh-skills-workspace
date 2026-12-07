# DSH Skills Workspace

几个 DeepSeek Harness（DSH）技能的工作副本 —— 平时用来迭代技能本身，改坏了从这里恢复：

**`zhihu` → `wiki-collect-v2` → `wiki-write`**（旧版 `wiki-collect` 已归档到 `archive/`）：先查别人走过的路，再把一手材料读成能引用的账本，最后写成别人看得懂的成稿。

本仓库采用 [MIT 许可证](./LICENSE)，文档与脚本均可自由使用、修改、再分发。

---

## 技能一览

| 技能 | 做什么 | 典型触发 |
| --- | --- | --- |
| **`zhihu`** | 动手前先查别人走过的路。固定流程：多轮检索建候选清单 → 统一研读知乎/CSDN/GitHub/官方文档 → 自己实跑验证。 | 「开始做」「动手」「查一下原因」「调研一下」 |
| **`wiki-collect-v2`** | 把一手材料读成《素材账本》：定位、状态、证据、冲突、缺口；先排功能清单与目录规划，再按节点采集。 | 「先采集素材」「给我建素材账本」「整理成能引用的」 |
| `wiki-collect`（已过期） | 旧版采集技能，被 `wiki-collect-v2` 取代；只作历史参考，已移到 `archive/`，不再加载。 | — |
| **`wiki-write`** | 把《素材账本》写成成稿：README、技术文章、**功能文档**（多页文档集）、学习路径、设定集条目、剧本、小说。负责重构、成文与验收。 | 「帮我写一篇」「写个 README」「这段读起来不清楚」「帮我改稿」 |

三者是流水线关系：**检索**归 `zhihu`，**采集**归 `wiki-collect-v2`，**成文**归 `wiki-write`。各守一段，不互相越界。

---

## 目录结构

```
.
├── zhihu/
│   └── SKILL.md                        # 检索与验证流程（单文件技能）
├── wiki-collect-v2/
│   ├── SKILL.md                        # 作业单：5 步流程 + 插件 profile + 红线
│   ├── templates/                      # 选题卡、账本、功能清单、目录规划、派单队列…
│   ├── profiles/                       # 虚构类、旧稿与数据
│   ├── check.mjs                       # 机检：结构、枚举、定位回扫、目录/功能覆盖
│   └── CHANGELOG.md                    # 版本与实测依据
├── archive/
│   └── wiki-collect/                   # 旧版，已过期；不参与加载
└── wiki-write/
    ├── SKILL.md
    ├── references/
    │   ├── 文体-README.md               # 六种文体的骨架与验收差异
    │   ├── 文体-技术文章.md
    │   ├── 文体-设定集.md
    │   ├── 文体-剧本.md
    │   ├── 文体-小说.md
    │   ├── 文体-学习路径.md
    │   ├── 重构.md                      # 定读者与主线、去耦合、拆篇
    │   ├── 验收.md                      # 零上下文复述测试
    │   ├── 词表-中文.md                 # 用词与标点约定
    │   └── 规则契约.md                  # 由规则表机械生成的索引
    └── tools/
        ├── check.mjs                    # 成稿机检（文体结构、角标、禁用句式）
        ├── publish.mjs                  # 生成/校验发布版（发布不变式）
        └── gen-contract.mjs             # 从 references/ 抽规则表重建 规则契约.md
```

---

## 使用方式

DSH 的技能加载器只认 `<skills>/<技能名>/SKILL.md` 这一种路径（恰好两段），并且技能目录内只收 `.md` 文件。所以整个目录是这样落地的：

```bash
git clone https://github.com/kirito0000001/dsh-skills-workspace.git
# 然后把 zhihu/、wiki-collect-v2/、wiki-write/ 三个目录放进你的 DSH skills 目录
# archive/ 不要放进去
```

`.gitignore` 与 `.git/` 放在技能根下不会被当成技能，也不影响加载。

### 依赖

参考文档零依赖；`tools/` 下的脚本需要 **Node.js**（脚本本身零第三方依赖）：

```bash
# wiki-collect-v2：机检账本 + 定位回扫
node wiki-collect-v2/check.mjs <专题目录> --profile plugin --src <项目根> --stats

# wiki-write：生成发布版、校验发布不变式（两文件必须逐字节相同）
node wiki-write/tools/publish.mjs --draft 04_草稿.md
node wiki-write/tools/publish.mjs --verify 04_草稿.md 06_发布版.md

# wiki-write：角标回指（草稿里每个 〔Qx-nn〕 都要在账本里有行）
node wiki-write/tools/check.mjs --draft 04_草稿.md --ledger 01_素材账本.md

# wiki-write：成稿级检查（功能文档：--genre plugin --page reference|howto|tutorial|explanation|overview）
node wiki-write/tools/check.mjs --file 06_发布版.md --genre readme|wiki|tech|plugin

# wiki-write：专题级（日常档；改进档加 --tier improved）
node wiki-write/tools/check.mjs --topic <专题目录> --tier daily

# wiki-write：已实现哪些规则
node wiki-write/tools/check.mjs --list

# wiki-write：规则契约重建（改了规则表之后跑）
node wiki-write/tools/gen-contract.mjs <草稿目录>
```

---

## 说明

- `wiki-collect-v2` 不分档：默认只做采集，交付账本、功能清单与目录规划；技能反馈只在试跑期按模板记录。
- 仓库内容以中文写成，规则条文带编号（如 `COL-C25`、`WVR-17`、`WRT-TA-C01`），跨多个文件互相引用；改动规则表后建议跑一遍 `gen-contract.mjs` 与 `check.mjs`。
- 这是一份仍在迭代中的工作副本，条文会随实战修订；不保证与任何发布版本一致。

## 许可证

[MIT](./LICENSE) © 2026 晓桀
