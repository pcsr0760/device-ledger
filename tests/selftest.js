/* 设备登记管理系统 · 自检套件
 * 由 index.html?selftest=1 加载。
 * 只使用 window.__ledger 暴露的接口与真实 DOM，不修改产品逻辑。
 */
(function () {
  "use strict";
  var L = window.__ledger;
  var cases = [];
  var runtimeErrors = [];

  window.addEventListener("error", function (e) { runtimeErrors.push(String(e.message || e)); });
  var origError = console.error;
  console.error = function () {
    runtimeErrors.push(Array.prototype.slice.call(arguments).join(" "));
    origError.apply(console, arguments);
  };

  function T(id, name, fn) {
    try {
      var r = fn();
      cases.push({ id: id, name: name, ok: r !== false, detail: typeof r === "string" ? r : "" });
    } catch (e) {
      cases.push({ id: id, name: name, ok: false, detail: String((e && e.message) || e) });
    }
  }
  function eq(actual, expected, label) {
    var a = JSON.stringify(actual), b = JSON.stringify(expected);
    if (a !== b) throw new Error((label ? label + "：" : "") + "期望 " + b + "，实际 " + a);
  }
  function ok(cond, label) { if (!cond) throw new Error(label || "断言失败"); }
  function reset() {
    L.resetAll();
    document.getElementById("storage-banner").hidden = true;
    document.getElementById("toast-root").innerHTML = "";
    document.getElementById("modal-root").innerHTML = "";
    document.getElementById("drawer-root").innerHTML = "";
  }
  function fireHash() { window.dispatchEvent(new Event("hashchange")); }
  function go(route) { location.hash = "#/" + route; fireHash(); }

  /* ---------------- P0 骨架 ---------------- */
  T("P0-01", "首次启动生成 5 个默认登记项", function () {
    reset();
    var labels = L.state.fields.map(function (f) { return f.label; });
    eq(labels, ["设备类型", "使用人", "IP地址", "所属部门", "所属分部"]);
    ok(L.state.fields.every(function (f) { return f.enabled && f.builtin; }), "默认项应全部启用且为内置");
    ok(L.state.fields[0].required, "设备名称必须必填");
    eq(L.state.devices.length, 0);
  });

  T("P0-02", "默认登记项写入本地存储", function () {
    var raw = localStorage.getItem("deviceLedger.fields");
    ok(!!raw, "fields 应已写入");
    eq(JSON.parse(raw).length, 5);
  });

  T("P0-03", "提交后重新读取数据仍在", function () {
    reset();
    var r = L.commit(function (s) {
      s.devices.push({ id: "d-test-1", values: { name: "测试机", user: "张三" }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    });
    ok(r.ok, "提交应成功");
    var reloaded = L.core.readState(L.store);
    eq(reloaded.devices.length, 1);
    eq(reloaded.devices[0].values.name, "测试机");
    ok(!!L.state.meta.lastSavedAt, "应记录最近保存时间");
  });

  T("P0-04", "写入失败时回滚且提示", function () {
    reset();
    var before = JSON.stringify(L.state.devices);
    var original = localStorage.setItem;
    localStorage.setItem = function () { throw new Error("quota exceeded"); };
    var r = L.commit(function (s) { s.devices.push({ id: "x", values: { name: "不该存在" } }); });
    localStorage.setItem = original;
    ok(!r.ok, "写入失败应返回 ok:false");
    eq(JSON.stringify(L.state.devices), before, "内存状态不应改变");
    ok(!document.getElementById("storage-banner").hidden, "应显示存储失败横幅");
    var reloaded = L.core.readState(L.store);
    eq(reloaded.devices.length, 0, "磁盘数据不应被部分写入");
  });

  T("P0-05", "路由切换与导航高亮", function () {
    reset();
    go("manage");
    eq(L.ui.route, "manage");
    eq(document.getElementById("page-title").textContent, "设备管理");
    var active = document.querySelector(".nav-item.active");
    ok(active && active.getAttribute("data-nav") === "manage", "设备管理应高亮");
  });

  T("P0-06", "未知路由回到首页", function () {
    location.hash = "#/not-exist";
    fireHash();
    eq(L.ui.route, "home");
    eq(document.getElementById("page-title").textContent, "首页总览");
  });

  T("P0-07", "toast 提示可显示", function () {
    reset();
    L.toast("已保存");
    var t = document.querySelector("#toast-root .toast");
    ok(!!t, "应出现提示条");
    eq(t.textContent, "已保存");
  });

  T("P0-08", "弹窗可打开并可关闭", function () {
    var m = L.openModal({ title: "测试弹窗", body: "<p>内容</p>", actions: [{ key: "ok", label: "好", kind: "primary" }] });
    ok(document.querySelector(".modal-mask"), "应出现弹窗");
    eq(document.querySelector(".modal-head h2").textContent, "测试弹窗");
    L.closeTopModal();
    ok(!document.querySelector(".modal-mask"), "弹窗应关闭");
  });

  T("P0-09", "侧栏总台数展示", function () {
    reset();
    eq(document.getElementById("sb-total").textContent, "共 0 台");
  });

  T("P0-10", "高亮渲染对 HTML 安全", function () {
    var html = L.core.renderHighlighted("<b>abc</b>", ["b"]);
    ok(html.indexOf("&lt;") === 0, "开头尖括号应被转义");
    ok(html.indexOf("&gt;") > 0, "结尾尖括号应被转义");
    ok(html.indexOf("<b>") < 0 && html.indexOf("</b>") < 0, "不得输出原始标签");
    ok(html.indexOf("<mark>b</mark>") > 0, "命中词应高亮");
  });

  T("P0-11", "布局骨架完整", function () {
    ok(document.getElementById("sidebar"), "侧栏应存在");
    eq(document.querySelectorAll("[data-nav]").length, 5);
    ok(document.getElementById("view"), "内容区应存在");
    ok(!document.getElementById("storage-banner") || document.getElementById("storage-banner").hidden, "正常时不应显示红色横幅");
  });

  T("P0-12", "运行期间无脚本错误", function () {
    eq(runtimeErrors, [], "不应有运行时错误");
  });

  /* ---------------- P1 登记项设置 ---------------- */
  T("P1-01", "设置页显示默认项且设备名称锁定", function () {
    reset();
    go("settings");
    var rows = document.querySelectorAll("[data-row-field]");
    eq(rows.length, 5);
    var nameRow = document.querySelector('[data-row-field="fd_type"]');
    ok(nameRow.textContent.indexOf("设备类型") >= 0, "应包含设备类型");
    eq(nameRow.querySelectorAll("[data-act='field-toggle']").length, 0, "设备名称不应有停用按钮");
    eq(nameRow.querySelectorAll("[data-act='field-edit']").length, 0, "设备名称不应有改名按钮");
    eq(nameRow.querySelectorAll("[data-act='field-delete']").length, 1, "设备名称应可删除");
    var userRow = document.querySelector('[data-row-field="fd_user"]');
    ok(userRow.querySelector("[data-act='field-toggle']"), "使用人应有停用按钮");
    eq(userRow.querySelectorAll("[data-act='field-delete']").length, 1, "默认项也应可删除");
  });

  T("P1-02", "新增自定义登记项并持久化", function () {
    reset();
    var r = L.ops.addField({ label: "设备型号", type: "text", required: false });
    ok(r.ok, r.errors ? JSON.stringify(r.errors) : "新增应成功");
    L.refresh();
    go("settings");
    eq(document.querySelectorAll("[data-row-field]").length, 6);
    var last = document.querySelectorAll("[data-row-field]")[5];
    ok(last.textContent.indexOf("设备型号") >= 0);
    var reloaded = L.core.readState(L.store);
    eq(reloaded.fields.length, 6);
    var added = reloaded.fields.filter(function (f) { return f.label === "设备型号"; })[0];
    ok(!!added, "应能读回新增的登记项");
    ok(added.key.indexOf("f_") === 0, "自定义项 key 应以 f_ 开头");
  });

  T("P1-03", "重名登记项被拦截", function () {
    reset();
    L.ops.addField({ label: "设备型号", type: "text" });
    var r = L.ops.addField({ label: "设备型号", type: "text" });
    ok(!r.ok, "重名应失败");
    ok(r.errors && r.errors.label, "应给出名称错误");
  });

  T("P1-04", "空名称与超长名称被拦截", function () {
    reset();
    ok(!L.ops.addField({ label: "   ", type: "text" }).ok, "空名称应失败");
    ok(!L.ops.addField({ label: "一二三四五六七八九十一二三四五六七八九十一", type: "text" }).ok, "21 字应失败");
    ok(L.ops.addField({ label: "一二三四五六七八九十一二三四五六七八九十", type: "text" }).ok, "20 字应成功");
  });

  T("P1-05", "下拉类型必须有选项", function () {
    reset();
    ok(!L.ops.addField({ label: "状态", type: "select", options: ["  "] }).ok, "空选项应失败");
    var r = L.ops.addField({ label: "状态", type: "select", options: ["在用", "报废"] });
    ok(r.ok, "有选项应成功");
    eq(r.field.options, ["在用", "报废"]);
  });

  T("P1-06", "非法类型被拦截", function () {
    reset();
    var r = L.ops.addField({ label: "坏类型", type: "bogus" });
    ok(!r.ok);
  });

  T("P1-07", "上移改变顺序并持久化", function () {
    reset();
    var a = L.ops.addField({ label: "甲", type: "text" }).field;
    var b = L.ops.addField({ label: "乙", type: "text" }).field;
    ok(b.order > a.order, "乙初始应在甲之后");
    var r = L.ops.moveField(b.id, -1);
    ok(r.ok, "上移应成功");
    var reloaded = L.core.readState(L.store);
    var rb = reloaded.fields.filter(function (f) { return f.id === b.id; })[0];
    var ra = reloaded.fields.filter(function (f) { return f.id === a.id; })[0];
    ok(rb.order < ra.order, "乙应排到甲之前");
  });

  T("P1-08", "自定义项可以移到默认项之间", function () {
    reset();
    var c = L.ops.addField({ label: "丙", type: "text" }).field;
    var r = L.ops.moveField(c.id, -1);
    ok(r.ok, "应允许跨分组移动");
    ok(L.ops.fieldById(c.id).order < c.order);
  });

  T("P1-09", "停用与启用登记项", function () {
    reset();
    var r = L.ops.toggleField("fd_user");
    ok(r.ok && r.enabled === false);
    eq(L.core.readState(L.store).fields.filter(function (f) { return f.key === "user"; })[0].enabled, false);
    var r2 = L.ops.toggleField("fd_user");
    ok(r2.ok && r2.enabled === true);
  });

  T("P1-10", "默认项可以删除，设备名称不可改名或停用", function () {
    reset();
    ok(!L.ops.toggleField("fd_name").ok, "不应允许停用设备名称");
    var r = L.ops.deleteField("fd_user");
    ok(r.ok, "默认项应可删除");
    eq(L.state.fields.filter(function (f) { return f.key === "user"; }).length, 0);
    go("settings");
    ok(document.querySelector('[data-row-field="fd_type"] [data-act="field-delete"]'), "设备名称应有删除按钮");
  });

  T("P1-11", "删除自定义项连带清除数据", function () {
    reset();
    var f = L.ops.addField({ label: "设备型号", type: "text" }).field;
    L.commit(function (s) {
      s.devices.push({ id: "d1", values: { name: "主机", [f.key]: "ThinkPad" }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      s.devices.push({ id: "d2", values: { name: "打印机", [f.key]: "" }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    });
    var r = L.ops.deleteField(f.id);
    ok(r.ok);
    eq(r.affected, 1, "应统计出 1 台受影响");
    eq(L.state.devices[0].values[f.key], undefined);
    eq(L.core.readState(L.store).fields.filter(function (x) { return x.id === f.id; }).length, 0);
  });

  T("P1-12", "设置页操作入口齐全", function () {
    reset();
    go("settings");
    ok(document.querySelector("[data-act='field-add']"), "应有新增按钮");
    ok(document.querySelector("[data-act='field-up']"), "应有上移按钮");
    ok(document.querySelector("[data-act='field-down']"), "应有下移按钮");
    ok(document.querySelector("[data-act='field-toggle']"), "应有停用按钮");
    eq(document.querySelectorAll(".badge-builtin").length, 0, "不应再有默认标记");
  });

  /* ---------------- P2 设备登记 ---------------- */
  function setField(key, val) {
    var el = document.querySelector('[data-field="' + key + '"]');
    ok(!!el, "找不到字段 " + key);
    el.value = val;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return el;
  }
  function clickAct(name) {
    var el = document.querySelector('[data-act="' + name + '"]');
    ok(!!el, "找不到按钮 " + name);
    el.click();
  }

  T("P2-01", "登记表单显示默认五项且部门分部同一行", function () {
    reset();
    go("register");
    ["name", "user", "ip", "dept", "division"].forEach(function (k) {
      ok(document.querySelector('[data-field="' + k + '"]'), "缺少字段 " + k);
    });
    var dept = document.querySelector('[data-field="dept"]');
    var div = document.querySelector('[data-field="division"]');
    eq(dept.closest(".form-row"), div.closest(".form-row"), "部门与分部应在同一行");
    ok(document.querySelector('[data-act="register-save"]'), "应有保存按钮");
  });

  T("P2-02", "设备名称必填校验", function () {
    reset();
    go("register");
    clickAct("register-save");
    eq(L.state.devices.length, 0, "不应保存");
    ok(!document.getElementById("storage-banner") || document.getElementById("storage-banner").hidden);
    var nameInput = document.querySelector('[data-field="name"]');
    ok(nameInput.classList.contains("invalid"), "设备名称应标红");
    var err = document.querySelector('[data-err-for="name"]');
    ok(err && !err.hidden, "应显示错误提示");
    ok(document.querySelector("#toast-root .toast"), "应有错误提示条");
  });

  T("P2-03", "名称超长被拦截", function () {
    reset();
    go("register");
    setField("name", new Array(102).join("测"));
    clickAct("register-save");
    eq(L.state.devices.length, 0);
    var err = document.querySelector('[data-err-for="name"]');
    ok(err.textContent.indexOf("100") > 0, "应提示最多 100 字");
  });

  T("P2-04", "纯空格名称视为未填写", function () {
    reset();
    go("register");
    setField("name", "     ");
    clickAct("register-save");
    eq(L.state.devices.length, 0);
    ok(document.querySelector('[data-err-for="name"]').textContent.indexOf("请填写") >= 0);
  });

  T("P2-05", "保存成功后清空、提示并持久化", function () {
    reset();
    go("register");
    setField("name", "  三楼打印机  ");
    setField("user", "张三");
    setField("ip", "192.168.1.21");
    setField("dept", "行政部");
    setField("division", "总部");
    clickAct("register-save");
    eq(L.state.devices.length, 1);
    eq(L.state.devices[0].values.name, "三楼打印机", "首尾空格应被去掉");
    eq(document.getElementById("sb-total").textContent, "共 1 台");
    eq(document.querySelector('[data-field="name"]').value, "", "表单应清空");
    eq(L.ui.route, "register", "应停留在登记页");
    var t = document.querySelector("#toast-root .toast");
    ok(t && t.textContent === "已保存", "应提示已保存");
    eq(L.core.readState(L.store).devices.length, 1, "应已写入本地存储");
    eq(document.activeElement, document.querySelector('[data-field="name"]'), "光标应回到设备名称");
  });

  T("P2-06", "部门输入时出现自定义下拉建议并可选择", function () {
    reset();
    L.ops.addDevice({ name: "A", dept: "行政部", division: "总部" });
    go("register");
    var input = document.querySelector('[data-field="dept"]');
    input.focus();
    var list = document.querySelector('[data-combo-list="dept"]');
    ok(list && !list.hidden, "聚焦后应展开建议列表");
    ok(list.textContent.indexOf("行政部") >= 0, "列表应包含历史值");
    var item = list.querySelector('.combo-item[data-value="行政部"]');
    ok(!!item, "应有可点击的建议项");
    item.click();
    eq(input.value, "行政部");
    ok(list.hidden, "选择后应收起");
    eq(L.ui.form.values.dept, "行政部", "选中值应写入表单");
  });

  T("P2-17", "部门下拉支持过滤、键盘与点击外部关闭", function () {
    reset();
    L.ops.addDevice({ name: "A", dept: "行政部", division: "总部" });
    L.ops.addDevice({ name: "B", dept: "技术部", division: "总部" });
    go("register");
    var input = document.querySelector('[data-field="dept"]');
    input.focus();
    input.value = "技";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    var list = document.querySelector('[data-combo-list="dept"]');
    ok(list.textContent.indexOf("技术部") >= 0);
    ok(list.textContent.indexOf("行政部") < 0, "不匹配的项应被过滤");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    eq(input.value, "技术部", "回车应选中高亮项");
    input.focus();
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    eq(list.hidden, true, "Esc 应收起列表");
    input.focus();
    input.blur();
    input.focus();
    ok(!list.hidden, "重新聚焦应再次展开");
    document.body.click();
    ok(list.hidden, "点击外部应收起");
  });

  T("P2-07", "IP 重复显示提示但不阻止保存", function () {
    reset();
    L.ops.addDevice({ name: "老设备", ip: "10.0.0.1" });
    go("register");
    setField("name", "新设备");
    setField("ip", "10.0.0.1");
    var warn = document.querySelector("[data-ip-warn]");
    ok(!warn.hidden, "应显示重复提示");
    ok(warn.textContent.indexOf("老设备") >= 0, "提示里应包含已有设备名");
    clickAct("register-save");
    ok(document.querySelector(".modal-mask"), "重复 IP 应弹出确认");
    document.querySelector('[data-modal-action="ok"]').click();
    eq(L.state.devices.length, 2, "确认后应保存");
  });

  T("P2-08", "自定义项显示在扩展信息分组", function () {
    reset();
    var f = L.ops.addField({ label: "设备型号", type: "text" }).field;
    go("register");
    var titles = Array.prototype.map.call(document.querySelectorAll(".section-title"), function (e) { return e.textContent; });
    ok(titles.indexOf("扩展信息") >= 0, "应有扩展信息分组");
    ok(document.querySelector('[data-field="' + f.key + '"]'), "应渲染自定义项输入框");
  });

  T("P2-09", "无自定义项时不显示扩展信息", function () {
    reset();
    go("register");
    var titles = Array.prototype.map.call(document.querySelectorAll(".section-title"), function (e) { return e.textContent; });
    eq(titles.indexOf("扩展信息"), -1);
  });

  T("P2-10", "停用的登记项不出现在表单", function () {
    reset();
    L.ops.toggleField("fd_user");
    go("register");
    eq(document.querySelector('[data-field="user"]'), null);
    ok(document.querySelector('[data-field="name"]'), "设备名称仍应显示");
  });

  T("P2-11", "有内容时离开会确认，取消后内容保留", function () {
    reset();
    go("register");
    setField("name", "未保存的设备");
    eq(L.ui.dirty, true, "应标记为未保存");
    L.navigate("home");
    ok(document.querySelector(".modal-mask"), "应弹出离开确认");
    ok(document.querySelector(".modal-body").textContent.indexOf("还没有保存") >= 0);
    document.querySelector('[data-modal-action="cancel"]').click();
    ok(!document.querySelector(".modal-mask"), "确认框应关闭");
    eq(L.ui.route, "register", "应留在登记页");
    eq(document.querySelector('[data-field="name"]').value, "未保存的设备", "内容应保留");
  });

  T("P2-12", "确认离开后内容丢弃并跳转", function () {
    reset();
    go("register");
    setField("name", "要放弃的设备");
    L.navigate("home");
    document.querySelector('[data-modal-action="ok"]').click();
    fireHash();
    eq(L.ui.route, "home");
    eq(L.ui.dirty, false);
    go("register");
    eq(document.querySelector('[data-field="name"]').value, "");
  });

  T("P2-13", "数字/日期/下拉/必填类型校验", function () {
    reset();
    var n = L.ops.addField({ label: "数量", type: "number" }).field;
    var d = L.ops.addField({ label: "购置日期", type: "date" }).field;
    var s = L.ops.addField({ label: "使用状态", type: "select", options: ["在用", "停用"], required: true }).field;
    var r1 = L.ops.addDevice({ name: "X", [n.key]: "abc" });
    ok(!r1.ok && r1.errors[n.key], "数字项应拒绝字母");
    var r2 = L.ops.addDevice({ name: "X", [d.key]: "2026-13-45" });
    ok(!r2.ok && r2.errors[d.key], "日期项应拒绝非法日期");
    var r3 = L.ops.addDevice({ name: "X", [s.key]: "不存在" });
    ok(!r3.ok && r3.errors[s.key], "下拉项应拒绝非选项值");
    var r4 = L.ops.addDevice({ name: "X" });
    ok(!r4.ok && r4.errors[s.key], "必填下拉为空应拦截");
    var r5 = L.ops.addDevice({ name: "X", [n.key]: "12.5", [d.key]: "2026-12-05", [s.key]: "在用" });
    ok(r5.ok, "合法值应可保存");
    eq(L.state.devices[0].values[n.key], "12.5");
  });

  T("P2-14", "空表单取消不弹确认", function () {
    reset();
    go("register");
    clickAct("register-cancel");
    ok(!document.querySelector(".modal-mask"), "空表单不应弹确认");
    fireHash();
    eq(L.ui.route, "home");
  });

  /* ---------------- P3 设备管理 ---------------- */
  function seedFour() {
    reset();
    L.ops.addDevice({ name: "打印机A", user: "张三", ip: "10.0.0.1", dept: "行政部", division: "总部" });
    L.ops.addDevice({ name: "服务器B", user: "李四", ip: "10.0.0.2", dept: "技术部", division: "总部" });
    L.ops.addDevice({ name: "打印机C", user: "王五", ip: "10.0.0.3", dept: "行政部", division: "分公司A" });
    L.ops.addDevice({ name: "电脑D", user: "赵六", ip: "10.0.0.4", dept: "市场部", division: "分公司A" });
  }
  function treeNode(label) {
    var els = document.querySelectorAll("#nav-manage-sub .gt-node, #nav-manage-sub .gt-row");
    for (var i = 0; i < els.length; i++) {
      var l = els[i].querySelector(".gt-label");
      if (l && l.textContent === label) return els[i];
    }
    return null;
  }
  function pickNode(label) {
    var n = treeNode(label);
    ok(!!n, "找不到分组节点：" + label);
    n.click();
  }
  function pickDept(divLabel, deptLabel) {
    var div = treeNode(divLabel);
    ok(!!div, "找不到分部节点：" + divLabel);
    var rows = div.closest(".gt-div").querySelectorAll(".gt-dept-row");
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].querySelector(".gt-label").textContent === deptLabel) { rows[i].click(); return; }
    }
    ok(false, "找不到部门节点：" + deptLabel);
  }
  function tableRows() { return document.querySelectorAll("#manage-table-area tr[data-device-id]"); }
  function rowNames() {
    return Array.prototype.map.call(document.querySelectorAll("#manage-table-area tr[data-device-id] .cell-name"), function (e) { return e.textContent; });
  }
  function rowByName(name) {
    var rows = tableRows();
    for (var i = 0; i < rows.length; i++) {
      var c = rows[i].querySelector(".cell-name");
      if (c && c.textContent === name) return rows[i];
    }
    return null;
  }
  function titleText() { return document.getElementById("manage-title").textContent; }
  function mockClipboard() {
    var st = { value: null, original: navigator.clipboard };
    try {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: function (t) { st.value = t; return Promise.resolve(); } }
      });
    } catch (e) {}
    return st;
  }
  function restoreClipboard(st) {
    try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: st.original }); } catch (e) {}
  }

  T("P3-01", "左侧分组树与右侧表格联动", function () {
    seedFour();
    go("manage");
    ok(!!treeNode("全部设备"), "应有全部设备节点");
    eq(document.querySelectorAll("#nav-manage-sub .gt-div-row").length, 2, "应有 2 个分部节点");
    eq(tableRows().length, 4, "默认显示全部设备");
    ok(titleText().indexOf("全部设备") >= 0);
    ok(titleText().indexOf("共 4 台") >= 0);
    pickNode("总部");
    eq(tableRows().length, 2, "选中分部后只显示该分部设备");
    ok(titleText().indexOf("总部") >= 0);
    pickDept("总部", "行政部");
    eq(tableRows().length, 1, "选中部门后只显示该部门设备");
    ok(titleText().indexOf("总部 / 行政部") >= 0);
  });

  T("P3-02", "未填分部的设备出现在未分类节点", function () {
    seedFour();
    L.ops.addDevice({ name: "散机E", dept: "行政部" });
    go("manage");
    var labels = document.querySelectorAll("#nav-manage-sub .gt-div-row .gt-label");
    eq(labels[labels.length - 1].textContent, "未分类分部");
    pickNode("未分类分部");
    eq(tableRows().length, 1);
    ok(tableRows()[0].textContent.indexOf("散机E") >= 0);
  });

  T("P3-03", "有分部无部门时出现未分类部门", function () {
    reset();
    L.ops.addDevice({ name: "临时机", division: "总部" });
    go("manage");
    ok(!!treeNode("未分类部门"), "应有未分类部门节点");
    pickNode("未分类部门");
    eq(tableRows().length, 1);
  });

  T("P3-04", "分部节点可折叠且状态被记住", function () {
    seedFour();
    go("manage");
    treeNode("总部").querySelector(".gt-toggle").click();
    ok(treeNode("总部").closest(".gt-div").classList.contains("collapsed"), "应折叠");
    eq(getComputedStyle(treeNode("总部").closest(".gt-div").querySelector(".gt-children")).display, "none");
    ok(Object.keys(L.state.prefs.collapsed).length > 0, "折叠状态应被记录");
    go("home");
    go("manage");
    ok(treeNode("总部").closest(".gt-div").classList.contains("collapsed"), "重新进入应保持折叠");
  });

  T("P3-05", "全部折叠与全部展开", function () {
    seedFour();
    go("manage");
    clickAct("manage-expand");
    eq(document.querySelectorAll("#nav-manage-sub .gt-div.collapsed").length, 2, "应全部折叠");
    ok(document.querySelector('[data-act="manage-expand"]').textContent === "全部展开");
    clickAct("manage-expand");
    eq(document.querySelectorAll("#nav-manage-sub .gt-div.collapsed").length, 0, "应全部展开");
  });

  T("P3-06", "排序可按名称与最近更新切换", function () {
    reset();
    L.ops.addDevice({ name: "甲机", dept: "行政部", division: "总部" });
    L.ops.addDevice({ name: "乙机", dept: "行政部", division: "总部" });
    go("manage");
    pickNode("行政部");
    eq(rowNames(), ["甲机", "乙机"], "默认按名称排序");
    L.commit(function (s) {
      s.devices.forEach(function (d) {
        d.updatedAt = d.values.name === "甲机" ? "2026-01-01T00:00:00.000Z" : "2026-12-05T00:00:00.000Z";
      });
    });
    L.refresh();
    var sel = document.querySelector("[data-mg-sort]");
    sel.value = "updated";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    eq(rowNames()[0], "乙机", "最近更新的应排前面");
    eq(L.state.prefs.sort, "updated");
  });

  T("P3-07", "筛选只过滤表格，树结构不变", function () {
    seedFour();
    go("manage");
    var f = document.querySelector("[data-mg-filter]");
    f.value = "打印机";
    f.dispatchEvent(new Event("input", { bubbles: true }));
    eq(tableRows().length, 2);
    eq(document.querySelectorAll("#nav-manage-sub .gt-div-row").length, 2, "树结构不应被筛选影响");
    ok(titleText().indexOf("筛选出 2 台") >= 0);
    f.value = "不存在的关键词";
    f.dispatchEvent(new Event("input", { bubbles: true }));
    ok(document.querySelector(".empty-title").textContent.indexOf("没有符合") >= 0);
    clickAct("manage-clear-filter");
    eq(tableRows().length, 4);
  });

  T("P3-08", "点击设备行打开详情抽屉", function () {
    seedFour();
    go("manage");
    rowByName("打印机A").click();
    ok(document.querySelector(".drawer"), "应打开抽屉");
    var text = document.querySelector(".drawer .kv").textContent;
    ok(text.indexOf("设备类型") >= 0 && text.indexOf("使用人") >= 0, "应显示全部登记项");
    ok(text.indexOf("张三") >= 0, "应显示具体值");
    ok(document.querySelector(".drawer .meta-time").textContent.indexOf("创建") >= 0);
    document.querySelector("[data-act='drawer-close']").click();
    ok(!document.querySelector(".drawer"), "应能关闭");
  });

  T("P3-09", "编辑设备后表格与详情同步更新", function () {
    seedFour();
    go("manage");
    rowByName("打印机A").click();
    document.querySelector(".drawer [data-act='device-edit']").click();
    ok(document.querySelector(".modal-mask"), "应弹出编辑框");
    var userInput = document.querySelector(".modal [data-field='user']");
    userInput.value = "钱七";
    userInput.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector('[data-modal-action="save"]').click();
    ok(!document.querySelector(".modal-mask"), "编辑框应关闭");
    var d = L.state.devices.filter(function (x) { return x.values.name === "打印机A"; })[0];
    eq(d.values.user, "钱七");
    eq(L.core.readState(L.store).devices.filter(function (x) { return x.values.name === "打印机A"; })[0].values.user, "钱七");
    ok(document.querySelector(".drawer").textContent.indexOf("钱七") >= 0, "抽屉应显示新值");
    ok(rowByName("打印机A").textContent.indexOf("钱七") >= 0, "表格应显示新值");
  });

  T("P3-10", "删除设备需确认，确认后移除", function () {
    seedFour();
    go("manage");
    rowByName("打印机A").click();
    document.querySelector(".drawer [data-act='device-delete']").click();
    ok(document.querySelector(".modal-mask"), "应弹确认框");
    ok(document.querySelector(".modal-body").textContent.indexOf("打印机A") >= 0, "确认框应指明设备");
    document.querySelector('[data-modal-action="ok"]').click();
    eq(L.state.devices.length, 3);
    ok(!document.querySelector(".drawer"), "抽屉应关闭");
    eq(tableRows().length, 3);
    eq(L.core.readState(L.store).devices.length, 3);
  });

  T("P3-11", "取消删除不改变数据", function () {
    seedFour();
    go("manage");
    rowByName("打印机A").click();
    document.querySelector(".drawer [data-act='device-delete']").click();
    document.querySelector('[data-modal-action="cancel"]').click();
    eq(L.state.devices.length, 4);
    eq(tableRows().length, 4);
  });

  T("P3-12", "删除最后一台后分组消失", function () {
    reset();
    L.ops.addDevice({ name: "唯一设备", dept: "行政部", division: "总部" });
    go("manage");
    rowByName("唯一设备").click();
    document.querySelector(".drawer [data-act='device-delete']").click();
    document.querySelector('[data-modal-action="ok"]').click();
    eq(document.querySelectorAll("#nav-manage-sub .gt-div").length, 0, "空分组应消失");
    ok(document.querySelector(".empty-title"), "应显示空状态");
  });

  T("P3-13", "无设备时显示空状态并可去登记", function () {
    reset();
    go("manage");
    ok(document.querySelector(".empty-title").textContent.indexOf("还没有设备") >= 0);
    document.querySelector("[data-act='manage-add']").click();
    fireHash();
    eq(L.ui.route, "register");
  });

  T("P3-14", "表格逐列展示设备的全部登记项", function () {
    reset();
    var f = L.ops.addField({ label: "设备型号", type: "text" }).field;
    L.ops.addDevice({
      name: "主机", user: "张三", ip: "10.0.0.9",
      dept: "行政部", division: "总部", [f.key]: "T480"
    });
    go("manage");
    var row = tableRows()[0];
    var labels = Array.prototype.map.call(document.querySelectorAll(".device-table th"), function (e) { return e.textContent; });
    var cells = Array.prototype.map.call(row.querySelectorAll("td"), function (e) { return e.textContent.trim(); });
    eq(labels[1], "序号");
    eq(labels[labels.length - 1], "操作");
    eq(cells.length, labels.length, "单元格数应与表头列数一致");
    eq(cells[labels.indexOf("设备类型")], "主机");
    eq(cells[labels.indexOf("设备型号")], "T480");
    eq(cells[labels.indexOf("使用人")], "张三");
    eq(cells[labels.indexOf("IP地址")], "10.0.0.9");
    eq(cells[labels.indexOf("所属部门")], "行政部");
    eq(cells[1], "1");
  });

  T("P3-15", "表格区域可横向滚动", function () {
    seedFour();
    go("manage");
    var wrap = document.querySelector(".table-scroll");
    ok(!!wrap, "应有表格滚动容器");
    eq(getComputedStyle(wrap).overflowX, "auto");
    ok(document.querySelector(".device-table").offsetWidth > 0);
  });

  T("P3-16", "切换分组节点时表格与标题同步", function () {
    seedFour();
    go("manage");
    eq(tableRows().length, 4);
    pickNode("分公司A");
    eq(tableRows().length, 2);
    ok(titleText().indexOf("分公司A") >= 0);
    pickNode("全部设备");
    eq(tableRows().length, 4);
    ok(titleText().indexOf("全部设备") >= 0);
  });

  T("P3-17", "分组区不提供搜索框，所有分组直接展示", function () {
    seedFour();
    go("manage");
    eq(document.querySelector("[data-mg-group-search]"), null, "不应再有搜索分组输入框");
    eq(document.querySelectorAll("#nav-manage-sub .gt-div-row").length, 2, "所有分部都应显示");
    ok(document.querySelector("#nav-manage-sub").textContent.indexOf("技术部") >= 0);
    ok(document.querySelector("#nav-manage-sub").textContent.indexOf("行政部") >= 0);
  });

  T("P3-18", "刷新按钮保留当前分组", function () {
    seedFour();
    go("manage");
    pickNode("总部");
    clickAct("manage-refresh");
    eq(L.ui.manageNode, "div:总部");
    eq(tableRows().length, 2);
    ok(document.querySelector("#toast-root .toast").textContent.indexOf("已刷新") >= 0);
  });

  T("P3-19", "设备管理菜单可折叠，分组树挂在菜单下", function () {
    reset();
    go("manage");
    var sub = document.getElementById("nav-manage-sub");
    ok(!!sub, "应在侧栏生成分组子菜单");
    ok(!sub.hidden, "默认展开");
    ok(!!treeNode("全部设备"), "分组节点应在侧栏子菜单中");
    ok(!document.querySelector(".group-panel"), "页面内不应再有独立分组面板");
    document.querySelector(".nav-chev").click();
    ok(document.getElementById("nav-manage-sub").hidden, "点击箭头应收起");
    eq(L.state.prefs.navOpen, false);
    go("home");
    go("manage");
    ok(document.getElementById("nav-manage-sub").hidden, "重新进入仍保持收起");
    document.querySelector('.nav-item[data-nav="manage"]').click();
    ok(!document.getElementById("nav-manage-sub").hidden, "点击设备管理应展开");
    eq(L.ui.route, "manage");
  });

  T("P3-20", "点击 IP 复制到剪贴板且不打开详情", function () {
    reset();
    L.ops.addDevice({ name: "终端", ip: "10.20.30.40" });
    var st = mockClipboard();
    try {
      go("manage");
      var ipEl = document.querySelector('.ip-copy[data-ip="10.20.30.40"]');
      ok(!!ipEl, "表格中的 IP 应可点击复制");
      ipEl.click();
    } finally {
      restoreClipboard(st);
    }
    eq(st.value, "10.20.30.40");
    ok(!document.querySelector(".drawer"), "点击 IP 不应打开详情抽屉");
    rowByName("终端").click();
    ok(document.querySelector('.drawer .ip-copy[data-ip="10.20.30.40"]'), "详情抽屉中的 IP 也应可点击");
    document.querySelector("[data-act='drawer-close']").click();
  });

  /* ---------------- P4 首页总览 ---------------- */
  function seedThree() {
    reset();
    L.ops.addDevice({ name: "A机", dept: "行政部", division: "总部" });
    L.ops.addDevice({ name: "B机", dept: "技术部", division: "总部" });
    L.ops.addDevice({ name: "C机", dept: "行政部", division: "分公司A" });
    go("home");
  }
  function search(q) {
    var input = document.getElementById("home-search");
    ok(!!input, "首页应有搜索框");
    input.value = q;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return input;
  }
  function statNums() {
    return Array.prototype.map.call(document.querySelectorAll(".stat-num"), function (e) {
      return e.textContent.replace(/\s/g, "");
    });
  }

  T("P4-01", "统计口径与三张数字卡", function () {
    seedThree();
    var nums = statNums();
    eq(nums.length, 3);
    eq(nums[0], "3台");
    eq(nums[1], "2个");
    eq(nums[2], "3个");
    eq(document.getElementById("sb-total").textContent, "共 3 台");
  });

  T("P4-02", "按设备名称搜索", function () {
    seedThree();
    search("B机");
    eq(document.querySelectorAll("#home-results .device-row").length, 1);
    ok(document.querySelector("#home-results .device-name").textContent.indexOf("B机") >= 0);
    ok(document.querySelector(".result-head").textContent.indexOf("1") >= 0);
  });

  T("P4-03", "按使用人、IP、部门、分部搜索", function () {
    reset();
    L.ops.addDevice({ name: "终端1", user: "孙悟空", ip: "172.16.8.9", dept: "运维部", division: "西区" });
    go("home");
    search("孙悟空");
    eq(document.querySelectorAll("#home-results .device-row").length, 1);
    search("172.16.8.9");
    eq(document.querySelectorAll("#home-results .device-row").length, 1);
    search("运维部");
    eq(document.querySelectorAll("#home-results .device-row").length, 1);
    search("西区");
    eq(document.querySelectorAll("#home-results .device-row").length, 1);
  });

  T("P4-04", "多关键词需同时包含", function () {
    reset();
    L.ops.addDevice({ name: "三楼打印机", dept: "行政部", division: "总部" });
    L.ops.addDevice({ name: "三楼电脑", dept: "行政部", division: "总部" });
    L.ops.addDevice({ name: "一楼打印机", dept: "行政部", division: "总部" });
    go("home");
    search("三楼 打印机");
    eq(document.querySelectorAll("#home-results .device-row").length, 1);
    ok(document.querySelector("#home-results .device-name").textContent.indexOf("三楼打印机") >= 0);
    search("  三楼   打印机  ");
    eq(document.querySelectorAll("#home-results .device-row").length, 1, "多余空格不应影响");
  });

  T("P4-05", "搜索不区分大小写", function () {
    reset();
    L.ops.addDevice({ name: "ThinkPad X1", dept: "技术部", division: "总部" });
    go("home");
    search("thinkpad");
    eq(document.querySelectorAll("#home-results .device-row").length, 1);
    search("X1");
    eq(document.querySelectorAll("#home-results .device-row").length, 1);
  });

  T("P4-06", "命中文字高亮", function () {
    seedThree();
    search("B机");
    var mark = document.querySelector("#home-results .device-name mark");
    ok(!!mark, "命中词应包在 mark 中");
    eq(mark.textContent.toLowerCase(), "b机");
  });

  T("P4-07", "搜索结果最多 50 条并提示", function () {
    reset();
    for (var i = 1; i <= 60; i++) {
      L.ops.addDevice({ name: "测试打印机" + (i < 10 ? "0" + i : i), dept: "行政部", division: "总部" });
    }
    go("home");
    search("测试打印机");
    eq(document.querySelectorAll("#home-results .device-row").length, 50);
    ok(document.querySelector(".pill").textContent.indexOf("50") >= 0, "应提示只显示前 50 条");
    ok(document.querySelector(".result-head").textContent.indexOf("60") >= 0, "应显示总数 60");
  });

  T("P4-08", "无结果提示与清除搜索", function () {
    seedThree();
    search("根本不存在的东西");
    ok(document.querySelector(".empty-title").textContent.indexOf("没有找到") >= 0);
    document.querySelector("[data-act='home-clear']").click();
    eq(L.ui.query, "");
    ok(document.querySelector(".div-row"), "应恢复分部概览");
    eq(document.querySelector("#home-search").value, "");
  });

  T("P4-09", "点击分部概览跳转到管理页并定位", function () {
    seedThree();
    var target = document.querySelector('.div-row[data-key="总部"]');
    ok(!!target, "应有总部概览行");
    target.click();
    fireHash();
    eq(L.ui.route, "manage");
    eq(L.ui.manageNode, "div:总部", "应定位到总部节点");
    ok(document.getElementById("manage-title").textContent.indexOf("总部") >= 0);
    eq(document.querySelectorAll("#manage-table-area tr[data-device-id]").length, 2);
  });

  T("P4-10", "无设备时显示引导", function () {
    reset();
    go("home");
    ok(document.querySelector(".empty-title").textContent.indexOf("还没有设备") >= 0);
    ok(!document.getElementById("home-search"), "无设备时不显示搜索框");
    document.querySelector("[data-act='home-add']").click();
    fireHash();
    eq(L.ui.route, "register");
  });

  T("P4-11", "Esc 清空并退出搜索", function () {
    seedThree();
    var input = search("B机");
    input.focus();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    eq(L.ui.query, "");
    eq(input.value, "");
    ok(document.querySelector(".div-row"), "应恢复分部概览");
  });

  T("P4-12", "斜杠快捷键聚焦搜索框", function () {
    seedThree();
    document.activeElement.blur();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "/", bubbles: true }));
    eq(document.activeElement.id, "home-search");
  });

  T("P4-13", "自定义登记项参与搜索", function () {
    reset();
    var f = L.ops.addField({ label: "设备型号", type: "text" }).field;
    L.ops.addDevice({ name: "主机", [f.key]: "X1Carbon" });
    go("home");
    search("x1carbon");
    eq(document.querySelectorAll("#home-results .device-row").length, 1);
  });

  T("P4-14", "搜索词中的 HTML 不会被执行", function () {
    reset();
    L.ops.addDevice({ name: "<img src=x onerror=alert(1)>", dept: "行政部", division: "总部" });
    go("home");
    search("<img");
    eq(document.querySelectorAll("#home-results img").length, 0, "不应生成 img 元素");
    ok(document.querySelector("#home-results .device-name").textContent.indexOf("<img") >= 0, "应作为纯文本显示");
  });

  T("P4-16", "首页搜索结果中的 IP 也可点击复制", function () {
    reset();
    L.ops.addDevice({ name: "终端甲", ip: "10.1.2.3" });
    go("home");
    search("终端甲");
    var st = mockClipboard();
    try {
      var el = document.querySelector('#home-results .ip-copy[data-ip="10.1.2.3"]');
      ok(!!el, "搜索结果中的 IP 应可点击");
      el.click();
    } finally {
      restoreClipboard(st);
    }
    eq(st.value, "10.1.2.3");
  });

  T("P4-17", "首页展示设备类型与数量卡片", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    L.ops.addDevice({ name: "打印机" });
    L.ops.addDevice({ name: "笔记本" });
    go("home");
    var cards = document.querySelectorAll(".type-card");
    eq(cards.length, 2, "应有两种设备类型");
    ok(cards[0].textContent.indexOf("打印机") >= 0 && cards[0].textContent.indexOf("2 台") >= 0, "数量多的应排前面");
    ok(cards[1].textContent.indexOf("笔记本") >= 0 && cards[1].textContent.indexOf("1 台") >= 0);
  });

  /* ---------------- P5 备份 / 恢复 / 清空 ---------------- */
  T("P5-01", "设置页显示数据概况与备份入口", function () {
    reset();
    L.ops.addDevice({ name: "A" });
    L.ops.addDevice({ name: "B" });
    go("settings");
    var body = document.querySelector(".card-body").parentNode.parentNode.textContent;
    ok(body.indexOf("2") >= 0 && body.indexOf("台设备") >= 0, "应显示设备条数");
    ok(body.indexOf("个登记项") >= 0, "应显示登记项个数");
    ok(document.querySelector('[data-act="export-backup"]'), "应有导出按钮");
    ok(document.querySelector('[data-act="import-backup"]'), "应有恢复按钮");
    ok(document.querySelector('[data-act="clear-all"]'), "应有清空按钮");
    ok(document.body.textContent.indexOf("请定期导出备份") >= 0, "应有风险说明");
  });

  T("P5-02", "备份数据结构完整", function () {
    reset();
    L.ops.addField({ label: "设备型号", type: "text" });
    L.ops.addDevice({ name: "A", ip: "1.1.1.1" });
    var b = L.core.buildBackup(L.state);
    eq(b.app, "设备登记管理系统");
    eq(b.version, 1);
    ok(typeof b.exportedAt === "string" && b.exportedAt.length > 10);
    eq(b.fields.length, 6);
    eq(b.devices.length, 1);
    eq(b.devices[0].values.name, "A");
  });

  T("P5-03", "备份文件名格式正确", function () {
    var name = L.ops.backupFileName();
    ok(/^设备登记管理系统备份-\d{4}-\d{2}-\d{2}-\d{4}\.json$/.test(name), "文件名格式不符：" + name);
  });

  T("P5-04", "导出再导入数据完全一致", function () {
    reset();
    var f = L.ops.addField({ label: "设备型号", type: "text" }).field;
    L.ops.addDevice({ name: "主机", user: "张三", ip: "10.1.1.1", dept: "行政部", division: "总部", [f.key]: "T480" });
    L.ops.addDevice({ name: "打印机", dept: "行政部", division: "总部" });
    var backup = L.core.buildBackup(L.state);
    var before = JSON.stringify({ d: backup.devices, f: backup.fields });
    L.resetAll();
    eq(L.state.devices.length, 0);
    var r = L.ops.importData(JSON.parse(JSON.stringify(backup)));
    ok(r.ok, "导入应成功");
    eq(r.devices, 2);
    eq(JSON.stringify({ d: L.state.devices, f: L.state.fields }), before, "数据应完全一致");
    eq(L.core.readState(L.store).devices.length, 2, "应已写入存储");
  });

  T("P5-05", "非法备份被拒绝且不改动数据", function () {
    reset();
    L.ops.addDevice({ name: "原设备" });
    var cases = [
      null,
      { app: "别的应用", version: 1, fields: [], devices: [] },
      { app: "设备台账", version: 1, fields: [], devices: [] },
      { app: "设备台账", version: 1, fields: [{ key: "a", label: "A", type: "text" }], devices: "x" },
      { app: "设备台账", version: 1, fields: [{ key: "a", label: "A", type: "text" }], devices: [{ id: 1, values: {} }] },
      { app: "设备台账", version: 99, fields: [{ key: "a", label: "A", type: "text" }], devices: [] }
    ];
    cases.forEach(function (c, i) {
      var r = L.ops.importData(c);
      ok(!r.ok, "第 " + i + " 个非法备份应被拒绝");
      eq(L.state.devices.length, 1, "数据不应被改动");
      eq(L.state.devices[0].values.name, "原设备");
    });
  });

  T("P5-06", "恢复前显示预览并可确认", function () {
    reset();
    L.ops.addDevice({ name: "A" });
    L.ops.addDevice({ name: "B" });
    var backup = L.core.buildBackup(L.state);
    L.resetAll();
    L.ops.previewImport(backup);
    ok(document.querySelector(".modal-mask"), "应弹出预览");
    var text = document.querySelector(".modal-body").textContent;
    ok(text.indexOf("2") >= 0 && text.indexOf("台设备") >= 0, "应显示恢复条数");
    ok(text.indexOf("完全替换") >= 0, "应提示会替换当前数据");
    document.querySelector('[data-modal-action="ok"]').click();
    eq(L.state.devices.length, 2);
    ok(document.querySelector("#toast-root .toast").textContent.indexOf("已恢复") >= 0);
  });

  T("P5-07", "清空必须输入“清空”二字", function () {
    reset();
    L.ops.addDevice({ name: "A" });
    L.ops.addDevice({ name: "B" });
    go("settings");
    document.querySelector('[data-act="clear-all"]').click();
    ok(document.querySelector(".modal-mask"), "应弹出确认");
    var input = document.querySelector("[data-confirm-input]");
    input.value = "删除";
    document.querySelector('[data-modal-action="ok"]').click();
    eq(L.state.devices.length, 2, "输错不应清空");
    ok(document.querySelector(".modal-mask"), "确认框应保留");
    input.value = "清空";
    document.querySelector('[data-modal-action="ok"]').click();
    fireHash();
    eq(L.state.devices.length, 0, "应已清空");
    eq(L.state.fields.length, 5, "应恢复默认五项");
    eq(L.ui.route, "home");
    ok(document.querySelector(".empty-title").textContent.indexOf("还没有设备") >= 0);
    eq(L.core.readState(L.store).devices.length, 0, "存储中也应清空");
  });

  T("P5-08", "清空会移除自定义登记项", function () {
    reset();
    L.ops.addField({ label: "设备型号", type: "text" });
    L.ops.clearAll();
    fireHash();
    eq(L.state.fields.length, 5);
    eq(L.state.fields.filter(function (f) { return f.builtin; }).length, 5);
  });

  T("P5-09", "恢复后首页与管理页同步更新", function () {
    reset();
    L.ops.addDevice({ name: "A", dept: "行政部", division: "总部" });
    var backup = L.core.buildBackup(L.state);
    reset();
    L.ops.importData(backup);
    go("home");
    eq(statNums()[0], "1台");
    ok(document.querySelector('.div-row[data-key="总部"]'), "分部概览应更新");
    go("manage");
    eq(document.querySelectorAll("#nav-manage-sub .gt-div").length, 1);
  });

  T("P5-10", "恢复时保留备份中的登记项结构并丢弃未知值", function () {
    var obj = {
      app: "设备台账", version: 1, exportedAt: new Date().toISOString(),
      fields: [{ id: "x", key: "name", label: "设备名称", type: "text", required: true, order: 0, enabled: true, builtin: true, options: [] }],
      devices: [{ id: "d1", values: { name: "设备", ghost: "残留" }, createdAt: null, updatedAt: null }]
    };
    reset();
    var r = L.ops.importData(obj);
    ok(r.ok);
    eq(L.state.fields.length, 1, "应原样保留备份中的登记项");
    eq(L.state.devices[0].values.ghost, undefined, "未知字段应被丢弃");
    eq(L.state.devices[0].values.name, "设备");
  });

  /* ---------------- P6 打磨与端到端 ---------------- */
  T("P6-01", "回车可提交登记表单", function () {
    reset();
    go("register");
    var input = document.querySelector('[data-field="name"]');
    input.value = "回车保存的设备";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    eq(L.state.devices.length, 1);
    eq(L.state.devices[0].values.name, "回车保存的设备");
  });

  T("P6-02", "停用部门时提示并归入未分类", function () {
    reset();
    L.ops.addDevice({ name: "A", dept: "行政部", division: "总部" });
    go("settings");
    var rows = document.querySelectorAll("[data-row-field]");
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].textContent.indexOf("所属部门") >= 0) row = rows[i];
    row.querySelector("[data-act='field-toggle']").click();
    ok(document.querySelector(".modal-mask"), "应弹出提示");
    ok(document.querySelector(".modal-body").textContent.indexOf("未分类") >= 0, "应提示分组变化");
    document.querySelector('[data-modal-action="ok"]').click();
    eq(L.state.fields.filter(function (f) { return f.key === "dept"; })[0].enabled, false);
    go("manage");
    ok(document.querySelector("#nav-manage-sub").textContent.indexOf("未分类部门") >= 0);
  });

  T("P6-03", "导出按钮触发下载且文件名正确", function () {
    reset();
    L.ops.addDevice({ name: "A" });
    var captured = null;
    var orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { captured = { download: this.download, href: String(this.href) }; };
    try {
      document.querySelector('[data-act="export-backup"]').click();
    } finally {
      HTMLAnchorElement.prototype.click = orig;
    }
    ok(!!captured, "应创建下载链接并点击");
    ok(/^设备登记管理系统备份-\d{4}-\d{2}-\d{2}-\d{4}\.json$/.test(captured.download), "文件名不符：" + captured.download);
    ok(captured.href.indexOf("blob:") === 0, "应使用本地 blob 下载");
  });

  T("P6-04", "恢复按钮会打开文件选择", function () {
    reset();
    go("settings");
    var input = document.getElementById("import-file");
    var called = false;
    var orig = input.click;
    input.click = function () { called = true; };
    try {
      document.querySelector('[data-act="import-backup"]').click();
    } finally {
      input.click = orig;
    }
    ok(called, "应触发文件选择");
  });

  T("P6-05", "一千台设备下统计与搜索仍可用", function () {
    reset();
    window.__ledgerDebug.seed(1000);
    eq(L.state.devices.length, 1000);
    var t0 = performance.now();
    go("manage");
    var t1 = performance.now();
    ok(document.querySelectorAll("#nav-manage-sub .gt-div").length === 3, "应分成 3 个分部");
    var f = document.querySelector("[data-mg-filter]");
    f.value = "设备1";
    f.dispatchEvent(new Event("input", { bubbles: true }));
    var t2 = performance.now();
    ok(document.querySelectorAll("tr[data-device-id]").length > 0, "筛选应有结果");
    var renderMs = t1 - t0, searchMs = t2 - t1;
    ok(renderMs < 2000, "1000 台渲染耗时过长：" + Math.round(renderMs) + "ms");
    ok(searchMs < 2000, "1000 台筛选耗时过长：" + Math.round(searchMs) + "ms");
    go("home");
    eq(statNums()[0], "1000台");
  });

  T("P6-06", "页面在目标宽度下无横向滚动", function () {
    reset();
    L.ops.addDevice({ name: "很长的设备名称测试".repeat(3), dept: "行政部", division: "总部" });
    go("manage");
    var overflow = document.documentElement.scrollWidth - window.innerWidth;
    ok(overflow <= 2, "出现横向滚动：" + overflow + "px（窗口宽 " + window.innerWidth + "）");
  });

  T("P6-07", "Esc 可关闭弹窗", function () {
    reset();
    L.openModal({ title: "随便", body: "<p>x</p>" });
    ok(document.querySelector(".modal-mask"));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    ok(!document.querySelector(".modal-mask"), "Esc 应关闭弹窗");
  });

  T("P6-08", "侧栏显示最近保存时间", function () {
    reset();
    L.ops.addDevice({ name: "A" });
    L.refresh();
    var text = document.getElementById("sb-saved").textContent;
    ok(/^\d{2}:\d{2}$/.test(text), "时间格式不符：" + text);
  });

  T("P6-09", "停用的字段不参与搜索", function () {
    reset();
    var f = L.ops.addField({ label: "设备型号", type: "text" }).field;
    L.ops.addDevice({ name: "主机", [f.key]: "OnlyInModelX" });
    go("home");
    search("OnlyInModelX");
    eq(document.querySelectorAll("#home-results .device-row").length, 1, "启用时应能搜到");
    L.ops.toggleField(f.id);
    go("home");
    search("OnlyInModelX");
    ok(document.querySelector(".empty-title"), "停用后不应搜到");
  });

  T("P1-13", "已创建的登记项类型不可修改", function () {
    reset();
    var f = L.ops.addField({ label: "设备型号", type: "text" }).field;
    go("settings");
    var row = document.querySelector('[data-row-field="' + f.id + '"]');
    row.querySelector("[data-act='field-edit']").click();
    var typeSel = document.querySelector(".modal [data-fm-type]");
    ok(typeSel, "编辑弹窗应有类型字段");
    ok(typeSel.disabled, "类型选择应被禁用");
    ok(document.querySelector(".modal-body").textContent.indexOf("类型创建后不可修改") >= 0, "应有说明");
    L.closeTopModal();
  });

  T("P2-15", "连续登记多台设备", function () {
    reset();
    go("register");
    for (var i = 1; i <= 3; i++) {
      setField("name", "连续设备" + i);
      clickAct("register-save");
      eq(document.querySelector('[data-field="name"]').value, "", "第 " + i + " 次保存后应清空");
    }
    eq(L.state.devices.length, 3);
    eq(document.getElementById("sb-total").textContent, "共 3 台");
  });

  T("P2-16", "允许登记同名设备", function () {
    reset();
    var a = L.ops.addDevice({ name: "同名设备", ip: "10.0.0.1" });
    var b = L.ops.addDevice({ name: "同名设备", ip: "10.0.0.2" });
    ok(a.ok && b.ok, "同名设备应都能保存");
    eq(L.state.devices.length, 2);
    go("manage");
    eq(document.querySelectorAll("tr[data-device-id]").length, 2);
  });

  T("P5-11", "恢复预览点取消不改动数据", function () {
    reset();
    L.ops.addDevice({ name: "旧数据" });
    var backup = L.core.buildBackup(L.state);
    L.ops.addDevice({ name: "新数据" });
    eq(L.state.devices.length, 2);
    L.ops.previewImport(backup);
    document.querySelector('[data-modal-action="cancel"]').click();
    eq(L.state.devices.length, 2, "取消后数据不应变化");
    eq(L.state.devices[1].values.name, "新数据");
    eq(L.core.readState(L.store).devices.length, 2);
  });

  T("P1-14", "设备名称已合并为设备类型", function () {
    reset();
    var f = L.state.fields.filter(function (x) { return x.key === "name"; })[0];
    eq(f.label, "设备类型");
    ok(f.required, "设备类型必填");
    eq(L.state.fields.filter(function (x) { return x.key === "deviceType"; }).length, 0, "不应再有独立设备类型字段");
    ok(L.state.presets.name.length > 0, "应有设备类型预设");
    go("register");
    ok(document.querySelector('[data-field="name"]'), "登记页应有设备类型输入");
    ok(document.getElementById("view").textContent.indexOf("设备名称") < 0, "界面不应再出现设备名称");
  });

  T("P4-15", "设备类型作为标识参与搜索", function () {
    reset();
    L.ops.addDevice({ name: "打印机", user: "张三" });
    L.ops.addDevice({ name: "笔记本", user: "李四" });
    go("home");
    search("打印机");
    eq(document.querySelectorAll("#home-results .device-row").length, 1);
    ok(document.querySelector("#home-results .device-name").textContent.indexOf("打印机") >= 0);
  });

  T("P1-15", "默认字段可以改名", function () {
    reset();
    var r = L.ops.updateField("fd_user", { label: "负责人", required: false });
    ok(r.ok, r.errors ? JSON.stringify(r.errors) : "改名应成功");
    go("register");
    var labels = Array.prototype.map.call(document.querySelectorAll("#reg-form .field label"), function (e) {
      return e.textContent.replace("*", "");
    });
    ok(labels.indexOf("负责人") >= 0, "表单应显示新名称");
    ok(labels.indexOf("使用人") < 0, "旧名称不应出现");
    var rec = L.ops.addDevice({ name: "A", user: "张三" });
    ok(rec.ok);
    eq(L.state.devices[0].values.user, "张三", "数据键不应随名称改变");
    eq(L.core.readState(L.store).fields.filter(function (f) { return f.key === "user"; })[0].label, "负责人");
  });

  T("P1-16", "默认字段必填可以更改", function () {
    reset();
    var r = L.ops.updateField("fd_ip", { label: "IP地址", required: true });
    ok(r.ok, "设置必填应成功");
    go("register");
    var input = document.querySelector('[data-field="ip"]');
    ok(input.closest(".field").querySelector("label").textContent.indexOf("*") >= 0, "应显示必填星号");
    setField("name", "A");
    clickAct("register-save");
    eq(L.state.devices.length, 0, "缺少必填项不应保存");
    ok(document.querySelector('[data-err-for="ip"]').textContent.indexOf("请填写") >= 0);
    var r2 = L.ops.updateField("fd_ip", { label: "IP地址", required: false });
    ok(r2.ok);
    go("register");
    ok(document.querySelector('[data-field="ip"]').closest(".field").querySelector("label").textContent.indexOf("*") < 0, "取消必填后应无星号");
  });

  T("P1-17", "设备名称仍然锁定", function () {
    reset();
    var r = L.ops.updateField("fd_name", { label: "资产名称", required: true });
    ok(!r.ok, "设备名称不应允许修改");
    go("settings");
    eq(document.querySelector('[data-row-field="fd_type"]').querySelectorAll("[data-act='field-edit']").length, 0, "设备名称不应有编辑按钮");
    ok(document.querySelector('[data-row-field="fd_user"]').querySelector("[data-act='field-edit']"), "其他默认项应有编辑按钮");
  });

  T("P1-18", "改名不能与其他登记项重名", function () {
    reset();
    var r = L.ops.updateField("fd_user", { label: "设备类型", required: false });
    ok(!r.ok, "重名应被拒绝");
    ok(r.errors && r.errors.label, "应返回名称错误");
  });

  T("P1-19", "登记管理修改后立即保存", function () {
    reset();
    go("settings");
    document.querySelector('[data-row-field="fd_user"] [data-act="field-edit"]').click();
    document.querySelector(".modal [data-fm-label]").value = "负责人";
    document.querySelector('[data-modal-action="save"]').click();
    eq(L.state.fields.filter(function (f) { return f.key === "user"; })[0].label, "负责人", "应已写入");
    go("register");
    var labels = Array.prototype.map.call(document.querySelectorAll("#reg-form .field label"), function (e) {
      return e.textContent.replace("*", "");
    });
    ok(labels.indexOf("负责人") >= 0, "登记表单应使用新名称");
  });

  T("P1-20", "预设管理修改后立即保存", function () {
    reset();
    go("settings");
    document.querySelector('[data-act="preset-edit"][data-kind="division"]').click();
    document.querySelector(".modal [data-opt]").value = "分公司C";
    document.querySelector('[data-modal-action="save"]').click();
    eq(L.state.presets.division, ["分公司C"]);
    eq(L.core.readState(L.store).presets.division, ["分公司C"]);
  });

  T("P1-21", "删除带数据的默认项会连带清除数据", function () {
    reset();
    L.ops.addDevice({ name: "A", ip: "1.1.1.1" });
    var r = L.ops.deleteField("fd_ip");
    ok(r.ok);
    eq(r.affected, 1);
    eq(L.state.devices[0].values.ip, undefined);
    eq(L.core.readState(L.store).fields.filter(function (f) { return f.key === "ip"; }).length, 0);
  });

  T("P1-22", "设备名称也可删除", function () {
    reset();
    L.ops.addDevice({ name: "A", ip: "1.1.1.1" });
    go("settings");
    document.querySelector('[data-row-field="fd_type"] [data-act="field-delete"]').click();
    ok(document.querySelector(".modal-mask"), "应弹出确认");
    ok(document.querySelector(".modal-body").textContent.indexOf("未命名") >= 0, "应提示名称列影响");
    document.querySelector('[data-modal-action="ok"]').click();
    eq(L.state.fields.filter(function (f) { return f.key === "name"; }).length, 0);
    go("register");
    eq(document.querySelector('[data-field="name"]'), null, "登记表单不应再有设备名称");
    go("manage");
    ok(document.querySelector("tr[data-device-id]"), "表格仍应显示设备");
    ok(document.querySelector(".device-table th:nth-child(2)").textContent.indexOf("序号") >= 0);
  });

  T("P1-23", "至少保留一个登记项", function () {
    reset();
    var ids = L.state.fields.map(function (f) { return f.id; });
    for (var i = 0; i < ids.length - 1; i++) ok(L.ops.deleteField(ids[i]).ok, "删除第 " + i + " 个应成功");
    eq(L.state.fields.length, 1);
    var r = L.ops.deleteField(L.state.fields[0].id);
    ok(!r.ok, "最后一个不应可删除");
    ok(r.error.indexOf("至少") >= 0);
  });

  T("P1-24", "预设选项可维护并用于登记建议", function () {
    reset();
    go("settings");
    document.querySelector('[data-act="preset-edit"][data-kind="dept"]').click();
    var inputs = document.querySelectorAll(".modal [data-opt]");
    inputs[0].value = "财务部";
    document.querySelector('[data-modal-action="save"]').click();
    eq(L.state.presets.dept, ["财务部"]);
    go("register");
    var d = document.querySelector('[data-field="dept"]');
    d.focus();
    ok(document.querySelector('[data-combo-list="dept"]').textContent.indexOf("财务部") >= 0, "部门预设应出现在登记建议中");
    var n = document.querySelector('[data-field="name"]');
    n.focus();
    ok(document.querySelector('[data-combo-list="name"]').textContent.indexOf("台式机") >= 0, "设备类型预设应出现在登记建议中");
  });

  T("P3-21", "批量移动设备到分部或部门", function () {
    seedFour();
    go("manage");
    var boxes = document.querySelectorAll("[data-act='select-row']");
    var ids = [boxes[0].getAttribute("data-id"), boxes[1].getAttribute("data-id")];
    boxes[0].checked = true;
    boxes[0].dispatchEvent(new Event("change", { bubbles: true }));
    boxes = document.querySelectorAll("[data-act='select-row']");
    boxes[1].checked = true;
    boxes[1].dispatchEvent(new Event("change", { bubbles: true }));
    ok(document.getElementById("sel-bar").textContent.indexOf("已选 2 台") >= 0);
    document.querySelector('[data-act="batch-move"]').click();
    document.querySelector(".modal [data-bm-division]").value = "总部";
    document.querySelector('[data-modal-action="save"]').click();
    eq(L.state.devices.filter(function (d) { return ids.indexOf(d.id) >= 0 && d.values.division === "总部"; }).length, 2);
    eq(document.getElementById("sel-bar").textContent, "", "移动后应清空选择");
    eq(L.core.readState(L.store).devices.filter(function (d) { return ids.indexOf(d.id) >= 0 && d.values.division === "总部"; }).length, 2);
  });

  T("P1-25", "所有登记项的顺序都可调整", function () {
    reset();
    var nameF = L.state.fields.filter(function (f) { return f.key === "name"; })[0];
    var before = nameF.order;
    var r = L.ops.moveField(nameF.id, 1);
    ok(r.ok, "设备类型也应可下移");
    ok(L.ops.fieldById(nameF.id).order > before);
    var r2 = L.ops.moveField(nameF.id, -1);
    ok(r2.ok);
    eq(L.ops.fieldById(nameF.id).order, before);
  });

  T("P1-26", "预设管理与登记管理的名称对应", function () {
    reset();
    go("settings");
    var presetCard = Array.prototype.filter.call(document.querySelectorAll(".card"), function (c) {
      return c.textContent.indexOf("预设管理") >= 0;
    })[0];
    ok(!!presetCard, "应有预设管理卡片");
    var text = presetCard.textContent;
    ok(text.indexOf("设备类型") >= 0, "应显示设备类型");
    ok(text.indexOf("所属部门") >= 0, "应显示所属部门");
    ok(text.indexOf("所属分部") >= 0, "应显示所属分部");
  });

  T("P1-27", "预设数量显示正确", function () {
    reset();
    go("settings");
    var card = Array.prototype.filter.call(document.querySelectorAll(".card"), function (c) {
      return c.textContent.indexOf("预设管理") >= 0;
    })[0];
    ok(!!card, "应有预设管理卡片");
    ok(card.textContent.indexOf("6 项") >= 0, "设备类型应有 6 项");
    ok(card.textContent.indexOf("0 项") >= 0, "部门/分部默认应为 0 项");
  });

  T("P1-28", "预设组可重命名并同步登记管理", function () {
    reset();
    go("settings");
    document.querySelector('[data-act="preset-rename"][data-kind="dept"]').click();
    var input = document.querySelector("[data-preset-name]");
    input.value = "使用部门";
    document.querySelector('[data-modal-action="save"]').click();
    eq(L.state.fields.filter(function (f) { return f.key === "dept"; })[0].label, "使用部门");
    var card = Array.prototype.filter.call(document.querySelectorAll(".card"), function (c) {
      return c.textContent.indexOf("预设管理") >= 0;
    })[0];
    ok(card.textContent.indexOf("使用部门预设") >= 0, "预设行应显示新名称");
    go("register");
    var labels = Array.prototype.map.call(document.querySelectorAll("#reg-form .field label"), function (e) {
      return e.textContent.replace("*", "");
    });
    ok(labels.indexOf("使用部门") >= 0, "登记表单应使用新名称");
  });

  T("P1-29", "可新增预设分组", function () {
    reset();
    go("settings");
    document.querySelector('[data-act="preset-add"]').click();
    document.querySelector("[data-preset-new]").value = "设备品牌";
    document.querySelector('[data-modal-action="save"]').click();
    var f = L.state.fields.filter(function (x) { return x.label === "设备品牌"; })[0];
    ok(!!f, "应新增同名登记项");
    ok(f.preset, "应标记为预设字段");
    ok(Array.isArray(L.state.presets[f.key]), "应有对应预设组");
    go("register");
    ok(document.querySelector('[data-field="' + f.key + '"]'), "登记表单应出现该字段");
  });

  T("P1-30", "可删除预设分组", function () {
    reset();
    go("settings");
    document.querySelector('[data-act="preset-add"]').click();
    document.querySelector("[data-preset-new]").value = "设备品牌";
    document.querySelector('[data-modal-action="save"]').click();
    var f = L.state.fields.filter(function (x) { return x.label === "设备品牌"; })[0];
    document.querySelector('[data-act="preset-delete"][data-key="' + f.key + '"]').click();
    document.querySelector('[data-modal-action="ok"]').click();
    eq(L.state.fields.filter(function (x) { return x.key === f.key; }).length, 0);
    eq(L.state.presets[f.key], undefined);
  });

  T("P6-10", "登录需正确密码", function () {
    var mask = document.getElementById("login-mask");
    ok(!mask.hidden, "启动应显示登录窗口");
    var input = document.getElementById("login-pwd");
    input.value = "wrong";
    document.getElementById("login-btn").click();
    ok(!mask.hidden, "错误密码不应进入");
    ok(!document.getElementById("login-err").hidden);
    input.value = "admin";
    document.getElementById("login-btn").click();
    ok(mask.hidden, "正确密码应进入");
  });

  T("P6-11", "可修改密码并加盐存储", function () {
    go("settings");
    document.querySelector('[data-act="pwd-change"]').click();
    document.querySelector("[data-pwd-old]").value = "admin";
    document.querySelector("[data-pwd-new]").value = "abc12345";
    document.querySelector("[data-pwd-confirm]").value = "abc12345";
    document.querySelector('[data-modal-action="save"]').click();
    ok(L.auth.verify("abc12345"), "新密码应生效");
    ok(!L.auth.verify("abc123"), "旧密码应失效");
    var a = L.auth.get();
    eq(a.v, 2);
    eq(a.salt.length, 32, "应有随机盐");
    ok(a.iter >= 60000, "应有足够迭代次数");
  });

  T("P6-12", "可重置密码为 admin", function () {
    go("settings");
    document.querySelector('[data-act="pwd-reset"]').click();
    document.querySelector('[data-modal-action="ok"]').click();
    ok(L.auth.verify("admin"), "重置后 admin 应生效");
  });

  T("P6-35", "密码强度校验", function () {
    reset();
    go("settings");
    document.querySelector('[data-act="pwd-change"]').click();
    function fill(o, n) {
      document.querySelector("[data-pwd-old]").value = o;
      document.querySelector("[data-pwd-new]").value = n;
      document.querySelector("[data-pwd-confirm]").value = n;
      document.querySelector('[data-modal-action="save"]').click();
    }
    fill("admin", "abc123");
    ok(document.querySelector("#toast-root").textContent.indexOf("至少 8 位") >= 0, "短密码应被拒绝");
    ok(L.auth.verify("admin"), "拒绝后密码不应改变");
    fill("admin", "abcdefgh");
    ok(document.querySelector("#toast-root").textContent.indexOf("字母和数字") >= 0, "纯字母应被拒绝");
    fill("admin", "abc12345");
    ok(L.auth.verify("abc12345"), "强密码应生效");
  });

  T("P6-13", "日志记录操作并可清空", function () {
    reset();
    go("logs");
    document.querySelector('[data-act="logs-clear"]').click();
    document.querySelector('[data-modal-action="ok"]').click();
    L.ops.addDevice({ name: "打印机", ip: "1.2.3.4" });
    go("logs");
    var text = document.querySelector(".log-table").textContent;
    ok(text.indexOf("新增设备") >= 0, "应记录新增设备");
    ok(text.indexOf("打印机") >= 0, "应包含设备类型");
    document.querySelector('[data-act="logs-clear"]').click();
    document.querySelector('[data-modal-action="ok"]').click();
    ok(document.querySelector(".empty-title"), "清空后应显示空状态");
  });

  T("P2-18", "同一使用人可一次录入多台设备", function () {
    reset();
    go("register");
    setField("user", "张三");
    setField("name", "打印机");
    setField("ip", "192.168.1.10, 192.168.1.11");
    clickAct("add-extra-row");
    var row = document.querySelector("[data-extra-row]");
    row.querySelector('[data-x="name"]').value = "笔记本";
    row.querySelector('[data-x="ip"]').value = "10.0.0.5, 10.0.0.6";
    clickAct("register-save");
    eq(L.state.devices.length, 2, "应保存两台设备");
    var u = L.state.users.filter(function (x) { return x.name === "张三"; })[0];
    ok(!!u, "应创建使用人档案");
    eq(L.state.devices[0].userId, u.id);
    eq(L.state.devices[1].userId, u.id);
    eq(L.state.devices[1].values.name, "笔记本");
  });

  T("P2-19", "一台设备可填多个 IP 并显示数量", function () {
    reset();
    L.ops.addDevice({ name: "打印机", ip: "10.0.0.1, 10.0.0.2" });
    go("manage");
    var cell = document.querySelector("#manage-table-area .ip-copy");
    ok(cell.textContent.indexOf("10.0.0.1") >= 0);
    ok(cell.textContent.indexOf("+1") >= 0, "应提示还有 1 个 IP");
    eq(cell.getAttribute("data-ip"), "10.0.0.1, 10.0.0.2");
  });

  T("P3-22", "设备管理可按使用人分组", function () {
    reset();
    L.ops.addDevice({ name: "打印机", user: "张三" });
    L.ops.addDevice({ name: "笔记本", user: "张三" });
    L.ops.addDevice({ name: "服务器", user: "李四" });
    go("manage");
    var sel = document.querySelector("[data-mg-group]");
    sel.value = "user";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    var rows = Array.prototype.slice.call(document.querySelectorAll("#nav-manage-sub .gt-row"));
    var z = rows.filter(function (r) { return r.querySelector(".gt-label").textContent === "张三"; })[0];
    ok(!!z, "树中应出现使用人张三");
    z.click();
    eq(document.querySelectorAll("#manage-table-area tr[data-device-id]").length, 2);
  });

  T("P2-20", "多人多设备行支持预设与新增登记项", function () {
    reset();
    L.commit(function (s) { s.presets.dept = ["财务部"]; });
    go("register");
    clickAct("add-extra-row");
    var row = document.querySelector("[data-extra-row]");
    var dept = row.querySelector('[data-x="dept"]');
    ok(!!dept.getAttribute("list"), "部门应有预设建议");
    var dl = document.getElementById(dept.getAttribute("list"));
    ok(dl && Array.prototype.some.call(dl.options, function (o) { return o.value === "财务部"; }), "部门预设应出现在建议中");
    var nameInput = row.querySelector('[data-x="name"]');
    var ndl = document.getElementById(nameInput.getAttribute("list"));
    ok(ndl && Array.prototype.some.call(ndl.options, function (o) { return o.value === "台式机"; }), "设备类型预设应出现在建议中");
    L.ops.addField({ label: "设备型号", type: "text" });
    clickAct("add-extra-row");
    var rows = document.querySelectorAll("[data-extra-row]");
    eq(rows.length, 2);
    ok(rows[1].textContent.indexOf("设备型号") >= 0, "新增登记项应出现在后续设备行");
  });

  T("P2-21", "IP 地址格式校验", function () {
    reset();
    go("register");
    setField("name", "打印机");
    setField("ip", "999.1.1.1");
    clickAct("register-save");
    eq(L.state.devices.length, 0);
    var err = document.querySelector('[data-err-for="ip"]');
    ok(err && err.textContent.indexOf("格式") >= 0, "应提示格式不正确");
    setField("ip", "10.0.0.1, 300.1.1.1");
    clickAct("register-save");
    eq(L.state.devices.length, 0, "多个 IP 中有一个非法也应拦下");
  });

  T("P2-22", "同分部重复 IP 需确认", function () {
    reset();
    L.ops.addDevice({ name: "打印机", division: "总部", ip: "10.0.0.1" });
    go("register");
    setField("name", "笔记本");
    setField("division", "总部");
    setField("ip", "10.0.0.1");
    clickAct("register-save");
    ok(document.querySelector(".modal-mask"), "应弹出重复确认");
    ok(document.querySelector(".modal-body").textContent.indexOf("10.0.0.1") >= 0);
    document.querySelector('[data-modal-action="cancel"]').click();
    eq(L.state.devices.length, 1, "取消不应保存");
    clickAct("register-save");
    document.querySelector('[data-modal-action="ok"]').click();
    eq(L.state.devices.length, 2, "确认后应保存");
  });

  T("P4-18", "首页卡片可点击查看对应信息", function () {
    reset();
    L.ops.addDevice({ name: "打印机", division: "总部", dept: "行政部" });
    L.ops.addDevice({ name: "笔记本", division: "总部", dept: "技术部" });
    go("home");
    document.querySelector('[data-act="stat-divisions"]').click();
    ok(document.querySelector(".modal-mask"), "分部卡应打开明细");
    var rows = document.querySelectorAll(".pick-row");
    eq(rows.length, 1);
    ok(rows[0].textContent.indexOf("总部") >= 0);
    rows[0].click();
    fireHash();
    eq(L.ui.route, "manage");
    eq(L.ui.manageNode, "div:总部");
    eq(document.querySelectorAll("#manage-table-area tr[data-device-id]").length, 2);
  });

  T("P4-19", "部门卡与设备类型卡可下钻", function () {
    reset();
    L.ops.addDevice({ name: "打印机", division: "总部", dept: "行政部" });
    L.ops.addDevice({ name: "笔记本", division: "总部", dept: "技术部" });
    go("home");
    document.querySelector('[data-act="stat-depts"]').click();
    var rows = document.querySelectorAll(".pick-row");
    eq(rows.length, 2, "应列出两个部门");
    rows[0].click();
    fireHash();
    eq(L.ui.manageNode.indexOf("dept:") === 0, true);
    go("home");
    var typeCard = document.querySelector('[data-act="type-card"][data-type="打印机"]');
    ok(!!typeCard, "类型卡应可点击");
    typeCard.click();
    fireHash();
    eq(L.ui.route, "manage");
    eq(document.querySelectorAll("#manage-table-area tr[data-device-id]").length, 1);
    eq(document.querySelector("[data-mg-filter]").value, "打印机");
  });

  T("P6-14", "每台设备二维码内容唯一", function () {
    reset();
    var a = L.ops.addDevice({ name: "打印机", ip: "1.1.1.1" }).device;
    var b = L.ops.addDevice({ name: "打印机", ip: "1.1.1.1" }).device;
    var pa = L.qr.payload(a), pb = L.qr.payload(b);
    ok(pa !== pb, "两台设备二维码内容应不同");
    ok(L.qr.svg(pa).indexOf("<svg") === 0, "应生成 SVG 二维码");
  });

  T("P6-15", "二维码内容固定为设备编码", function () {
    reset();
    var d = L.ops.addDevice({ name: "打印机", ip: "10.1.1.1" }).device;
    eq(L.qr.payload(d), d.code, "二维码内容应等于设备编码");
    go("settings");
    ok(!document.querySelector('[data-act="qr-toggle"][data-kind="content"]'), "不应再有二维码内容勾选项");
    ok(document.querySelector(".card-body").textContent.indexOf("固定为设备编码") >= 0 || document.body.textContent.indexOf("固定为设备编码") >= 0);
  });

  T("P6-16", "批量打印标签预览", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    L.ops.addDevice({ name: "笔记本" });
    go("manage");
    var all = document.querySelector("[data-act='select-all']");
    all.checked = true;
    all.dispatchEvent(new Event("change", { bubbles: true }));
    clickAct("batch-labels");
    ok(document.querySelector(".modal-mask"), "应打开标签预览");
    eq(document.querySelectorAll(".qr-label").length, 2);
    ok(document.querySelector(".modal-head h2").textContent.indexOf("2 张") >= 0);
  });

  T("P6-17", "设备详情显示二维码与打印标签按钮", function () {
    reset();
    L.ops.addDevice({ name: "打印机", ip: "1.1.1.1" });
    go("manage");
    rowByName("打印机").click();
    ok(document.querySelector(".drawer .qr-label svg"), "详情应显示二维码标签");
    var btns = document.querySelectorAll(".drawer [data-act='device-print']");
    eq(btns.length, 1, "只保留一个打印按钮");
    eq(btns[0].textContent, "打印标签");
    document.querySelector(".drawer [data-act='drawer-close']").click();
  });

  T("P6-18", "设置页显示标签格式预览并随勾选更新", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    go("settings");
    var prev = document.querySelector(".qr-preview");
    ok(prev && prev.querySelector(".qr-label svg"), "应有标签格式预览");
    ok(prev.textContent.indexOf("192.168.1.21") >= 0, "预览应显示示例 IP");
    var cb = document.querySelector('[data-act="qr-toggle"][data-kind="label"][data-key="ip"]');
    cb.checked = false;
    cb.dispatchEvent(new Event("change", { bubbles: true }));
    ok(document.querySelector(".qr-preview").textContent.indexOf("192.168.1.21") < 0, "取消勾选后预览应去掉 IP");
  });

  T("P6-19", "默认小标签并可切换大标签", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    go("settings");
    ok(document.querySelector(".qr-preview .ql-small"), "默认应为小标签");
    eq(L.state.prefs.qrStyle, "small");
    document.querySelector('[data-act="qr-style"][data-style="large"]').click();
    document.querySelector('[data-act="settings-save"][data-card="qr"]').click();
    ok(document.querySelector(".qr-preview .ql-large"), "应切换为大标签");
    eq(L.state.prefs.qrStyle, "large");
    ok(document.querySelector(".qr-preview .ql-title").textContent.indexOf("固定资产卡片") >= 0);
    go("manage");
    rowByName("打印机").click();
    ok(document.querySelector(".drawer .ql-large"), "详情标签应使用所选样式");
    document.querySelector(".drawer [data-act='drawer-close']").click();
  });

  T("P6-20", "标签标题带冒号且排版整齐", function () {
    reset();
    L.ops.addDevice({ name: "打印机", ip: "192.168.1.21" });
    go("settings");
    document.querySelector('[data-act="qr-style"][data-style="large"]').click();
    var prev = document.querySelector(".qr-preview .ql-large");
    ok(!!prev, "应有大标签预览");
    ok(prev.querySelector(".ql-title").textContent.indexOf("固定资产卡片") >= 0);
    var k = prev.querySelector(".ql-k");
    ok(k.textContent.indexOf("设备类型：") >= 0, "字段名应带中文冒号");
    ok(prev.querySelector(".ql-qr svg"), "大标签应含二维码");
    eq(getComputedStyle(prev.querySelector(".ql-title")).textAlign, "center", "标题应居中");
    document.querySelector('[data-act="qr-style"][data-style="small"]').click();
    var sp = document.querySelector(".qr-preview .ql-small .ql-line span");
    ok(sp.textContent.indexOf("：") >= 0, "小标签字段名应带冒号");
  });

  T("P6-21", "标签尺寸与纸张大小标注", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    go("settings");
    var sizes = Array.prototype.map.call(document.querySelectorAll(".qs-size"), function (e) { return e.textContent; });
    ok(sizes.indexOf("80 × 80 mm") >= 0, "大标签应标注 80×80");
    ok(sizes.indexOf("80 × 30 mm") >= 0, "小标签应标注 80×30");
    document.querySelector('[data-act="qr-style"][data-style="large"]').click();
    var large = document.querySelector(".qr-preview .ql-large");
    var lw = parseFloat(getComputedStyle(large).width);
    var lh = parseFloat(getComputedStyle(large).height);
    ok(lw > 290 && lw < 315, "大标签宽应约 80mm");
    ok(lh > 290 && lh < 315, "大标签高应约 80mm");
    document.querySelector('[data-act="qr-style"][data-style="small"]').click();
    var small = document.querySelector(".qr-preview .ql-small");
    var sw = parseFloat(getComputedStyle(small).width);
    var sh = parseFloat(getComputedStyle(small).height);
    ok(sw > 290 && sw < 315, "小标签宽应约 80mm");
    ok(sh > 100 && sh < 125, "小标签高应约 30mm");
  });

  T("P6-22", "大标签标题可自定义", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    go("settings");
    var input = document.querySelector("[data-qr-title]");
    ok(input && input.value === "固定资产卡片");
    input.value = "IT 资产卡";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    document.querySelector('[data-act="settings-save"][data-card="qr"]').click();
    eq(L.state.prefs.qrTitle, "IT 资产卡");
    document.querySelector('[data-act="qr-style"][data-style="large"]').click();
    ok(document.querySelector(".qr-preview .ql-title").textContent.indexOf("IT 资产卡") >= 0);
  });

  T("P6-23", "大标签二维码只占下方区域", function () {
    reset();
    L.ops.addDevice({ name: "打印机", ip: "1.1.1.1" });
    go("settings");
    document.querySelector('[data-act="qr-style"][data-style="large"]').click();
    var rows = document.querySelectorAll(".qr-preview .ql-table tbody tr");
    eq(rows.length, 6, "标题行 + 5 个字段行");
    eq(rows[1].querySelector(".ql-v").getAttribute("colspan"), "2", "上方字段应通栏");
    var qr = document.querySelector(".qr-preview .ql-qr");
    eq(qr.getAttribute("rowspan"), "4", "二维码应跨最后 4 行");
    eq(rows[2].querySelector(".ql-v").getAttribute("colspan"), null, "二维码起始行起值列不再通栏");
  });

  T("P6-24", "设备编码格式与唯一性", function () {
    reset();
    var a = L.ops.addDevice({ name: "打印机" }).device;
    var b = L.ops.addDevice({ name: "打印机" }).device;
    ok(/^SB\d{12}$/.test(a.code), "编码应为前缀+8位日期+4位随机数：" + a.code);
    ok(a.code !== b.code, "两台设备编码不应重复");
    eq(a.code.slice(0, 2), "SB");
    eq(L.qr.payload(a), a.code, "二维码内容应就是设备编码");
  });

  T("P6-25", "编码前缀可自定义", function () {
    reset();
    go("settings");
    var input = document.querySelector("[data-code-prefix]");
    ok(input && input.value === "SB");
    input.value = "it";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    document.querySelector('[data-act="settings-save"][data-card="code"]').click();
    eq(L.state.prefs.codePrefix, "IT");
    var d = L.ops.addDevice({ name: "笔记本" }).device;
    ok(d.code.indexOf("IT") === 0, "新设备应使用新前缀");
  });

  T("P6-26", "编码在表格、详情与二维码中显示", function () {
    reset();
    var d = L.ops.addDevice({ name: "打印机" }).device;
    go("manage");
    eq(document.querySelector(".code-cell").textContent, d.code);
    rowByName("打印机").click();
    eq(document.querySelector(".drawer .code-text").textContent, d.code);
    ok(L.qr.payload(d).indexOf(d.code) >= 0, "二维码内容应包含编码");
    document.querySelector(".drawer [data-act='drawer-close']").click();
  });

  T("P6-27", "大标签最多选 8 条信息", function () {
    reset();
    for (var i = 1; i <= 4; i++) L.ops.addField({ label: "字段" + i, type: "text" });
    go("settings");
    document.querySelector('[data-act="qr-style"][data-style="large"]').click();
    var extras = L.state.fields.filter(function (f) { return !f.builtin; }).map(function (f) { return f.key; });
    function toggle(key) {
      var el = document.querySelector('[data-act="qr-toggle"][data-kind="label"][data-key="' + key + '"]');
      el.checked = true;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    ok(L.state.prefs.qrLabel.length <= 5);
    toggle(extras[0]); toggle(extras[1]); toggle(extras[2]);
    document.querySelector('[data-act="settings-save"][data-card="qr"]').click();
    eq(L.state.prefs.qrLabel.length, 8);
    toggle(extras[3]);
    eq(document.querySelectorAll(".qr-check input:checked").length, 8, "第 9 条不应被选中");
    ok(document.querySelector("#toast-root").textContent.indexOf("最多选择 8 条") >= 0, "应提示上限");
  });

  T("P6-28", "切换到小标签自动限制为 4 条", function () {
    reset();
    for (var i = 1; i <= 4; i++) L.ops.addField({ label: "字段" + i, type: "text" });
    go("settings");
    document.querySelector('[data-act="qr-style"][data-style="large"]').click();
    var extras = L.state.fields.filter(function (f) { return !f.builtin; }).map(function (f) { return f.key; });
    extras.slice(0, 3).forEach(function (key) {
      var el = document.querySelector('[data-act="qr-toggle"][data-kind="label"][data-key="' + key + '"]');
      el.checked = true;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    document.querySelector('[data-act="settings-save"][data-card="qr"]').click();
    eq(L.state.prefs.qrLabel.length, 8);
    document.querySelector('[data-act="qr-style"][data-style="small"]').click();
    document.querySelector('[data-act="settings-save"][data-card="qr"]').click();
    eq(L.state.prefs.qrLabel.length, 4, "小标签应只保留 4 条");
    ok(document.querySelector("#toast-root").textContent.indexOf("最多显示 4 条") >= 0);
    eq(document.querySelectorAll(".qr-preview .ql-line").length, 4);
  });

  T("P6-29", "默认小标签且二维码下显示日期", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    go("settings");
    ok(document.querySelector(".qr-preview .ql-small"), "默认应为小标签");
    var date = document.querySelector(".qr-preview .ql-date");
    ok(!!date, "二维码下应有日期");
    ok(/^\d{4}-\d{2}-\d{2}$/.test(date.textContent), "日期应为数字格式：" + (date ? date.textContent : ""));
    document.querySelector('[data-act="qr-style"][data-style="large"]').click();
    ok(!!document.querySelector(".qr-preview .ql-large .ql-date"), "大标签也应有日期");
  });

  T("P6-30", "标签预览可切换大小标签并打印", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    L.ops.addDevice({ name: "笔记本" });
    go("manage");
    var all = document.querySelector("[data-act='select-all']");
    all.checked = true;
    all.dispatchEvent(new Event("change", { bubbles: true }));
    clickAct("batch-labels");
    ok(document.querySelector(".modal-head h2").textContent.indexOf("标签预览") >= 0, "标题应为标签预览");
    ok(document.querySelector(".qr-sheet .ql-small"), "默认应按小标签预览");
    ok(document.querySelector('[data-act="preview-size"][data-style="large"]'), "应有大标签选项");
    ok(document.querySelector('[data-act="preview-size"][data-style="small"]'), "应有小标签选项");
    document.querySelector('[data-act="preview-size"][data-style="large"]').click();
    ok(document.querySelector(".qr-sheet .ql-large"), "选大标签后预览应切换");
    ok(document.querySelector(".qr-preview-style").textContent.indexOf("80 × 80") >= 0);
    document.querySelector('[data-act="preview-size"][data-style="small"]').click();
    ok(document.querySelector(".qr-sheet .ql-small"), "选小标签后预览应切换");
    ok(document.querySelector(".qr-preview-style").textContent.indexOf("80 × 30") >= 0);
    var printed = 0, orig = window.print;
    window.print = function () { printed++; };
    document.querySelector('[data-modal-action="print"]').click();
    window.print = orig;
    document.querySelector('[data-modal-action="close"]').click();
  });

  T("P6-31", "详情打印标签打开预览并可切换大小", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    go("manage");
    rowByName("打印机").click();
    document.querySelector(".drawer [data-act='device-print']").click();
    ok(document.querySelector(".modal-head h2").textContent.indexOf("标签预览") >= 0, "应打开标签预览");
    ok(document.querySelector(".qr-sheet .ql-small"), "默认按小标签预览");
    document.querySelector('[data-act="preview-size"][data-style="large"]').click();
    ok(document.querySelector(".qr-sheet .ql-large"), "切换后预览应变为大标签");
    document.querySelector('[data-modal-action="close"]').click();
    document.querySelector(".drawer [data-act='drawer-close']").click();
  });

  T("P6-32", "批量标签预览不重叠", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    L.ops.addDevice({ name: "笔记本" });
    L.ops.addDevice({ name: "服务器" });
    go("manage");
    var all = document.querySelector("[data-act='select-all']");
    all.checked = true;
    all.dispatchEvent(new Event("change", { bubbles: true }));
    clickAct("batch-labels");
    var labels = Array.prototype.slice.call(document.querySelectorAll(".qr-sheet .qr-label"));
    eq(labels.length, 3);
    for (var i = 0; i < labels.length; i++) {
      for (var j = i + 1; j < labels.length; j++) {
        var a = labels[i].getBoundingClientRect();
        var b = labels[j].getBoundingClientRect();
        var overlap = !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 ||
          a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
        ok(!overlap, "标签 " + (i + 1) + " 与 " + (j + 1) + " 不应重叠");
      }
    }
    var sheet = document.querySelector(".qr-sheet");
    ok(sheet.scrollWidth <= sheet.clientWidth + 2, "预览不应横向溢出");
    document.querySelector('[data-modal-action="close"]').click();
  });

  T("P6-33", "设置每个大项有保存按钮且默认不自动保存", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    go("settings");
    var saves = document.querySelectorAll('[data-act="settings-save"]');
    eq(saves.length, 5, "登记/预设/编码/标签/数据应有保存按钮，安全没有");
    ok(!document.querySelector('[data-card="security"]'), "安全卡片不应有保存按钮");
    ok(document.querySelector('[data-act="settings-save"][data-card="qr"]').closest(".card-foot"), "保存按钮应在卡片底部");
    var input = document.querySelector("[data-code-prefix]");
    input.value = "IT";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    eq(L.state.prefs.codePrefix, "SB", "未点保存不应写入");
    document.querySelector('[data-act="settings-save"][data-card="code"]').click();
    eq(L.state.prefs.codePrefix, "IT", "点保存后应写入");
    document.querySelector('[data-act="qr-style"][data-style="large"]').click();
    eq(L.state.prefs.qrStyle, "small", "切换样式未保存时不应写入");
    document.querySelector('[data-act="settings-save"][data-card="qr"]').click();
    eq(L.state.prefs.qrStyle, "large", "保存后应写入");
  });

  T("P6-34", "登记管理默认显示 8 条并可滚动", function () {
    reset();
    for (var i = 1; i <= 4; i++) L.ops.addField({ label: "字段" + i, type: "text" });
    go("settings");
    var box = document.querySelector(".fields-scroll");
    ok(!!box, "应有滚动容器");
    ok(box.scrollHeight > box.clientHeight, "超过 8 条应出现纵向滚动");
    ok(box.clientHeight <= 470, "默认高度应约等于 8 行");
    var save = document.querySelector('[data-act="settings-save"][data-card="fields"]');
    ok(save && !save.closest(".fields-scroll"), "保存按钮应在滚动区外");
  });

  T("P6-36", "数据文件快照可导出与恢复", function () {
    reset();
    L.ops.addDevice({ name: "打印机", ip: "1.1.1.1" });
    var snap = L.fs.snapshot();
    eq(snap.devices.length, 1);
    ok(Array.isArray(snap.logs) && Array.isArray(snap.fields));
    snap.devices = [];
    var r = L.fs.apply(JSON.parse(JSON.stringify(snap)));
    ok(r.ok, r.error || "应能恢复");
    eq(L.state.devices.length, 0);
  });

  T("P6-37", "数据文件写入包含设备与日志", function () {
    reset();
    L.ops.addDevice({ name: "打印机" });
    var written = null;
    L.fs.setIO({ write: function (t) { written = t; }, read: function () { return null; } });
    L.fs.useMock();
    L.fs.saveNow(true);
    ok(!!written, "应写入数据文件");
    var obj = JSON.parse(written);
    eq(obj.devices.length, 1);
    ok(Array.isArray(obj.logs));
    ok(obj.app === "设备登记管理系统");
  });

  T("P6-38", "移动端顶栏与抽屉菜单", function () {
    if (window.innerWidth > 900) return "桌面宽度，跳过";
    var bar = document.getElementById("mobile-bar");
    ok(getComputedStyle(bar).display !== "none", "应显示移动顶栏");
    var sb = document.getElementById("sidebar");
    sb.style.transition = "none";
    ok(sb.getBoundingClientRect().right <= 1, "侧栏默认应收起");
    clickAct("toggle-nav");
    ok(document.body.classList.contains("nav-open"), "点汉堡应打开侧栏");
    ok(sb.getBoundingClientRect().left >= 0, "侧栏应滑出");
    document.getElementById("nav-overlay").click();
    ok(!document.body.classList.contains("nav-open"), "点遮罩应关闭侧栏");
    sb.style.transition = "";
    ok(document.documentElement.scrollWidth <= window.innerWidth + 1, "页面不应横向溢出");
  });

  /* ---------------- 输出 ---------------- */
  var failed = cases.filter(function (c) { return !c.ok; });
  var report = {
    phase: "P0",
    total: cases.length,
    passed: cases.length - failed.length,
    failed: failed.length,
    cases: cases,
    errors: runtimeErrors
  };
  var json = JSON.stringify(report);
  var bytes = new TextEncoder().encode(json);
  var bin = "";
  for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  var pre = document.createElement("pre");
  pre.id = "selftest-json";
  pre.setAttribute("data-b64", btoa(bin));
  pre.textContent = json;
  document.body.appendChild(pre);
  document.title = "SELFTEST " + report.passed + "/" + report.total;
})();
