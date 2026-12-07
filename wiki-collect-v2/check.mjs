#!/usr/bin/env node
/**
 * wiki-collect-v2 检查器（零依赖）
 *
 * 用法:
 *   node check.mjs <专题目录> [--profile plugin|fiction|generic]
 *                            [--docs <被引目录>] [--expect-entries N]
 *   node check.mjs --selftest
 *   node check.mjs --implemented
 *
 * 只做结构与枚举检查：文件在不在、字段齐不齐、状态是否合法、
 * 定位是否可翻回、矛盾是否与未决对齐、能力矩阵与示例是否落档。
 * 有 major 即退出码 1。
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const VERSION = "2.3.4";
const STATUS = ["一手已核", "自测", "二手线索", "待复审", "已推翻"];
const ENTRY_COLS = ["ID", "断言", "定位", "状态", "证据", "矛盾"];
const OPTIONAL_COLS = ["版本", "变更"];
const CAP_COLS = ["能力", "用户怎么说", "入口", "实现定位", "限制", "状态"];
const GAP_KEYS = ["缺口-二手", "缺口-没查到", "缺口-冲突"];
const PREFIX = /^(tool|command|config|event|api|ui)\s*[:：]/i;
const BLANK = new Set(["", "—", "-", "－", "–", "n/a", "N/A", "NA"]);
const RELATIONS = new Set([
  "depends_on", "prerequisite_for", "part_of", "has_part", "example_of", "implemented_by",
  "supersedes", "superseded_by", "contradicts", "source_for", "related_to", "see_also",
  "disjoint_with", "adapted_from", "kin_of", "partner_of", "ally_of", "rival_of",
]);

const RULES = [
  ["WCV-FILE-00", "major", "专题目录不存在或不是目录"],
  ["WCV-FILE-01", "major", "缺少 00_选题卡.md / 01_素材账本.md / 03_变更与缺口.md"],
  ["WCV-FILE-02", "major", "plugin profile 缺少 02_能力矩阵.md"],
  ["WCV-FILE-03", "major", "fiction profile 缺少 02_设定表.md"],
  ["WCV-00-01", "major", "选题卡缺一节（读者 / 用途 / 问题 / 不写 / 文体）"],
  ["WCV-00-02", "major", "选题卡某节没填"],
  ["WCV-01-01", "major", "账本里没有 `## Qn · 问题` 分组"],
  ["WCV-01-02", "major", "Q 分组下没有表格"],
  ["WCV-01-03", "major", "账本表头缺列"],
  ["WCV-01-04", "major", "账本有空行未填"],
  ["WCV-ID-01", "major", "条目 ID 为空"],
  ["WCV-ID-02", "major", "条目 ID 不符合 <组>-<序号>"],
  ["WCV-DUP-01", "major", "条目 ID 重复"],
  ["WCV-CLAIM-01", "major", "断言过短或为空"],
  ["WCV-LOC-01", "major", "定位为空"],
  ["WCV-LOC-02", "major", "定位不是 文件:行 / 章节 / 时间戳 / 符号"],
  ["WCV-LOC-03", "advisory", "定位引用的源表未登记，无法核对"],
  ["WCV-LOC-04", "major", "定位文件不存在"],
  ["WCV-LOC-05", "advisory", "行号段无法解析"],
  ["WCV-LOC-06", "major", "行号越界"],
  ["WCV-EVID-02", "advisory", "证据未在定位行段内命中"],
  ["WCV-STATUS-01", "major", "状态不在五值内"],
  ["WCV-EVID-01", "major", "证据为空"],
  ["WCV-CONFLICT-01", "major", "矛盾列只能填「有」或「—」"],
  ["WCV-CONFLICT-02", "major", "标了「矛盾=有」但 03 未决清单没有对应条目"],
  ["WCV-CONFLICT-03", "advisory", "未决条目没有引用断言 ID"],
  ["WCV-CONFLICT-04", "advisory", "未决清单引用了账本里不存在的断言 ID"],
  ["WCV-SRC-01", "advisory", "缺少源表登记"],
  ["WCV-GAP-01", "major", "缺缺口三节之一"],
  ["WCV-GAP-02", "advisory", "缺口小节为空（写「无」也要写）"],
  ["WCV-GAP-03", "advisory", "「缺口-没查到」没有附检索式"],
  ["WCV-GAP-04", "advisory", "变更记录不是列表项"],
  ["WCV-PLUGIN-01", "major", "能力矩阵没有表格"],
  ["WCV-PLUGIN-02", "major", "能力矩阵表头缺列"],
  ["WCV-PLUGIN-03", "major", "能力矩阵有空行或能力名为空"],
  ["WCV-PLUGIN-04", "major", "入口缺前缀（tool: command: config: event: api: ui:）"],
  ["WCV-PLUGIN-05", "major", "能力行没有实现定位"],
  ["WCV-PLUGIN-06", "advisory", "缺「不覆盖」清单"],
  ["WCV-EX-01", "major", "示例文件首行不是 `$ 命令`"],
  ["WCV-EX-02", "advisory", "没有 _src/示例/ 落档"],
  ["WCV-FUNC-01", "advisory", "功能清单表头缺「功能」列"],
  ["WCV-FUNC-02", "advisory", "功能名为空"],
  ["WCV-FUNC-03", "advisory", "功能名看起来是代码模块或路径，不是功能"],
  ["WCV-FUNC-04", "advisory", "功能清单没有表格"],
  ["WCV-FUNC-05", "advisory", "功能清单引用了账本里不存在的 Q"],
  ["WCV-FUNC-06", "advisory", "功能清单里的路径不在被采仓库内（可能属于姊妹项目）"],
  ["WCV-OUT-01", "advisory", "功能多但没有目录规划"],
  ["WCV-OUT-02", "advisory", "目录规划没有表格"],
  ["WCV-OUT-03", "major", "目录规划缺列"],
  ["WCV-OUT-04", "advisory", "目录编号不是 1 / 1.1 / 1.1.1"],
  ["WCV-OUT-05", "advisory", "目录节点类型不在 教程/操作/参考/解释 四类里"],
  ["WCV-OUT-06", "advisory", "目录节点没有「要回答的问题」"],
  ["WCV-OUT-07", "advisory", "目录标题看起来像代码模块或路径"],
  ["WCV-OUT-08", "advisory", "目录引用了不存在的账本 ID"],
  ["WCV-OUT-09", "advisory", "目录编号的父节点不存在"],
  ["WCV-OUT-10", "advisory", "某个 Q 组没有被任何目录节点引用"],
  ["WCV-OUT-11", "advisory", "功能清单里的功能没有进目录"],
  ["WCV-FIC-01", "major", "设定表缺五张表之一"],
  ["WCV-FIC-02", "major", "关系不在 18 词闭集内"],
  ["WCV-FIC-03", "advisory", "关系表缺「关系」列"],
  ["WCV-NUM-01", "major", "区间倒置：a～b 中 a > b"],
  ["WCV-NUM-02", "major", "同一对象·属性的单位不一致"],
  ["WCV-NUM-03", "major", "阶梯单调或倍数关系被违反"],
  ["WCV-NUM-04", "advisory", "数值声明语法不对或操作数取不到"],
  ["WCV-COUNT-01", "major", "账本条目数与期望不符"],
  ["WCV-REF-01", "advisory", "定位在 --docs 下找不到对应文件"],
];

function add(list, level, id, file, line, msg, evidence = "") {
  list.push({ level, id, file: String(file), line, msg, evidence: String(evidence) });
}

function readText(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

function splitCells(line) {
  let s = String(line).trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

function scan(text) {
  const lines = text.split(/\r?\n/);
  const heads = [];
  const tables = [];
  for (let i = 0; i < lines.length; i++) {
    const hm = /^(#{2,4})\s+(.*)$/.exec(lines[i]);
    if (hm) heads.push({ level: hm[1].length, title: hm[2].trim(), line: i + 1 });
    if (/^\s*\|/.test(lines[i]) && (i === 0 || !/^\s*\|/.test(lines[i - 1]))) {
      const rows = [];
      let j = i;
      for (; j < lines.length && /^\s*\|/.test(lines[j]); j++) {
        const cells = splitCells(lines[j]);
        const isSep = cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
        if (!isSep) rows.push({ cells, line: j + 1 });
      }
      if (rows.length) tables.push({ header: rows[0].cells, rows: rows.slice(1), line: rows[0].line });
      i = j - 1;
    }
  }
  return { lines, heads, tables };
}

function sectionBody(lines, heads, idx) {
  const start = heads[idx].line;
  const level = heads[idx].level;
  let end = lines.length + 1;
  for (let k = idx + 1; k < heads.length; k++) {
    if (heads[k].level <= level) {
      end = heads[k].line;
      break;
    }
  }
  const out = [];
  for (let ln = start + 1; ln < end; ln++) out.push({ text: lines[ln - 1] || "", line: ln });
  return out;
}

function clean(text) {
  return String(text || "")
    .replace(/<[^>]*>/g, "")
    .replace(/[`*_#]/g, "")
    .trim();
}

function padCells(cells, n) {
  const out = cells.slice();
  while (out.length < n) out.push("");
  return out;
}

function looksLikeLocation(value) {
  const s = String(value || "").trim();
  if (!s) return false;
  if (/[:：]/.test(s)) return true;
  if (/^第\s*.+[节章页条回]/.test(s)) return true;
  if (/^L\d+/.test(s)) return true;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return true;
  if (/^[A-Za-z_][\w.:]*$/.test(s)) return true;
  return false;
}

function checkTopicCard(topic, list) {
  const file = path.join(topic, "00_选题卡.md");
  const text = readText(file);
  if (text === undefined) {
    add(list, "major", "WCV-FILE-01", file, 0, "缺少 00_选题卡.md");
    return;
  }
  const { lines, heads } = scan(text);
  const wanted = ["读者", "用途", "问题", "不写", "文体"];
  for (const key of wanted) {
    const idx = heads.findIndex((h) => h.level === 2 && h.title.includes(key));
    if (idx < 0) {
      add(list, "major", "WCV-00-01", file, 0, `选题卡缺「${key}」一节`);
      continue;
    }
    const body = sectionBody(lines, heads, idx).map((b) => b.text).join("\n");
    if (key === "问题") {
      const hasQuestion = /^\s*Q\d+\s*[·.、:：]\s*\S+/m.test(body.replace(/<[^>]*>/g, ""));
      if (!hasQuestion) {
        add(list, "major", "WCV-00-02", file, heads[idx].line, "选题卡「问题」没有可用的 Qn 行");
      }
      continue;
    }
    if (clean(body).length < 2) {
      add(list, "major", "WCV-00-02", file, heads[idx].line, `选题卡「${key}」没填`);
    }
  }
}

function parseSources(text) {
  const { heads, tables } = scan(text);
  const idx = heads.findIndex((h) => h.level === 2 && h.title.includes("源表"));
  if (idx < 0) return {};
  const next = heads.find((h, i) => i > idx && h.level <= 2);
  const table = tables.find((t) => t.line > heads[idx].line && (!next || t.line < next.line));
  if (!table) return {};
  const hi = table.header.indexOf("源表名");
  const pi = table.header.indexOf("实际位置");
  if (hi < 0 || pi < 0) return {};
  const map = {};
  for (const row of table.rows) {
    const cells = padCells(row.cells, table.header.length);
    const name = (cells[hi] || "").trim().replace(/^`|`$/g, "");
    const where = (cells[pi] || "").trim().replace(/^`|`$/g, "");
    if (name && where) map[name] = where;
  }
  return map;
}

function checkLedger(topic, list) {
  const file = path.join(topic, "01_素材账本.md");
  const text = readText(file);
  if (text === undefined) {
    add(list, "major", "WCV-FILE-01", file, 0, "缺少 01_素材账本.md");
    return { entries: 0, ids: new Set(), conflicts: [], locations: [], rowInfos: [], sources: {} };
  }
  const { heads, tables } = scan(text);
  const sources = parseSources(text);
  const qHeads = heads.filter((h) => h.level === 2 && /^Q\d+\b/.test(h.title));
  if (!qHeads.length) add(list, "major", "WCV-01-01", file, 0, "账本里没有 `## Qn · 问题` 分组");

  if (!heads.some((h) => h.level === 2 && h.title.includes("源表"))) {
    add(list, "advisory", "WCV-SRC-01", file, 0, "缺少源表登记");
  }

  const ids = new Set();
  const conflicts = [];
  const locations = [];
  const rowInfos = [];
  let entries = 0;

  qHeads.forEach((qh, qi) => {
    const next = qHeads[qi + 1];
    const ends = next ? next.line : Number.MAX_SAFE_INTEGER;
    const table = tables.find((t) => t.line > qh.line && t.line < ends);
    if (!table) {
      add(list, "major", "WCV-01-02", file, qh.line, `${qh.title} 分组下没有表格`);
      return;
    }
    const idx = {};
    table.header.forEach((h, k) => {
      if (idx[h] === undefined) idx[h] = k;
    });
    const missing = ENTRY_COLS.filter((c) => idx[c] === undefined);
    if (missing.length) {
      add(list, "major", "WCV-01-03", file, table.line, `表头缺列：${missing.join("、")}`);
    }
    for (const row of table.rows) {
      const cells = padCells(row.cells, table.header.length);
      const val = (c) => (idx[c] === undefined ? "" : cells[idx[c]] || "");
      const allBlank = cells.every((c) => BLANK.has(c));
      if (allBlank) {
        add(list, "major", "WCV-01-04", file, row.line, "空行未填");
        continue;
      }
      const id = val("ID").trim();
      const claim = val("断言").trim();
      const loc = val("定位").trim();
      const status = val("状态").trim();
      const evidence = val("证据").trim();
      const conflict = val("矛盾").trim();
      entries += 1;

      if (!id) add(list, "major", "WCV-ID-01", file, row.line, "ID 为空");
      else if (!/^[A-Za-z]+[0-9]*-[0-9]{2,}$/.test(id)) {
        add(list, "major", "WCV-ID-02", file, row.line, `ID「${id}」不符合 <组>-<序号>`);
      } else if (ids.has(id)) {
        add(list, "major", "WCV-DUP-01", file, row.line, `ID「${id}」重复`);
      }
      if (id) ids.add(id);

      if (clean(claim).length < 6) {
        add(list, "major", "WCV-CLAIM-01", file, row.line, `断言过短或为空：「${claim}」`);
      }
      if (loc && !BLANK.has(loc)) locations.push(loc);
      if (!loc || BLANK.has(loc)) add(list, "major", "WCV-LOC-01", file, row.line, "定位为空");
      else if (!looksLikeLocation(loc)) {
        add(list, "major", "WCV-LOC-02", file, row.line, `定位「${loc}」不是文件:行 / 章节 / 时间戳 / 符号`);
      }
      if (!STATUS.includes(status)) {
        add(list, "major", "WCV-STATUS-01", file, row.line, `状态「${status}」不在五值内`);
      }
      if (!evidence || BLANK.has(evidence)) {
        add(list, "major", "WCV-EVID-01", file, row.line, "证据为空");
      }
      if (conflict !== "有" && !BLANK.has(conflict)) {
        add(list, "major", "WCV-CONFLICT-01", file, row.line, `矛盾列只能填「有」或「—」，实为「${conflict}」`);
      }
      if (conflict === "有" && id) conflicts.push({ id, line: row.line });
      if (id && !BLANK.has(loc)) {
        rowInfos.push({ id, line: row.line, loc, evidence, status });
      }
    }
  });

  return { entries, ids, conflicts, locations, rowInfos, sources };
}

function normalizeEvidence(value) {
  return String(value || "")
    .replace(/[`"'“”‘’]/g, "")
    .replace(/｜/g, "|")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeEvidenceNoTags(value) {
  return normalizeEvidence(value).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function parseLineRanges(spec) {
  const out = [];
  for (const part of String(spec).split(",")) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    out.push([a, b]);
  }
  return out.length ? out : null;
}

function checkLocations(topic, list, ledger, srcRoot) {
  const file = path.join(topic, "01_素材账本.md");
  const cache = new Map();
  const linesOf = (target) => {
    if (!cache.has(target)) {
      const text = readText(target);
      cache.set(target, text === undefined ? null : text.split(/\r?\n/));
    }
    return cache.get(target);
  };
  const rootOf = (name) => {
    const where = ledger.sources[name];
    if (!where) return null;
    return path.isAbsolute(where) ? where : path.resolve(srcRoot, where);
  };

  for (const info of ledger.rowInfos) {
    const m = /^([^:：]+)[:：](.+)$/.exec(info.loc);
    if (!m) continue;
    const srcName = m[1].trim();
    const rest = m[2].trim();
    const rm = /^(.+?):(\d[\d,-]*)$/.exec(rest);
    const rel = (rm ? rm[1] : rest).trim();
    const looksPath = /[\\/]/.test(rel) || /\.[A-Za-z0-9]{1,6}$/.test(rel);
    if (!looksPath) continue;

    const root = rootOf(srcName);
    if (!root) {
      add(list, "advisory", "WCV-LOC-03", file, info.line, `源表「${srcName}」未登记，无法核对定位`, info.id);
      continue;
    }
    const target = path.resolve(root, rel.replace(/\//g, path.sep));
    const srcLines = linesOf(target);
    if (srcLines === null) {
      add(list, "major", "WCV-LOC-04", file, info.line, `定位文件不存在：${rel}`, info.id);
      continue;
    }
    const ranges = rm ? parseLineRanges(rm[2]) : null;
    if (rm && !ranges) {
      add(list, "advisory", "WCV-LOC-05", file, info.line, `行号段无法解析：${rm[2]}`, info.id);
      continue;
    }
    if (ranges) {
      for (const [a, b] of ranges) {
        if (a < 1 || b > srcLines.length || a > b) {
          add(list, "major", "WCV-LOC-06", file, info.line, `行号越界 ${rel}:${a}-${b}（文件 ${srcLines.length} 行）`, info.id);
        }
      }
    }

    const ev = normalizeEvidence(info.evidence);
    if (ev.length < 5 || BLANK.has(info.evidence) || /…|\.\.\./.test(info.evidence)) continue;
    if (/grep|rg\b|检索|搜索|全仓库/i.test(info.evidence)) continue;
    const needles = [...new Set([normalizeEvidence(info.evidence).slice(0, 12), normalizeEvidenceNoTags(info.evidence).slice(0, 12)])].filter((n) => n.length >= 5);
    if (!needles.length) continue;
    const lineHit = (line) => {
      const raw = normalizeEvidence(line);
      const noTags = normalizeEvidenceNoTags(line);
      return needles.some((n) => raw.includes(n) || noTags.includes(n));
    };
    const hit = (a, b) => {
      for (let k = Math.max(1, a - 1); k <= Math.min(srcLines.length, b + 1); k++) {
        if (lineHit(srcLines[k - 1])) return true;
      }
      return false;
    };
    const found = ranges ? ranges.some(([a, b]) => hit(a, b)) : srcLines.some((line) => lineHit(line));
    if (!found) {
      add(list, "advisory", "WCV-EVID-02", file, info.line, `证据未在定位行段内命中（前 12 字：${needles[0]}）`, info.id);
    }
  }
}

function checkGaps(topic, list, ledger) {
  const file = path.join(topic, "03_变更与缺口.md");
  const text = readText(file);
  if (text === undefined) {
    add(list, "major", "WCV-FILE-01", file, 0, "缺少 03_变更与缺口.md");
    return;
  }
  const { lines, heads } = scan(text);

  const undecidedIdx = heads.findIndex((h) => h.level === 2 && h.title.includes("未决"));
  const undecided = new Set();
  if (undecidedIdx >= 0) {
    for (const b of sectionBody(lines, heads, undecidedIdx)) {
      const m = /^\s*[-*]\s+(.+)$/.exec(b.text);
      if (!m) continue;
      const idm = /(?!U-)([A-Za-z]+[0-9]*-[0-9]{2,})/.exec(m[1]);
      if (!idm) {
        add(list, "advisory", "WCV-CONFLICT-03", file, b.line, "未决条目没有引用断言 ID");
        continue;
      }
      undecided.add(idm[1]);
    }
  }

  for (const c of ledger.conflicts) {
    if (!undecided.has(c.id)) {
      add(list, "major", "WCV-CONFLICT-02", file, c.line, `断言 ${c.id} 标了「矛盾=有」，但未决清单没有它`);
    }
  }
  for (const id of undecided) {
    if (!ledger.ids.has(id)) {
      add(list, "advisory", "WCV-CONFLICT-04", file, 0, `未决清单引用了账本里不存在的断言 ${id}`);
    }
  }

  for (const key of GAP_KEYS) {
    const idx = heads.findIndex((h) => h.level === 3 && h.title.includes(key));
    if (idx < 0) {
      add(list, "major", "WCV-GAP-01", file, 0, `缺「${key}」小节`);
      continue;
    }
    const body = sectionBody(lines, heads, idx).map((b) => b.text).join(" ");
    const textOnly = clean(body);
    if (!textOnly) {
      add(list, "advisory", "WCV-GAP-02", file, heads[idx].line, `「${key}」为空，写「无」也要写`);
      continue;
    }
    if (key === "缺口-没查到" && textOnly !== "无" && !/检索|查询|搜|site:|github|知乎|百度/.test(body)) {
      add(list, "advisory", "WCV-GAP-03", file, heads[idx].line, "「缺口-没查到」应附试过的检索式");
    }
  }

  const changeIdx = heads.findIndex((h) => h.level === 2 && h.title.includes("变更"));
  if (changeIdx >= 0) {
    for (const b of sectionBody(lines, heads, changeIdx)) {
      const t = b.text.trim();
      if (t && !/^[-*]/.test(t)) {
        add(list, "advisory", "WCV-GAP-04", file, b.line, "变更记录不是列表项");
      }
    }
  }
}

function checkMatrix(topic, list) {
  const file = path.join(topic, "02_能力矩阵.md");
  const text = readText(file);
  if (text === undefined) {
    add(list, "major", "WCV-FILE-02", file, 0, "plugin profile 缺少 02_能力矩阵.md");
    return;
  }
  const { heads, tables } = scan(text);
  const table = tables[0];
  if (!table) {
    add(list, "major", "WCV-PLUGIN-01", file, 0, "能力矩阵没有表格");
    return;
  }
  const idx = {};
  table.header.forEach((h, k) => {
    if (idx[h] === undefined) idx[h] = k;
  });
  const missing = CAP_COLS.filter((c) => idx[c] === undefined);
  if (missing.length) {
    add(list, "major", "WCV-PLUGIN-02", file, table.line, `表头缺列：${missing.join("、")}`);
  }
  for (const row of table.rows) {
    const cells = padCells(row.cells, table.header.length);
    const val = (c) => (idx[c] === undefined ? "" : cells[idx[c]] || "");
    if (cells.every((c) => BLANK.has(c))) {
      add(list, "major", "WCV-PLUGIN-03", file, row.line, "能力矩阵有空行");
      continue;
    }
    const name = val("能力").trim();
    const entry = val("入口").trim();
    const loc = val("实现定位").trim();
    const status = val("状态").trim();
    if (!name) add(list, "major", "WCV-PLUGIN-03", file, row.line, "能力名为空");
    if (!PREFIX.test(entry)) {
      add(list, "major", "WCV-PLUGIN-04", file, row.line, `入口「${entry}」缺前缀（tool:/command:/config:/event:/api:/ui:）`);
    }
    if (!loc || BLANK.has(loc)) {
      add(list, "major", "WCV-PLUGIN-05", file, row.line, `能力「${name}」没有实现定位`);
    }
    if (!STATUS.includes(status)) {
      add(list, "major", "WCV-STATUS-01", file, row.line, `状态「${status}」不在五值内`);
    }
  }
  if (!heads.some((h) => h.title.includes("不覆盖"))) {
    add(list, "advisory", "WCV-PLUGIN-06", file, 0, "缺「不覆盖」清单（负向能力）");
  }
}

function checkFiction(topic, list) {
  const file = path.join(topic, "02_设定表.md");
  const text = readText(file);
  if (text === undefined) {
    add(list, "major", "WCV-FILE-03", file, 0, "fiction profile 缺少 02_设定表.md");
    return;
  }
  const { lines, heads, tables } = scan(text);
  for (const key of ["实体表", "关系表", "时间线", "术语表", "数值表"]) {
    if (!heads.some((h) => h.level === 2 && h.title.includes(key))) {
      add(list, "major", "WCV-FIC-01", file, 0, `设定表缺「${key}」小节`);
    }
  }
  const rh = heads.find((h) => h.level === 2 && h.title.includes("关系表"));
  if (!rh) return;
  const next = heads.find((h) => h.line > rh.line && h.level <= 2);
  const table = tables.find((t) => t.line > rh.line && (!next || t.line < next.line));
  if (!table) return;
  const idx = {};
  table.header.forEach((h, k) => {
    if (idx[h] === undefined) idx[h] = k;
  });
  if (idx["关系"] === undefined) {
    add(list, "advisory", "WCV-FIC-03", file, table.line, "关系表缺「关系」列");
    return;
  }
  for (const row of table.rows) {
    const cells = padCells(row.cells, table.header.length);
    const rel = (cells[idx["关系"]] || "").trim();
    if (!rel || BLANK.has(rel)) continue;
    if (!RELATIONS.has(rel)) {
      add(list, "major", "WCV-FIC-02", file, row.line, `关系「${rel}」不在 18 词闭集内`);
    }
  }

  const numIdx = heads.findIndex((h) => h.level === 2 && h.title.includes("数值表"));
  if (numIdx >= 0) {
    const nextNum = heads.find((h, i) => i > numIdx && h.level <= 2);
    const numTable = tables.find((t) => t.line > heads[numIdx].line && (!nextNum || t.line < nextNum.line));
    const section = sectionBody(lines, heads, numIdx).map((b) => b.text);
    if (numTable) checkNumbers(file, list, section, numTable);
  }
}

function toNum(value) {
  const t = String(value || "").trim().replace(/,/g, "");
  if (!/^-?\d+(?:\.\d+)?$/.test(t)) return null;
  return Number(t);
}

function parsePair(text) {
  const m = /^(.+?)\s*[|｜]\s*(.+)$/.exec(String(text || "").trim());
  if (!m) return null;
  return { obj: m[1].trim(), attr: m[2].trim() };
}

function checkNumbers(file, list, sectionLines, table) {
  const idx = {};
  table.header.forEach((h, k) => {
    if (idx[h] === undefined) idx[h] = k;
  });
  if (idx["对象"] === undefined || idx["属性"] === undefined || idx["值"] === undefined) {
    add(list, "advisory", "WCV-NUM-04", file, table.line, "数值表缺 对象/属性/值 列，数值检查跳过");
    return;
  }
  const rows = table.rows
    .map((r) => {
      const cells = padCells(r.cells, table.header.length);
      return {
        line: r.line,
        obj: (cells[idx["对象"]] || "").trim(),
        attr: (cells[idx["属性"]] || "").trim(),
        value: (cells[idx["值"]] || "").trim(),
        unit: idx["单位"] === undefined ? "" : (cells[idx["单位"]] || "").trim(),
        source: idx["来源"] === undefined ? "" : (cells[idx["来源"]] || "").trim(),
      };
    })
    .filter((r) => !(BLANK.has(r.obj) && BLANK.has(r.attr) && BLANK.has(r.value)));
  if (!rows.length) {
    add(list, "advisory", "WCV-NUM-04", file, table.line, "数值表没有数据行，数值检查跳过");
    return;
  }

  const rangeRe = /^(-?\d+(?:\.\d+)?)\s*[～~]\s*(-?\d+(?:\.\d+)?)$/;
  for (const row of rows) {
    const m = rangeRe.exec(row.value);
    if (!m) continue;
    if (Number(m[1]) > Number(m[2])) {
      add(list, "major", "WCV-NUM-01", file, row.line, `区间倒置：${m[1]} > ${m[2]}`);
    }
  }

  const units = new Map();
  for (const row of rows) {
    if (!row.unit || row.unit === "源未标注") continue;
    const key = `${row.obj}\u0000${row.attr}`;
    const prev = units.get(key);
    if (!prev) units.set(key, { unit: row.unit, line: row.line });
    else if (prev.unit !== row.unit) {
      add(list, "major", "WCV-NUM-02", file, row.line, `${row.obj}·${row.attr} 单位不一致：「${prev.unit}」vs「${row.unit}」`, row.source);
    }
  }

  for (const line of sectionLines) {
    const text = String(line).trim();
    let m = /^[-*]\s*阶梯单调\s*[:：]\s*(.+)$/.exec(text);
    if (m) {
      checkLadder(file, list, rows, m[1]);
      continue;
    }
    m = /^[-*]\s*倍数关系\s*[:：]\s*(.+)$/.exec(text);
    if (m) checkScale(file, list, rows, m[1]);
  }
}

function checkLadder(file, list, rows, body) {
  const split = /^(.+?)\s*[:：]\s*(.+)$/.exec(body);
  if (!split) {
    add(list, "advisory", "WCV-NUM-04", file, 0, "阶梯声明应写成 `<属性>：A < B < C`");
    return;
  }
  const attr = split[1].trim();
  const order = split[2].split(/[<＜]/).map((s) => s.trim()).filter(Boolean);
  if (order.length < 2) {
    add(list, "advisory", "WCV-NUM-04", file, 0, "阶梯声明至少要两个等级");
    return;
  }
  const found = order.map((name) => rows.find((r) => r.attr === attr && r.obj === name));
  const missing = order.filter((name, i) => !found[i]);
  if (missing.length) {
    add(list, "advisory", "WCV-NUM-04", file, 0, `阶梯「${attr}」找不到对象：${missing.join("、")}`);
    return;
  }
  const values = found.map((r) => toNum(r.value));
  if (values.some((v) => v === null)) {
    add(list, "advisory", "WCV-NUM-04", file, 0, `阶梯「${attr}」的值不是数字，无法比较`);
    return;
  }
  for (let i = 1; i < values.length; i++) {
    if (values[i] < values[i - 1]) {
      add(list, "major", "WCV-NUM-03", file, found[i].line, `阶梯「${attr}」要求 ${order[i - 1]} ≤ ${order[i]}，实际 ${values[i - 1]} > ${values[i]}`);
    }
  }
}

function checkScale(file, list, rows, body) {
  const m = /^(.+?)\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*[×xX*]\s*(.+)$/.exec(body);
  if (!m) {
    add(list, "advisory", "WCV-NUM-04", file, 0, "倍数声明应写成 `<对象>|<属性> = k × <对象>|<属性>`");
    return;
  }
  const left = parsePair(m[1]);
  const right = parsePair(m[3]);
  const k = Number(m[2]);
  if (!left || !right) {
    add(list, "advisory", "WCV-NUM-04", file, 0, "倍数声明两侧要写成 `<对象>|<属性>`");
    return;
  }
  const lr = rows.find((r) => r.obj === left.obj && r.attr === left.attr);
  const rr = rows.find((r) => r.obj === right.obj && r.attr === right.attr);
  if (!lr || !rr) {
    add(list, "advisory", "WCV-NUM-04", file, 0, `倍数声明找不到：${!lr ? `${left.obj}·${left.attr}` : `${right.obj}·${right.attr}`}`);
    return;
  }
  const lv = toNum(lr.value);
  const rv = toNum(rr.value);
  if (lv === null || rv === null) {
    add(list, "advisory", "WCV-NUM-04", file, 0, "倍数声明两侧的值不是数字");
    return;
  }
  const expected = k * rv;
  const tol = Math.max(1e-6, Math.abs(expected) * 1e-6);
  if (Math.abs(lv - expected) > tol) {
    add(list, "major", "WCV-NUM-03", file, lr.line, `倍数关系不成立：${left.obj}·${left.attr}=${lv}，应为 ${k} × ${rv} = ${expected}`);
  }
}

function checkFunctions(topic, list, srcRoot) {
  const candidates = [path.join(topic, "_work", "功能清单.md"), path.join(topic, "_work", "模块清单.md")];
  const file = candidates.find((p) => fs.existsSync(p));
  if (!file) return;
  const { tables } = scan(readText(file) || "");
  const table = tables[0];
  if (!table) {
    add(list, "advisory", "WCV-FUNC-04", file, 0, "功能清单没有表格");
    return;
  }
  const idx = {};
  table.header.forEach((h, k) => {
    if (idx[h] === undefined) idx[h] = k;
  });
  const nameCol = idx["功能"] !== undefined ? idx["功能"] : idx["模块"];
  if (nameCol === undefined) {
    add(list, "advisory", "WCV-FUNC-01", file, table.line, "表头缺「功能」列");
    return;
  }
  const qCol = idx["要回答的 Q"] !== undefined ? idx["要回答的 Q"] : idx["Q"];
  const fileCol = idx["涉及文件"];
  const ledger = readText(path.join(topic, "01_素材账本.md")) || "";
  const qIds = new Set([...ledger.matchAll(/^##\s*(Q\d+)\b/gm)].map((m) => m[1]));

  for (const row of table.rows) {
    const cells = padCells(row.cells, table.header.length);
    if (cells.every((c) => BLANK.has(c))) continue;
    const name = (cells[nameCol] || "").trim();
    if (!name) {
      add(list, "advisory", "WCV-FUNC-02", file, row.line, "功能名为空");
      continue;
    }
    const pathLike =
      /\\/.test(name) ||
      /\S\/\S/.test(name) ||
      /\.(cs|md|json|xaml|txt|py|js|mjs)$/i.test(name);
    if (pathLike) {
      add(list, "advisory", "WCV-FUNC-03", file, row.line, `「${name}」看起来是代码模块或路径，不是功能`);
    }
    if (qCol !== undefined) {
      for (const q of [...(cells[qCol] || "").matchAll(/Q\d+/g)].map((m) => m[0])) {
        if (!qIds.has(q)) add(list, "advisory", "WCV-FUNC-05", file, row.line, `引用了账本里不存在的 ${q}`);
      }
    }
    if (srcRoot && fileCol !== undefined) {
      const raw = (cells[fileCol] || "").trim();
      const tokens = raw
        .split(/[、,，;；\s]+/)
        .map((t) => t.trim().replace(/[`"'“”‘’]/g, ""))
        .filter((t) => t && !t.includes("*") && !t.startsWith(".") && !path.isAbsolute(t) && !/^[A-Za-z]:/.test(t))
        .filter((t) => /[\\/]/.test(t) || /\.[A-Za-z0-9]{1,6}$/.test(t));
      if (tokens.length) {
        const dirs = [];
        const exists = (t) => fs.existsSync(path.resolve(srcRoot, t.replace(/\.cs\)$/, "").replace(/\//g, path.sep)));
        for (const t of tokens) {
          const clean = t.replace(/\(\.cs\)$/, "");
          if (/[\\/]/.test(clean) && exists(clean)) dirs.push(path.dirname(path.resolve(srcRoot, clean.replace(/\//g, path.sep))));
        }
        const outside = tokens.filter((t) => {
          const clean = t.replace(/\(\.cs\)$/, "");
          if (exists(clean)) return false;
          if (!/[\\/]/.test(clean)) {
            return !dirs.some((d) => fs.existsSync(path.join(d, clean)));
          }
          return true;
        });
        if (outside.length > 0) {
          add(list, "advisory", "WCV-FUNC-06", file, row.line, `「${name}」有 ${outside.length} 个路径不在被采仓库内（可能属于姊妹项目或写错路径）`, outside.join("、"));
        }
      }
    }
  }
}

function readFunctionNames(topic) {
  const file = [path.join(topic, "_work", "功能清单.md"), path.join(topic, "_work", "模块清单.md")].find((p) => fs.existsSync(p));
  if (!file) return { file: null, names: [] };
  const { tables } = scan(readText(file) || "");
  const table = tables[0];
  if (!table) return { file, names: [] };
  const col = table.header.indexOf("功能") >= 0 ? table.header.indexOf("功能") : table.header.indexOf("模块");
  if (col < 0) return { file, names: [] };
  const names = table.rows
    .map((row) => (padCells(row.cells, table.header.length)[col] || "").trim())
    .filter((n) => n && !BLANK.has(n));
  return { file, names };
}

const OUTLINE_TYPES = ["教程", "操作", "参考", "解释", "概述", "附录", "tutorial", "how-to", "reference", "explanation"];

function checkOutline(topic, list, ledgerIds) {
  const file = path.join(topic, "_work", "目录规划.md");
  const funcs = readFunctionNames(topic);
  if (!fs.existsSync(file)) {
    if (funcs.names.length > 6) {
      add(list, "advisory", "WCV-OUT-01", file, 0, `功能清单有 ${funcs.names.length} 项，但没有目录规划（分章文档建议先排目录）`);
    }
    return;
  }
  const { tables } = scan(readText(file) || "");
  const table = tables[0];
  if (!table) {
    add(list, "advisory", "WCV-OUT-02", file, 0, "目录规划没有表格");
    return;
  }
  const idx = {};
  table.header.forEach((h, k) => {
    if (idx[h] === undefined) idx[h] = k;
  });
  const missing = ["编号", "标题", "类型", "要回答的问题", "账本 ID"].filter((c) => idx[c] === undefined);
  if (missing.length) {
    add(list, "major", "WCV-OUT-03", file, table.line, `目录规划缺列：${missing.join("、")}`);
    return;
  }
  const ledger = readText(path.join(topic, "01_素材账本.md")) || "";
  const ids = ledgerIds || new Set([...ledger.matchAll(/\|\s*([A-Za-z]+[0-9]*-[0-9]{2,})\s*\|/g)].map((m) => m[1]));
  const qIds = new Set([...ledger.matchAll(/^##\s*(Q\d+)\b/gm)].map((m) => m[1]));
  const coveredQ = new Set();
  const numbers = new Set();
  const rows = [];
  const funcRefs = [];
  const funcCol = idx["对应功能"];

  for (const row of table.rows) {
    const cells = padCells(row.cells, table.header.length);
    const val = (c) => (idx[c] === undefined ? "" : (cells[idx[c]] || "").trim());
    if (cells.every((c) => BLANK.has(c))) continue;
    const num = val("编号");
    const title = val("标题");
    const type = val("类型");
    const q = val("要回答的问题");
    rows.push({ num, title, type });
    if (funcCol !== undefined) funcRefs.push(val("对应功能"));
    if (!/^\d+(\.\d+){0,2}$/.test(num)) {
      add(list, "advisory", "WCV-OUT-04", file, row.line, `编号「${num}」不是 1 / 1.1 / 1.1.1`);
    } else {
      numbers.add(num);
      if (num.split(".").length > 3) add(list, "advisory", "WCV-OUT-04", file, row.line, `编号「${num}」超过 3 层`);
    }
    if (!OUTLINE_TYPES.some((t) => type.includes(t))) {
      add(list, "advisory", "WCV-OUT-05", file, row.line, `类型「${type}」不在 教程/操作/参考/解释 四类里`);
    }
    if (!q) add(list, "advisory", "WCV-OUT-06", file, row.line, "没有「要回答的问题」");
    if (/\S\/\S/.test(title) || /\\/.test(title) || /\.(cs|md|json|xaml)$/i.test(title)) {
      add(list, "advisory", "WCV-OUT-07", file, row.line, `标题「${title}」看起来像代码模块或路径`);
    }
    for (const w of [...val("账本 ID").matchAll(/\b(Q\d+)-\*/g)]) coveredQ.add(w[1]);
    for (const id of [...val("账本 ID").matchAll(/[A-Za-z]+[0-9]*-[0-9]{2,}/g)].map((m) => m[0])) {
      if (!ids.has(id)) add(list, "advisory", "WCV-OUT-08", file, row.line, `账本 ID ${id} 不存在`);
      const qm = /^([A-Za-z]+[0-9]*)-/.exec(id);
      if (qm && qIds.has(qm[1])) coveredQ.add(qm[1]);
    }
  }

  for (const n of numbers) {
    if (!n.includes(".")) continue;
    const parent = n.slice(0, n.lastIndexOf("."));
    if (!numbers.has(parent)) add(list, "advisory", "WCV-OUT-09", file, 0, `编号 ${n} 的父节点 ${parent} 不存在`);
  }
  for (const q of qIds) {
    if (!coveredQ.has(q)) add(list, "advisory", "WCV-OUT-10", file, 0, `Q 组 ${q} 没有被任何目录节点引用`);
  }
  if (funcCol !== undefined) {
    for (const name of funcs.names) {
      const hit =
        funcRefs.some((cell) => cell && (cell.includes(name) || name.includes(cell))) ||
        rows.some((r) => r.title.includes(name) || name.includes(r.title));
      if (!hit) add(list, "advisory", "WCV-OUT-11", file, 0, `功能「${name}」没有进目录`);
    }
  }
}

