/* ============================================================
   文明III · 帝国成就系统
   - 自动监测存档状态，解锁 26 项成就
   - 侧栏入口 + 成就面板（分类筛选 / 进度展示）
   - 本地持久化（localStorage），不影响原存档格式
   - 监听奇遇系统事件（奇遇宝珠收集 / 黄金 / 深空）
   ============================================================ */
(function () {
    "use strict";
    if (window.__cn3_achievements_loaded) return;
    window.__cn3_achievements_loaded = true;

    var T = window.cn3T || function (zh, en) { return zh; };
    var F = window.cn3Fmt || function (zh, en, p) { return zh; };
    var EN = !!(window.cn3IsEn && window.cn3IsEn());

    var STORE_KEY = "cn3_achievements_v1";

    var CATS = [
        ["all", T("全部", "All")],
        ["growth", T("发展", "Growth")],
        ["science", T("科技", "Science")],
        ["culture", T("文明", "Culture")],
        ["military", T("军事", "Military")],
        ["explore", T("探索", "Exploration")],
        ["mystery", T("奇遇", "Mystery")]
    ];

    var CAT_NAME = {};
    for (var ci = 0; ci < CATS.length; ci++) CAT_NAME[CATS[ci][0]] = CATS[ci][1];

    /* 支援 / 非战斗单位不计入“兵力” */
    var SUPPORT = {
        governor: 1, slaver: 1, scout: 1, explorer: 1, worker: 1, engineer: 1,
        archeologist: 1, spy: 1, caravan: 1, caravel: 1, plague_doctor: 1
    };

    var ACHS = [
        /* 发展 */
        { id: "first_city", cat: "growth", icon: "fa-flag", name: T("初立城邦", "First Settlement"), desc: T("建立你的第一座城市", "Found your first city"), goal: 1, get: function (c) { return c.cities; } },
        { id: "pop_50", cat: "growth", icon: "fa-users", name: T("人烟阜盛", "Bustling Populace"), desc: T("帝国总人口达到 50", "Reach a total empire population of 50"), goal: 50, get: function (c) { return c.pop; } },
        { id: "cities_5", cat: "growth", icon: "fa-city", name: T("五城联盟", "League of Five Cities"), desc: T("同时拥有 5 座城市", "Own 5 cities at the same time"), goal: 5, get: function (c) { return c.cities; } },
        { id: "cities_10", cat: "growth", icon: "fa-landmark", name: T("十城帝国", "Ten-City Empire"), desc: T("同时拥有 10 座城市", "Own 10 cities at the same time"), goal: 10, get: function (c) { return c.cities; } },
        { id: "cities_20", cat: "growth", icon: "fa-crown", name: T("二十城霸业", "Twenty-City Hegemony"), desc: T("同时拥有 20 座城市", "Own 20 cities at the same time"), goal: 20, get: function (c) { return c.cities; } },
        { id: "gold_1m", cat: "growth", icon: "fa-coins", name: T("富甲天下", "Wealthiest Under Heaven"), desc: T("国库金币达到 1,000,000", "Accumulate 1,000,000 gold in the treasury"), goal: 1000000, get: function (c) { return c.gold; } },
        { id: "buildings_30", cat: "growth", icon: "fa-hammer", name: T("基建狂魔", "Master Builder"), desc: T("累计建成 30 座建筑", "Construct 30 buildings in total"), goal: 30, get: function (c) { return c.buildings; } },

        /* 科技 */
        { id: "science_first", cat: "science", icon: "fa-flask", name: T("知识火种", "Spark of Knowledge"), desc: T("完成首项科技研究", "Complete your first technology"), goal: 1, get: function (c) { return c.sciences; } },
        { id: "science_20", cat: "science", icon: "fa-book", name: T("博学鸿儒", "Great Scholar"), desc: T("完成 20 项科技研究", "Complete 20 technologies"), goal: 20, get: function (c) { return c.sciences; } },
        { id: "science_future", cat: "science", icon: "fa-rocket", name: T("未来已来", "The Future Is Here"), desc: T("完成「未来科技」研究", "Complete Future Technology research"), goal: 1, get: function (c) { return c.future; } },
        { id: "science_singularity", cat: "science", icon: "fa-infinity", name: T("奇点降临", "Singularity Descends"), desc: T("完成「奇点」研究", "Complete Singularity research"), goal: 1, get: function (c) { return c.singularity; } },

        /* 文明 */
        { id: "policy_5", cat: "culture", icon: "fa-scroll", name: T("制度先驱", "Institutional Pioneer"), desc: T("采纳 5 项社会政策", "Adopt 5 social policies"), goal: 5, get: function (c) { return c.policies; } },
        { id: "wonder_1", cat: "culture", icon: "fa-university", name: T("奇迹缔造者", "Wonder Builder"), desc: T("建成 1 座世界奇迹", "Build 1 World Wonder"), goal: 1, get: function (c) { return c.wonders; } },
        { id: "wonder_5", cat: "culture", icon: "fa-place-of-worship", name: T("奇迹之国", "Land of Wonders"), desc: T("同时拥有 5 座世界奇迹", "Own 5 World Wonders at the same time"), goal: 5, get: function (c) { return c.wonders; } },

        /* 军事 */
        { id: "army_100", cat: "military", icon: "fa-shield-alt", name: T("强军之路", "Road to a Strong Army"), desc: T("总兵力达到 100", "Reach a total army size of 100"), goal: 100, get: function (c) { return c.army; } },
        { id: "army_1000", cat: "military", icon: "fa-chess-king", name: T("百战之师", "Army of a Hundred Battles"), desc: T("总兵力达到 1,000", "Reach a total army size of 1,000"), goal: 1000, get: function (c) { return c.army; } },
        { id: "battle_first", cat: "military", icon: "fa-trophy", name: T("初战告捷", "First Victory"), desc: T("取得首场战斗胜利", "Win your first battle"), goal: 1, get: function (c) { return c.battlesWon; } },
        { id: "city_capture", cat: "military", icon: "fa-flag-checkered", name: T("开疆拓土", "Expand the Realm"), desc: T("攻占一座敌方城市", "Capture an enemy city"), goal: 1, get: function (c) { return c.citiesCaptured; } },
        { id: "alien_slayer", cat: "military", icon: "fa-dragon", name: T("外星克星", "Alien Slayer"), desc: T("摧毁一座外星据点", "Destroy an alien stronghold"), goal: 1, get: function (c) { return c.alienKills; } },

        /* 探索 */
        { id: "explore_1000", cat: "explore", icon: "fa-compass", name: T("探索者", "Explorer"), desc: T("探索 1,000 个地块", "Explore 1,000 tiles"), goal: 1000, get: function (c) { return c.explored; } },
        { id: "explore_4000", cat: "explore", icon: "fa-map-marked-alt", name: T("制图师", "Cartographer"), desc: T("探索 4,000 个地块", "Explore 4,000 tiles"), goal: 4000, get: function (c) { return c.explored; } },

        /* 奇遇 */
        { id: "orb_first", cat: "mystery", icon: "fa-gem", name: T("奇遇猎人", "Encounter Hunter"), desc: T("收集 1 枚奇遇宝珠", "Collect 1 encounter orb"), goal: 1, get: function (c) { return c.orbs; } },
        { id: "orb_5", cat: "mystery", icon: "fa-star", name: T("星运眷顾", "Star-Favored"), desc: T("收集 5 枚奇遇宝珠", "Collect 5 encounter orbs"), goal: 5, get: function (c) { return c.orbs; } },
        { id: "orb_golden", cat: "mystery", icon: "fa-sun", name: T("黄金之手", "Golden Touch"), desc: T("收集一枚黄金宝珠", "Collect a Golden Orb"), goal: 1, get: function (c) { return c.golden; } },
        { id: "orb_void", cat: "mystery", icon: "fa-moon", name: T("深空之眼", "Eye of the Void"), desc: T("收集一枚深空宝珠", "Collect a Void Orb"), goal: 1, get: function (c) { return c.void; } },
        { id: "rebirth_first", cat: "mystery", icon: "fa-sync-alt", name: T("轮回者", "Reborn"), desc: T("完成一次转生", "Complete one rebirth"), goal: 1, get: function (c) { return c.rebirths; } }
    ];

    var ACH_BY_ID = {};
    for (var ai = 0; ai < ACHS.length; ai++) ACH_BY_ID[ACHS[ai].id] = ACHS[ai];

    function defaultState() {
        return {
            unlocked: {},
            stats: { orbs: 0, golden: 0, "void": 0, battlesWon: 0, citiesCaptured: 0, alienKills: 0 },
            lastReportMaxId: null
        };
    }

    function loadState() {
        var st = defaultState();
        try {
            var raw = localStorage.getItem(STORE_KEY);
            if (raw) {
                var obj = JSON.parse(raw);
                if (obj && typeof obj === "object") {
                    if (obj.unlocked && typeof obj.unlocked === "object") st.unlocked = obj.unlocked;
                    if (obj.stats && typeof obj.stats === "object") {
                        for (var k in st.stats) {
                            if (Object.prototype.hasOwnProperty.call(st.stats, k)) {
                                var v = Number(obj.stats[k]);
                                st.stats[k] = isFinite(v) ? v : 0;
                            }
                        }
                    }
                    if (typeof obj.lastReportMaxId === "number") st.lastReportMaxId = obj.lastReportMaxId;
                }
            }
        } catch (e) { /* localStorage 不可用时使用内存状态 */ }
        return st;
    }

    function saveState() {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
    }

    var state = loadState();
    var modalEl = null;
    var activeCat = "all";
    var toastQueue = [];
    var toastBusy = false;

    function safe(fn, fallback) {
        try {
            var v = fn();
            return v === null || v === undefined ? fallback : v;
        } catch (e) { return fallback; }
    }

    function fmtVal(v) {
        v = Number(v) || 0;
        if (EN) {
            if (v >= 1000000000) return (v / 1000000000).toFixed(2).replace(/\.00$/, "") + "B";
            if (v >= 1000000) return (v / 1000000).toFixed(2).replace(/\.00$/, "") + "M";
            if (v >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, "") + "K";
            return String(Math.floor(v));
        }
        if (v >= 100000000) return (v / 100000000).toFixed(2).replace(/\.00$/, "") + "亿";
        if (v >= 10000) return (v / 10000).toFixed(1).replace(/\.0$/, "") + "万";
        return String(Math.floor(v));
    }

    function unlockedCount() {
        var n = 0;
        for (var i = 0; i < ACHS.length; i++) {
            if (state.unlocked[ACHS[i].id]) n++;
        }
        return n;
    }

    function fmtDate(ts) {
        try {
            var d = new Date(ts);
            if (isNaN(d.getTime())) return "";
            var m = d.getMonth() + 1, day = d.getDate();
            return d.getFullYear() + "-" + (m < 10 ? "0" + m : m) + "-" + (day < 10 ? "0" + day : day);
        } catch (e) { return ""; }
    }

    /* ---------- 从当前游戏状态构建成就指标 ---------- */
    function buildCtx(g) {
        var ds = g.ds, conf = g.conf || {}, data = g.data;
        if (!ds || !data || !data.players) return null;
        var p = safe(function () { return ds.player(0); }, null) || data.players[0];
        if (!p) return null;

        var cities = p.cities || [];
        var pop = 0, gold = 0, buildings = 0, wonders = 0, army = 0;
        var alienNames = (conf.civilizations && conf.civilizations.aliens && conf.civilizations.aliens.vil_names) || [];
        var alienOwned = 0;

        for (var i = 0; i < cities.length; i++) {
            var c = cities[i];
            pop += safe(function () { return Number(ds.pop(c)) || 0; }, 0);
            gold += Number(c.gold) || 0;
            if (alienNames.length && alienNames.indexOf(c.name) !== -1) alienOwned++;

            var bs = c.buildings || {};
            for (var bid in bs) {
                if (!Object.prototype.hasOwnProperty.call(bs, bid)) continue;
                var b = bs[bid];
                if (b && b.done) {
                    buildings++;
                    if (conf.buildings && conf.buildings[bid] && conf.buildings[bid].wonder) wonders++;
                }
            }

            var tr = c.troops || {};
            for (var tid in tr) {
                if (!Object.prototype.hasOwnProperty.call(tr, tid)) continue;
                var n = Number(tr[tid]) || 0;
                if (n > 0 && !SUPPORT[tid] && !(conf.troops && conf.troops[tid] && conf.troops[tid].special)) {
                    army += n;
                }
            }
        }

        var sc = p.sciences || {};
        var sciences = 0;
        for (var sid in sc) {
            if (Object.prototype.hasOwnProperty.call(sc, sid) && sc[sid] && sc[sid].done) sciences++;
        }

        var policies = 0;
        if (p.policies) {
            policies = (p.policies.policies ? p.policies.policies.length : 0) +
                (p.policies.groups ? p.policies.groups.length : 0);
        }

        var explored = 0;
        var disc = p.discovered;
        if (disc) {
            if (disc._isCn3SparseSet) {
                explored = disc.size || 0;
            } else if (Array.isArray(disc) && disc.length) {
                for (var di = 0; di < disc.length; di++) {
                    if (disc[di]) explored++;
                }
            } else if (typeof disc === "object") {
                explored = disc.size || 0;
            }
        }

        var stats = state.stats;
        return {
            cities: cities.length,
            pop: pop,
            gold: gold,
            buildings: buildings,
            sciences: sciences,
            future: sc.future && sc.future.done ? 1 : 0,
            singularity: sc.singularity && sc.singularity.done ? 1 : 0,
            policies: policies,
            wonders: wonders,
            army: army,
            explored: explored,
            orbs: stats.orbs || 0,
            golden: stats.golden || 0,
            "void": stats["void"] || 0,
            battlesWon: stats.battlesWon || 0,
            citiesCaptured: stats.citiesCaptured || 0,
            alienKills: Math.max(stats.alienKills || 0, alienOwned > 0 ? 1 : 0),
            rebirths: Number(data.rebirths) || 0
        };
    }

    /* ---------- 战斗报告扫描：提取胜利 / 攻占 / 外星据点 ---------- */
    function isAlienReport(g, r) {
        try {
            var names = g.conf && g.conf.civilizations && g.conf.civilizations.aliens && g.conf.civilizations.aliens.vil_names;
            if (names && names.indexOf(r.name) !== -1) return true;
            var alien = null;
            (g.data.players || []).forEach(function (p) { if (p && p.civ_id === "aliens") alien = p; });
            if (alien && r.to_pid === alien.id) return true;
        } catch (e) { /* ignore */ }
        return false;
    }

    function processReports(g, reports, threshold) {
        var stats = state.stats;
        for (var i = 0; i < reports.length; i++) {
            var r = reports[i];
            if (!r || r.spy) continue;
            var id = Number(r.id) || 0;
            if (id <= threshold) continue;
            if (!r.victory) continue;
            stats.battlesWon = (stats.battlesWon || 0) + 1;
            if (r.isAttacker && r.cityTaken) {
                stats.citiesCaptured = (stats.citiesCaptured || 0) + 1;
                if (isAlienReport(g, r)) stats.alienKills = (stats.alienKills || 0) + 1;
            }
        }
    }

    function scanReports(g) {
        var reports = (g.data && g.data.reports) || [];
        var maxId = 0;
        for (var i = 0; i < reports.length; i++) {
            var id = Number(reports[i] && reports[i].id) || 0;
            if (id > maxId) maxId = id;
        }
        if (state.lastReportMaxId === null || state.lastReportMaxId === undefined) {
            processReports(g, reports, -1);
            state.lastReportMaxId = maxId;
            saveState();
        } else if (maxId < state.lastReportMaxId) {
            /* 新开一轮 / 读取较旧的存档：重置基线，后续报告继续累计 */
            state.lastReportMaxId = maxId;
            saveState();
        } else if (maxId > state.lastReportMaxId) {
            processReports(g, reports, state.lastReportMaxId);
            state.lastReportMaxId = maxId;
            saveState();
        }
    }

    /* ---------- 成就检测与解锁 ---------- */
    function check() {
        try {
            var g = window.__cv3;
            if (!g || !g.ds || !g.data || !g.data.players) { ensureNav(); return; }
            if (!/game\//.test(location.hash) && !document.querySelector("app-game")) { ensureNav(); return; }

            scanReports(g);
            var ctx = buildCtx(g);
            if (!ctx) return;

            var newly = [];
            for (var i = 0; i < ACHS.length; i++) {
                var a = ACHS[i];
                if (state.unlocked[a.id]) continue;
                var val = safe(function () { return a.get(ctx); }, 0);
                if (val >= a.goal) {
                    state.unlocked[a.id] = Date.now();
                    newly.push(a);
                }
            }
            if (newly.length) {
                saveState();
                ensureNav();
                if (modalEl) renderModal();
                queueUnlocks(newly);
            } else {
                ensureNav();
                if (modalEl) updateProgress();
            }
        } catch (e) { /* 成就检测绝不能影响游戏 */ }
    }

    /* ---------- 解锁提示 ---------- */
    function toastStack() {
        var stack = document.querySelector(".cn-ach-toasts");
        if (!stack) {
            stack = document.createElement("div");
            stack.className = "cn-ach-toasts" + (modalEl ? " is-modal" : "");
            stack.setAttribute("data-cn-no-translate", "1");
            document.body.appendChild(stack);
        }
        return stack;
    }

    function queueToast(ach) {
        toastQueue.push(ach);
        if (!toastBusy) nextToast();
    }

    function queueUnlocks(list) {
        if (list.length > 2) {
            var names = [];
            for (var i = 0; i < list.length && i < 3; i++) names.push(list[i].name);
            queueToast({
                icon: "fa-medal",
                name: T("新解锁 " + list.length + " 项成就", list.length + " achievements unlocked"),
                desc: names.join(T("、", ", ")) + (list.length > 3 ? T(" 等", " and more") : "")
            });
        } else {
            for (var j = 0; j < list.length; j++) queueToast(list[j]);
        }
    }

    function nextToast() {
        var ach = toastQueue.shift();
        if (!ach) { toastBusy = false; return; }
        toastBusy = true;
        var stack = toastStack();
        var el = document.createElement("div");
        el.className = "cn-ach-toast";
        el.setAttribute("role", "status");
        el.innerHTML =
            '<div class="cn-ach-toast-medal"><i class="fas ' + ach.icon + '"></i></div>' +
            '<div class="cn-ach-toast-body"><small>' + T("成就解锁 · ACHIEVEMENT", "ACHIEVEMENT UNLOCKED") + '</small><b>' + ach.name + '</b><span>' + ach.desc + '</span></div>';
        stack.appendChild(el);
        setTimeout(function () { el.classList.add("show"); }, 30);
        setTimeout(function () {
            el.classList.remove("show");
            setTimeout(function () {
                if (el.parentNode) el.parentNode.removeChild(el);
                nextToast();
            }, 360);
        }, 3400);
    }

    /* ---------- 侧栏入口 ---------- */
    function ensureNav() {
        var lm = document.querySelector("app-leftmenu");
        if (!lm) return;
        var ul = lm.querySelector("ul.list-group");
        if (!ul) return;
        var mini = ul.classList.contains("list-group-min");
        var total = ACHS.length;
        var cnt = unlockedCount();

        if (mini) {
            var mi = ul.querySelector("li.cn-nav-ach-mini");
            if (!mi) {
                var oldExp = lm.querySelector("li.cn-nav-ach");
                if (oldExp) oldExp.parentNode.removeChild(oldExp);
                mi = document.createElement("li");
                mi.className = "list-group-item cn-nav-ach-mini";
                mi.innerHTML = '<i class="fas fa-medal" aria-hidden="true"></i><span class="cn-ach-mini-count" data-cn-no-translate="1"></span>';
                mi.addEventListener("click", openModal);
                var expand = ul.querySelector("li.text-secondary") || null;
                if (expand) ul.insertBefore(mi, expand); else ul.appendChild(mi);
            }
            mi.title = T("成就 · Achievements（" + cnt + "/" + total + "）", "Achievements (" + cnt + "/" + total + ")");
            mi.setAttribute("aria-label", mi.title);
            var mCount = mi.querySelector(".cn-ach-mini-count");
            if (mCount && mCount.textContent !== String(cnt)) mCount.textContent = String(cnt);
            return;
        }

        var oldMini = lm.querySelector("li.cn-nav-ach-mini");
        if (oldMini) oldMini.parentNode.removeChild(oldMini);

        var item = lm.querySelector("li.cn-nav-ach");
        if (!item) {
            item = document.createElement("li");
            item.className = "list-group-item cn-nav-ach";
            item.tabIndex = 0;
            item.setAttribute("role", "button");
            item.innerHTML =
                '<i class="cn-nav-ico fas fa-medal" aria-hidden="true"></i>' +
                '<span class="cn-nav-text"><span class="cn-nav-zh">' + T("成就", "Achievements") + '</span>' +
                (EN ? '' : '<span class="cn-nav-en" data-cn-no-translate="1">Achievements</span>') + '</span>' +
                '<span class="cn-ach-badge" data-cn-no-translate="1"></span>';
            item.addEventListener("click", openModal);
            item.addEventListener("keydown", function (e) {
                if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openModal(); }
            });
            var lis = ul.querySelectorAll("li");
            var anchor = null;
            for (var i = 0; i < lis.length; i++) {
                var label = lis[i].getAttribute("data-cn-label") || (lis[i].querySelector(".cn-nav-zh") ? lis[i].querySelector(".cn-nav-zh").textContent : "");
                if (/^(帮助|Help)/.test(label) || (lis[i].title || "").indexOf("帮助") === 0) { anchor = lis[i]; break; }
            }
            if (!anchor) anchor = ul.querySelector("li.text-secondary");
            if (anchor) ul.insertBefore(item, anchor); else ul.appendChild(item);
        }
        var badge = item.querySelector(".cn-ach-badge");
        var txt = cnt + "/" + total;
        if (badge && badge.textContent !== txt) badge.textContent = txt;
        var tip = T("成就 · Achievements（" + cnt + "/" + total + "）", "Achievements (" + cnt + "/" + total + ")");
        if (item.title !== tip) item.title = tip;
        item.setAttribute("aria-label", tip);
    }

    /* ---------- 成就面板 ---------- */
    function openModal() {
        if (modalEl) return;
        activeCat = "all";
        modalEl = document.createElement("div");
        modalEl.className = "cn-ach-mask";
        modalEl.setAttribute("data-cn-no-translate", "1");
        modalEl.addEventListener("click", function (e) { if (e.target === modalEl) closeModal(); });
        document.body.appendChild(modalEl);
        var st = document.querySelector(".cn-ach-toasts");
        if (st) st.classList.add("is-modal");
        document.addEventListener("keydown", onKey);
        renderModal();
    }

    function closeModal() {
        if (!modalEl) return;
        modalEl.parentNode && modalEl.parentNode.removeChild(modalEl);
        modalEl = null;
        var st = document.querySelector(".cn-ach-toasts");
        if (st) st.classList.remove("is-modal");
        document.removeEventListener("keydown", onKey);
    }

    function onKey(e) {
        if (e.key === "Escape") closeModal();
    }

    function cardHtml(ach, ctx) {
        var un = !!state.unlocked[ach.id];
        var val = ctx ? safe(function () { return Number(ach.get(ctx)) || 0; }, 0) : 0;
        if (val > ach.goal) val = ach.goal;
        var pct = un ? 100 : Math.max(0, Math.min(100, ach.get && ctx ? (val / ach.goal) * 100 : 0));
        var stateHtml = un
            ? '<span class="cn-ach-state">' + T("已解锁", "Unlocked") + '</span>'
            : '<span class="cn-ach-prog">' + fmtVal(val) + " / " + fmtVal(ach.goal) + "</span>";
        var dateText = un ? fmtDate(state.unlocked[ach.id]) : "";
        return '<div class="cn-ach-item ' + (un ? "is-unlocked" : "is-locked") + '" data-cat="' + ach.cat + '">' +
            '<div class="cn-ach-medal"><i class="fas ' + ach.icon + '"></i></div>' +
            '<div class="cn-ach-body">' +
            '<div class="cn-ach-top"><b>' + ach.name + '</b>' + stateHtml + '</div>' +
            '<p>' + ach.desc + '</p>' +
            '<div class="cn-ach-meta"><span class="cn-ach-cat">' + CAT_NAME[ach.cat] + '</span>' +
            (dateText ? '<span class="cn-ach-date">' + dateText + '</span>' : "") +
            '</div>' +
            '<div class="cn-ach-bar"><i style="width:' + pct + '%"></i></div>' +
            '</div></div>';
    }

    function updateProgress() {
        if (!modalEl) return;
        var g = window.__cv3;
        var ctx = g ? safe(function () { return buildCtx(g); }, null) : null;
        var items = modalEl.querySelectorAll(".cn-ach-item");
        for (var i = 0; i < items.length; i++) {
            var id = items[i].getAttribute("data-id");
            var ach = ACH_BY_ID[id];
            if (!ach) continue;
            var un = !!state.unlocked[ach.id];
            var val = ctx ? safe(function () { return Number(ach.get(ctx)) || 0; }, 0) : 0;
            if (val > ach.goal) val = ach.goal;
            var prog = items[i].querySelector(".cn-ach-prog");
            var st = items[i].querySelector(".cn-ach-state");
            if (un && !st) {
                renderModal();
                return;
            }
            if (prog && !un) {
                var txt = fmtVal(val) + " / " + fmtVal(ach.goal);
                if (prog.textContent !== txt) prog.textContent = txt;
                var bar = items[i].querySelector(".cn-ach-bar i");
                if (bar) bar.style.width = Math.max(0, Math.min(100, (val / ach.goal) * 100)) + "%";
            }
        }
        var stLine = modalEl.querySelector(".cn-ach-stats-line");
        if (stLine && ctx) {
            var lineText = F("宝珠 {orbs} 枚 · 战斗胜利 {wins} 场 · 攻占城市 {caps} 座", "{orbs} Orbs · {wins} Battles Won · {caps} Cities Captured", { orbs: ctx.orbs, wins: ctx.battlesWon, caps: ctx.citiesCaptured });
            if (stLine.textContent !== lineText) stLine.textContent = lineText;
        }
    }

    function renderModal() {
        if (!modalEl) return;
        var g = window.__cv3;
        var ctx = g ? safe(function () { return buildCtx(g); }, null) : null;
        var cnt = unlockedCount(), total = ACHS.length;
        var pct = total ? Math.round((cnt / total) * 100) : 0;

        var tabs = "";
        for (var i = 0; i < CATS.length; i++) {
            var cid = CATS[i][0], cname = CATS[i][1];
            var num = 0;
            for (var j = 0; j < ACHS.length; j++) {
                if ((cid === "all" || ACHS[j].cat === cid) && state.unlocked[ACHS[j].id]) num++;
            }
            var catTotal = 0;
            for (var k = 0; k < ACHS.length; k++) if (cid === "all" || ACHS[k].cat === cid) catTotal++;
            tabs += '<button type="button" class="cn-ach-tab' + (activeCat === cid ? " active" : "") + '" data-cat="' + cid + '">' +
                cname + '<small>' + num + (cid === "all" ? "/" + total : "/" + catTotal) + '</small></button>';
        }

        var cards = "";
        for (var a = 0; a < ACHS.length; a++) {
            if (activeCat !== "all" && ACHS[a].cat !== activeCat) continue;
            var html = cardHtml(ACHS[a], ctx);
            cards += html.replace('<div class="cn-ach-item ', '<div data-id="' + ACHS[a].id + '" class="cn-ach-item ');
        }
        if (!cards) cards = '<div class="cn-ach-empty">' + T("该分类暂无成就", "No achievements in this category yet.") + '</div>';

        var statsLine = ctx
            ? F("宝珠 {orbs} 枚 · 战斗胜利 {wins} 场 · 攻占城市 {caps} 座", "{orbs} Orbs · {wins} Battles Won · {caps} Cities Captured", { orbs: ctx.orbs, wins: ctx.battlesWon, caps: ctx.citiesCaptured })
            : "";

        modalEl.innerHTML =
            '<div class="cn-ach-card" role="dialog" aria-modal="true" aria-label="' + T("帝国成就", "Empire Achievements") + '">' +
            '<div class="cn-ach-head">' +
            '<div class="cn-ach-heading"><div class="cn-ach-crest"><i class="fas fa-medal"></i></div>' +
            '<div><h3>' + T("帝国成就", "Empire Achievements") + ' <span>' + T("ACHIEVEMENTS", "") + '</span></h3><p>' + T("记录你的文明从第一座城市到星辰大海的每一步", "Chronicle every step of your civilization, from its first city to the stars.") + '</p></div></div>' +
            '<button type="button" class="cn-ach-close" aria-label="' + T("关闭", "Close") + '">×</button>' +
            '</div>' +
            '<div class="cn-ach-summary">' +
            '<div class="cn-ach-count"><b>' + cnt + '</b><span>/ ' + total + ' ' + T("已解锁", "Unlocked") + '</span></div>' +
            '<div class="cn-ach-bar-wrap"><div class="cn-ach-total-bar"><i style="width:' + pct + '%"></i></div>' +
            '<div class="cn-ach-stats-line">' + statsLine + '</div></div>' +
            '</div>' +
            '<div class="cn-ach-tabs">' + tabs + '</div>' +
            '<div class="cn-ach-grid">' + cards + '</div>' +
            '</div>';

        var closeBtn = modalEl.querySelector(".cn-ach-close");
        if (closeBtn) closeBtn.addEventListener("click", closeModal);
        var tabBtns = modalEl.querySelectorAll(".cn-ach-tab");
        for (var t = 0; t < tabBtns.length; t++) {
            tabBtns[t].addEventListener("click", function () {
                activeCat = this.getAttribute("data-cat") || "all";
                renderModal();
            });
        }
    }

    /* ---------- 奇遇事件监听 ---------- */
    window.addEventListener("cn3:encounter-collected", function (ev) {
        var d = (ev && ev.detail) || {};
        var s = state.stats;
        s.orbs = (s.orbs || 0) + 1;
        if (d.type === "golden") s.golden = (s.golden || 0) + 1;
        if (d.type === "void") s["void"] = (s["void"] || 0) + 1;
        saveState();
        check();
    });

    /* 调试 / 测试接口 */
    window.__cn3_achievements = {
        list: ACHS,
        state: state,
        check: check,
        open: openModal,
        close: closeModal,
        ensureNav: ensureNav,
        reset: function () {
            state = defaultState();
            saveState();
            if (modalEl) renderModal();
            ensureNav();
        }
    };

    setInterval(check, 1500);
    setTimeout(check, 900);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ensureNav);
    else ensureNav();
})();
