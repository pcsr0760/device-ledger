/* 设备登记管理系统 · 测试执行器
 * 用法：
 *   node tests/run-tests.mjs            # 用 Chrome 跑全部自检
 *   node tests/run-tests.mjs --browser=edge
 *   node tests/run-tests.mjs --phase=P1 # 只跑某阶段（自检套件内按前缀过滤）
 */
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import { existsSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const APP = path.join(ROOT, "index.html");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EDGE = process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

const args = process.argv.slice(2);
const browserArg = (args.find((a) => a.startsWith("--browser=")) || "--browser=chrome").split("=")[1];
const phaseArg = (args.find((a) => a.startsWith("--phase=")) || "").split("=")[1] || "";
const windowArg = (args.find((a) => a.startsWith("--window=")) || "--window=1280x900").split("=")[1];

const browser = browserArg === "edge" ? EDGE : CHROME;
if (!existsSync(browser)) {
  console.error(`找不到浏览器：${browser}`);
  process.exit(2);
}
if (!existsSync(APP)) {
  console.error(`找不到应用文件：${APP}`);
  process.exit(2);
}

const profile = path.join(os.tmpdir(), "ledger-test-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7));
const baseUrl = pathToFileURL(APP).href;
const url = `${baseUrl}?selftest=1&cb=${Date.now()}${phaseArg ? "&phase=" + encodeURIComponent(phaseArg) : ""}`;

const chromeArgs = [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-extensions",
  "--allow-file-access-from-files",
  "--user-data-dir=" + profile,
  "--window-size=" + windowArg.replace("x", ","),
  "--virtual-time-budget=20000",
  "--dump-dom",
  url
];

function run() {
  return new Promise((resolve) => {
    const started = Date.now();
    execFile(browser, chromeArgs, { maxBuffer: 1024 * 1024 * 64, timeout: 120000 }, (err, stdout) => {
      resolve({ err, stdout: String(stdout || ""), ms: Date.now() - started });
    });
  });
}

function extract(dom) {
  const m = dom.match(/<pre[^>]*id="selftest-json"[^>]*data-b64="([^"]+)"/);
  if (m) {
    try {
      return JSON.parse(Buffer.from(m[1], "base64").toString("utf8"));
    } catch (e) {
      return { parseError: e.message };
    }
  }
  return null;
}

const { err, stdout, ms } = await run();
try { rmSync(profile, { recursive: true, force: true }); } catch {}

if (/<title>SELFTEST LOAD ERROR<\/title>/.test(stdout)) {
  console.error("✗ 自检脚本加载失败：tests/selftest.js 未被加载");
  process.exit(2);
}

const report = extract(stdout);
if (!report) {
  console.error("✗ 未从页面拿到测试结果（可能是脚本异常或页面未完成加载）");
  console.error(`  浏览器：${path.basename(browser)}  耗时：${ms}ms`);
  if (err) console.error("  进程错误：" + err.message);
  const snippet = stdout.replace(/\s+/g, " ").slice(0, 1200);
  console.error("  DOM 片段：" + snippet);
  process.exit(2);
}
if (report.parseError) {
  console.error("✗ 结果解析失败：" + report.parseError);
  process.exit(2);
}

const cases = phaseArg
  ? report.cases.filter((c) => c.id.startsWith(phaseArg + "-"))
  : report.cases;
const failed = cases.filter((c) => !c.ok);

const label = `${path.basename(browser, ".exe")} 窗口${windowArg} ${phaseArg || "全部阶段"}`;
console.log("");
console.log(`设备登记管理系统 · 自检（${label}）  ${ms}ms`);
console.log("─".repeat(64));
for (const c of cases) {
  console.log(`${c.ok ? "✓" : "✗"} ${c.id}  ${c.name}${c.ok ? "" : "\n      → " + c.detail}`);
}
console.log("─".repeat(64));
console.log(`通过 ${cases.length - failed.length}/${cases.length}${report.errors && report.errors.length ? "  运行时错误：" + report.errors.length : ""}`);
if (report.errors && report.errors.length) {
  for (const e of report.errors) console.log("  ! " + e);
}
if (failed.length) {
  console.error(`✗ 有 ${failed.length} 项未通过`);
  process.exit(1);
}
console.log("✓ 全部通过");
process.exit(0);