function checkExamples(topic, list) {
  const dir = path.join(topic, "_src", "示例");
  if (!fs.existsSync(dir)) {
    add(list, "advisory", "WCV-EX-02", dir, 0, "没有 _src/示例/：文档里的示例输出将没有落档");
    return;
  }
  const files = fs.readdirSync(dir).filter((f) => /\.txt$/i.test(f));
  if (!files.length) {
    add(list, "advisory", "WCV-EX-02", dir, 0, "_src/示例/ 为空");
    return;
  }
  for (const f of files) {
    const p = path.join(dir, f);
    const first = (readText(p) || "").split(/\r?\n/).find((l) => l.trim());
    if (!first || !/^\s*\$\s+/.test(first)) {
      add(list, "major", "WCV-EX-01", p, 1, `首行应为「$ 命令」，实为「${String(first || "").slice(0, 50)}」`);
    }
  }
}

function checkRefs(topic, docs, list, ledgerLocations) {
  const root = path.resolve(docs);
  for (const loc of ledgerLocations) {
    const m = /^([^:：]+)[:：](.+)$/.exec(loc);
    if (!m) continue;
    let rel = m[2].replace(/:\d+(?:-\d+)?$/, "").replace(/#.*$/, "").trim();
    if (!/[\\/]/.test(rel) && !/\.[A-Za-z0-9]{1,6}$/.test(rel)) continue;
    rel = rel.replace(/\\/g, "/");
    const target = path.join(root, rel);
    if (!fs.existsSync(target)) {
      add(list, "advisory", "WCV-REF-01", target, 0, `定位「${loc}」在 --docs 下找不到对应文件`);
    }
  }
}

function runCheck(topicInput, opts = {}) {
  const list = [];
  const topic = path.resolve(topicInput);
  if (!fs.existsSync(topic) || !fs.statSync(topic).isDirectory()) {
    add(list, "major", "WCV-FILE-00", topic, 0, "专题目录不存在");
    return { list, entries: 0 };
  }

  checkTopicCard(topic, list);
  const ledger = checkLedger(topic, list);
  checkGaps(topic, list, ledger);
  checkFunctions(topic, list, opts.src ? path.resolve(opts.src) : null);
  checkOutline(topic, list, ledger.ids);
  if (opts.src) checkLocations(topic, list, ledger, path.resolve(opts.src));

  const matrix = path.join(topic, "02_能力矩阵.md");
  const fiction = path.join(topic, "02_设定表.md");
  const profile = opts.profile || (fs.existsSync(matrix) ? "plugin" : fs.existsSync(fiction) ? "fiction" : "generic");
  if (profile === "plugin") {
    checkMatrix(topic, list);
    checkExamples(topic, list);
  } else if (profile === "fiction") {
    checkFiction(topic, list);
  }
  if (opts.docs) checkRefs(topic, opts.docs, list, ledger.locations || []);
  if (opts.expectEntries !== undefined && opts.expectEntries !== null && opts.expectEntries !== ledger.entries) {
    add(list, "major", "WCV-COUNT-01", path.join(topic, "01_素材账本.md"), 0, `条目数 ${ledger.entries} ≠ 期望 ${opts.expectEntries}`);
  }
  const byStatus = {};
  for (const row of ledger.rowInfos) byStatus[row.status] = (byStatus[row.status] || 0) + 1;
  return { list, entries: ledger.entries, byStatus };
}

function report(list) {
  const order = { major: 0, advisory: 1, info: 2 };
  list.sort((a, b) => order[a.level] - order[b.level] || a.file.localeCompare(b.file) || a.line - b.line);
  for (const i of list) {
    const where = i.line ? `${i.file}:${i.line}` : i.file;
    const ev = i.evidence ? ` · 证据：${i.evidence}` : "";
    console.log(`[${i.level}] ${i.id} @ ${where} · ${i.msg}${ev}`);
  }
  const major = list.filter((i) => i.level === "major").length;
  const advisory = list.filter((i) => i.level === "advisory").length;
  const info = list.filter((i) => i.level === "info").length;
  console.log(`found ${list.length} (major=${major} advisory=${advisory} info=${info})`);
  return major > 0 ? 1 : 0;
}

function fixtures() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wcv2-"));
  const good = path.join(root, "good");
  fs.mkdirSync(good);
  fs.writeFileSync(
    path.join(good, "00_选题卡.md"),
    "# 选题卡 · 测试\n\n## 1 读者\n运维\n\n## 2 用途\n写 README\n\n## 3 要回答的问题\nQ1 · 怎么装\n\n## 4 不写什么\n源码细节\n\n## 5 文体\nREADME\n",
  );
  fs.writeFileSync(
    path.join(good, "01_素材账本.md"),
    '# 素材账本 · 测试\n\n## 源表\n| 源表名 | 实际位置 | 主键口径 |\n| --- | --- | --- |\n| repo | /tmp/repo | 文件:行 |\n\n## Q1 · 怎么装\n\n| ID | 断言 | 定位 | 状态 | 证据 | 矛盾 | 变更 |\n| --- | --- | --- | --- | --- | --- | --- |\n| Q1-01 | 安装要求 node 20 以上 | repo:package.json:12 | 一手已核 | "engines": {"node": ">=20"} | — | — |\n',
  );
  fs.writeFileSync(
    path.join(good, "03_变更与缺口.md"),
    "# 变更与缺口 · 测试\n\n## 未决\n无\n\n## 缺口\n\n### 缺口-二手\n无\n\n### 缺口-没查到\n无\n\n### 缺口-冲突\n无\n\n## 变更\n- 2026-12-07 · Q1-01 · 初建 · —\n",
  );

  const bad = path.join(root, "bad");
  fs.mkdirSync(bad);
  fs.writeFileSync(path.join(bad, "00_选题卡.md"), fs.readFileSync(path.join(good, "00_选题卡.md")));
  fs.writeFileSync(
    path.join(bad, "01_素材账本.md"),
    fs.readFileSync(path.join(good, "01_素材账本.md"), "utf8").replace("一手已核", "可用"),
  );
  fs.writeFileSync(
    path.join(bad, "03_变更与缺口.md"),
    "# 变更与缺口 · 测试\n\n## 未决\n无\n\n## 缺口\n\n### 缺口-二手\n无\n\n### 缺口-没查到\n无\n",
  );

  const plugin = path.join(root, "plugin");
  fs.mkdirSync(plugin);
  fs.mkdirSync(path.join(plugin, "_src", "示例"), { recursive: true });
  fs.writeFileSync(path.join(plugin, "00_选题卡.md"), fs.readFileSync(path.join(good, "00_选题卡.md")));
  fs.writeFileSync(path.join(plugin, "01_素材账本.md"), fs.readFileSync(path.join(good, "01_素材账本.md")));
  fs.writeFileSync(path.join(plugin, "03_变更与缺口.md"), fs.readFileSync(path.join(good, "03_变更与缺口.md")));
  fs.writeFileSync(
    path.join(plugin, "02_能力矩阵.md"),
    "# 能力矩阵 · demo · v1（commit abc，2026-12-07）\n\n| 能力 | 用户怎么说 | 入口 | 实现定位 | 限制 | 状态 |\n| --- | --- | --- | --- | --- | --- |\n| 搜索 | 「搜一下」 | tool:web_search | lib/index.js:10 | 需 key | 一手已核 |\n\n## 不覆盖\n| 能力 | 为什么不写 | 检索式 |\n| --- | --- | --- |\n| 下载 | 未实现 | 搜 download 无结果 |\n",
  );
  fs.writeFileSync(path.join(plugin, "_src", "示例", "demo.txt"), "$ node --version\nv20.11.0\n");

  const fiction = path.join(root, "fiction");
  fs.mkdirSync(fiction);
  for (const f of ["00_选题卡.md", "01_素材账本.md", "03_变更与缺口.md"]) {
    fs.writeFileSync(path.join(fiction, f), fs.readFileSync(path.join(good, f)));
  }
  fs.writeFileSync(
    path.join(fiction, "02_设定表.md"),
    "# 设定表 · 测试\n\n## 实体表\n| 名字 | 别名 | 类型 | 首现 | 状态 | 不是 | 源 |\n| --- | --- | --- | --- | --- | --- | --- |\n| 阿澈 | 小澈 | 人物 | 第1章 | 在用 | 不是反派 | 第1章 |\n\n## 关系表\n| A | 关系 | B | 源 |\n| --- | --- | --- | --- |\n| 阿澈 | kin_of | 阿岚 | 第1章 |\n\n## 时间线\n| 时间 | 事件 | 涉及 | 源 |\n| --- | --- | --- | --- |\n| 序章 | 相遇 | 阿澈 | 序章 |\n\n## 术语表\n| 术语 | 定义 | 同义 / 禁用写法 | 源 |\n| --- | --- | --- | --- |\n| 灵印 | 印记 | 灵纹 / — | 第1章 |\n\n## 数值表\n| 对象 | 属性 | 值 | 引用路径 | 单位 | 来源 |\n| --- | --- | --- | --- | --- | --- |\n| 阿澈 | 灵力 | 1～9 | 数值表 | 级 | 第2章 |\n| D | 威力 | 10 | 数值表 | 点 | 第2章 |\n| C | 威力 | 20 | 数值表 | 点 | 第2章 |\n| B | 威力 | 30 | 数值表 | 点 | 第2章 |\n| 单人 | 上限 | 50 | 数值表 | 点 | 第2章 |\n| 双人 | 上限 | 100 | 数值表 | 点 | 第2章 |\n\n- 阶梯单调：威力：D < C < B\n- 倍数关系：双人|上限 = 2 × 单人|上限\n",
  );

  const fictionBad = path.join(root, "fiction-bad");
  fs.mkdirSync(fictionBad);
  for (const f of ["00_选题卡.md", "01_素材账本.md", "03_变更与缺口.md"]) {
    fs.writeFileSync(path.join(fictionBad, f), fs.readFileSync(path.join(good, f)));
  }
  fs.writeFileSync(
    path.join(fictionBad, "02_设定表.md"),
    fs.readFileSync(path.join(fiction, "02_设定表.md"), "utf8").replace("kin_of", "sister_of"),
  );

  const numbersBad = path.join(root, "numbers-bad");
  fs.mkdirSync(numbersBad);
  for (const f of ["00_选题卡.md", "01_素材账本.md", "03_变更与缺口.md"]) {
    fs.writeFileSync(path.join(numbersBad, f), fs.readFileSync(path.join(good, f)));
  }
  let badNum = fs.readFileSync(path.join(fiction, "02_设定表.md"), "utf8");
  badNum = badNum.replace(
    "| 阿澈 | 灵力 | 1～9 | 数值表 | 级 | 第2章 |",
    "| 阿澈 | 灵力 | 1～9 | 数值表 | 级 | 第2章 |\n| 阿澈 | 灵力 | 9～1 | 数值表 | 点 | 第3章 |",
  );
  badNum = badNum.replace("| C | 威力 | 20 |", "| C | 威力 | 30 |");
  badNum = badNum.replace("| B | 威力 | 30 |", "| B | 威力 | 20 |");
  badNum = badNum.replace("| 双人 | 上限 | 100 |", "| 双人 | 上限 | 90 |");
  fs.writeFileSync(path.join(numbersBad, "02_设定表.md"), badNum);

  const located = path.join(root, "located");
  const locatedSrc = path.join(located, "src");
  fs.mkdirSync(locatedSrc, { recursive: true });
  fs.writeFileSync(path.join(locatedSrc, "app.cs"), "// line1\nclass App {\n// line3\na | b\n<TextBlock Text=\"蓝图\" />\n");
  for (const f of ["00_选题卡.md", "03_变更与缺口.md"]) {
    fs.writeFileSync(path.join(located, f), fs.readFileSync(path.join(good, f)));
  }
  fs.writeFileSync(
    path.join(located, "01_素材账本.md"),
    `# 素材账本 · 定位测试\n\n## 源表\n| 源表名 | 实际位置 | 主键口径 |\n| --- | --- | --- |\n| repo | ${locatedSrc.replace(/\\/g, "/")} | 文件:行 |\n\n## Q1 · 测试\n\n| ID | 断言 | 定位 | 状态 | 证据 | 矛盾 |\n| --- | --- | --- | --- | --- | --- |\n| Q1-01 | 应用类名是 App | repo:app.cs:2 | 一手已核 | class App { | — |\n| Q1-02 | 管道符不会打断表格 | repo:app.cs:4 | 一手已核 | a \\| b | — |\n| Q1-03 | XAML 整行证据能命中 | repo:app.cs:5 | 一手已核 | <TextBlock Text="蓝图" /> | — |\n`,
  );

  const locatedBad = path.join(root, "located-bad");
  const locatedBadSrc = path.join(locatedBad, "src");
  fs.mkdirSync(locatedBadSrc, { recursive: true });
  fs.writeFileSync(path.join(locatedBadSrc, "app.cs"), "// line1\nclass App {\n// line3\n");
  for (const f of ["00_选题卡.md", "03_变更与缺口.md"]) {
    fs.writeFileSync(path.join(locatedBad, f), fs.readFileSync(path.join(good, f)));
  }
  fs.writeFileSync(
    path.join(locatedBad, "01_素材账本.md"),
    `# 素材账本 · 定位测试\n\n## 源表\n| 源表名 | 实际位置 | 主键口径 |\n| --- | --- | --- |\n| repo | ${locatedBadSrc.replace(/\\/g, "/")} | 文件:行 |\n\n## Q1 · 测试\n\n| ID | 断言 | 定位 | 状态 | 证据 | 矛盾 |\n| --- | --- | --- | --- | --- | --- |\n| Q1-01 | 应用类名是 App | repo:app.cs:99 | 一手已核 | class App { | — |\n`,
  );

  const locatedEvidence = path.join(root, "located-evidence");
  const locatedEvidenceSrc = path.join(locatedEvidence, "src");
  fs.mkdirSync(locatedEvidenceSrc, { recursive: true });
  fs.writeFileSync(path.join(locatedEvidenceSrc, "app.cs"), "// line1\nclass App {\n// line3\n");
  for (const f of ["00_选题卡.md", "03_变更与缺口.md"]) {
    fs.writeFileSync(path.join(locatedEvidence, f), fs.readFileSync(path.join(good, f)));
  }
  fs.writeFileSync(
    path.join(locatedEvidence, "01_素材账本.md"),
    `# 素材账本 · 证据测试\n\n## 源表\n| 源表名 | 实际位置 | 主键口径 |\n| --- | --- | --- |\n| repo | ${locatedEvidenceSrc.replace(/\\/g, "/")} | 文件:行 |\n\n## Q1 · 测试\n\n| ID | 断言 | 定位 | 状态 | 证据 | 矛盾 |\n| --- | --- | --- | --- | --- | --- |\n| Q1-01 | 应用类名是 App | repo:app.cs:2 | 一手已核 | 这段字在源码里并不存在 | — |\n`,
  );

  const functions = path.join(root, "functions");
  fs.mkdirSync(path.join(functions, "_work"), { recursive: true });
  for (const f of ["00_选题卡.md", "01_素材账本.md", "03_变更与缺口.md"]) {
    fs.writeFileSync(path.join(functions, f), fs.readFileSync(path.join(good, f)));
  }
  fs.writeFileSync(
    path.join(functions, "_work", "功能清单.md"),
    "# 功能清单 · 测试\n\n| 功能 | 路径 | 体量 | 对外入口 | 要回答的 Q | 谁读 |\n| --- | --- | --- | --- | --- | --- |\n| 安装与首次启动 | App.cs、MainWindow.cs | 2 个文件 | command: | Q1 | 主线 |\n| Services/AppSettingsService.cs | Services/ | 1 个文件 | config: | Q9 | 主线 |\n",
  );

  const outline = path.join(root, "outline");
  fs.mkdirSync(path.join(outline, "_work"), { recursive: true });
  for (const f of ["00_选题卡.md", "01_素材账本.md", "03_变更与缺口.md"]) {
    fs.writeFileSync(path.join(outline, f), fs.readFileSync(path.join(good, f)));
  }
  fs.writeFileSync(
    path.join(outline, "_work", "功能清单.md"),
    "# 功能清单 · 测试\n\n| 功能 | 涉及文件 | 体量 | 对外入口 | 要回答的 Q | 谁读 |\n| --- | --- | --- | --- | --- | --- |\n| 安装 | a.cs、b.cs | 2 个文件 | command: | Q1 | 主线 |\n",
  );
  fs.writeFileSync(
    path.join(outline, "_work", "目录规划.md"),
    "# 目录规划 · 测试\n\n| 编号 | 标题 | 类型 | 要回答的问题 | 对应功能 | 账本 ID | 证据缺口 |\n| --- | --- | --- | --- | --- | --- | --- |\n| 1 | 安装 | 教程 | 怎么装 | 安装 | Q1-01 | 截图 |\n| 2 | 素材库 | 最佳实践 | 怎么用 | 安装 | Q9-01 | — |\n",
  );

  return { root, good, bad, plugin, fiction, fictionBad, numbersBad, located, locatedSrc, locatedBad, locatedBadSrc, locatedEvidence, locatedEvidenceSrc, functions, outline };
}

function selftest() {
  const fx = fixtures();
  const assertions = [];
  try {
    const goodRun = runCheck(fx.good, {});
    const badRun = runCheck(fx.bad, {});
    const pluginRun = runCheck(fx.plugin, { profile: "plugin" });
    const noMatrix = runCheck(fx.good, { profile: "plugin" });
    const ficRun = runCheck(fx.fiction, { profile: "fiction" });
    const ficBadRun = runCheck(fx.fictionBad, { profile: "fiction" });
    const numBadRun = runCheck(fx.numbersBad, { profile: "fiction" });
    const numIds = new Set(numBadRun.list.map((i) => i.id));
    const locatedGood = runCheck(fx.located, { src: fx.locatedSrc });
    const locatedBad = runCheck(fx.locatedBad, { src: fx.locatedBadSrc });
    const locatedEvidence = runCheck(fx.locatedEvidence, { src: fx.locatedEvidenceSrc });
    const functionsRun = runCheck(fx.functions, {});
    const outlineRun = runCheck(fx.outline, {});
    const goodMajor = goodRun.list.filter((i) => i.level === "major").length;
    const badMajor = badRun.list.filter((i) => i.level === "major").length;
    const pluginMajor = pluginRun.list.filter((i) => i.level === "major").length;
    const noMatrixMajor = noMatrix.list.filter((i) => i.level === "major").length;
    const ficMajor = ficRun.list.filter((i) => i.level === "major").length;

    assertions.push(["合法专题 major=0", goodMajor === 0]);
    assertions.push(["非法状态被拦", badMajor > 0]);
    assertions.push(["缺缺口节被拦", badRun.list.some((i) => i.id === "WCV-GAP-01")]);
    assertions.push(["插件专题 major=0", pluginMajor === 0]);
    assertions.push(["plugin profile 缺矩阵被拦", noMatrixMajor > 0]);
    assertions.push(["虚构类合法 major=0", ficMajor === 0]);
    assertions.push(["闭集外的关系被拦", ficBadRun.list.some((i) => i.id === "WCV-FIC-02")]);
    assertions.push(["区间倒置被拦", numIds.has("WCV-NUM-01")]);
    assertions.push(["单位冲突被拦", numIds.has("WCV-NUM-02")]);
    assertions.push(["阶梯/倍数被拦", numIds.has("WCV-NUM-03")]);
    assertions.push(["定位核对通过", locatedGood.list.filter((i) => i.level === "major").length === 0]);
    assertions.push(["XAML 整行证据不误报", !locatedGood.list.some((i) => i.id === "WCV-EVID-02")]);
    assertions.push(["行号越界被拦", locatedBad.list.some((i) => i.id === "WCV-LOC-06")]);
    assertions.push(["证据不命中被提示", locatedEvidence.list.some((i) => i.id === "WCV-EVID-02")]);
    assertions.push(["功能名像路径被提示", functionsRun.list.some((i) => i.id === "WCV-FUNC-03")]);
    assertions.push(["功能清单引用不存在的 Q 被提示", functionsRun.list.some((i) => i.id === "WCV-FUNC-05")]);
    assertions.push(["目录类型不在四类被提示", outlineRun.list.some((i) => i.id === "WCV-OUT-05")]);
    assertions.push(["目录引用不存在的账本 ID 被提示", outlineRun.list.some((i) => i.id === "WCV-OUT-08")]);

    const failed = assertions.filter(([, ok]) => !ok);
    if (failed.length) {
      for (const [name] of assertions) console.log(`${name}: ${failed.some(([n]) => n === name) ? "FAIL" : "ok"}`);
      console.error(`selftest: FAIL (${failed.length} failed of ${assertions.length})`);
      return 1;
    }
    console.log(`selftest: OK (${assertions.length} assertions, 11 fixtures)`);
    return 0;
  } finally {
    fs.rmSync(fx.root, { recursive: true, force: true });
  }
}

function main(argv) {
  let topic = null;
  const opts = {};
  let mode = "check";
  for (let k = 0; k < argv.length; k++) {
    const a = argv[k];
    if (a === "--help" || a === "-h") mode = "help";
    else if (a === "--selftest") mode = "selftest";
    else if (a === "--implemented") mode = "implemented";
    else if (a === "--profile") opts.profile = argv[++k];
    else if (a === "--docs") opts.docs = argv[++k];
    else if (a === "--src") opts.src = argv[++k];
    else if (a === "--stats") opts.stats = true;
    else if (a === "--expect-entries") opts.expectEntries = Number(argv[++k]);
    else if (a.startsWith("--")) {
      console.error(`unknown option ${a}`);
      return 2;
    } else if (!topic) topic = a;
    else {
      console.error(`unexpected argument ${a}`);
      return 2;
    }
  }

  if (mode === "help") {
    console.log(usage());
    return 0;
  }
  if (mode === "selftest") return selftest();
  if (mode === "implemented") {
    for (const [id, level, desc] of RULES) console.log(`${id}  ${level.padEnd(8)}  ${desc}`);
    console.log(`implemented: ${RULES.length} rules (v${VERSION})`);
    return 0;
  }
  if (!topic) {
    console.error(usage());
    return 2;
  }
  const { list, entries, byStatus } = runCheck(topic, opts);
  const code = report(list);
  if (opts.stats) {
    const dist = STATUS.map((s) => `${s}=${byStatus[s] || 0}`).join(" ");
    console.log(`stats: entries=${entries} · ${dist}`);
  }
  return code;
}

function usage() {
  return [
    `wiki-collect-v2 checker v${VERSION}`,
    "usage: node check.mjs <topic> [--profile plugin|fiction|generic] [--src <项目根>] [--docs <dir>] [--expect-entries N] [--stats]",
    "       node check.mjs --selftest | --implemented | --help",
    "exit: 0 ok, 1 major, 2 usage",
  ].join("\n");
}

process.exitCode = main(process.argv.slice(2));
