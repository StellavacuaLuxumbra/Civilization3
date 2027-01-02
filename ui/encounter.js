/* ============================================================
   文明III · 奇遇系统（奇点宝珠）
   随机出现可点击的“奇遇宝珠”，点击获得资源奖励。
   v3.3.0：新增黄金宝珠（双倍奖励）与深空宝珠（三倍奖励），
   并派发 cn3:encounter-collected 事件供成就系统统计。
   从 core.js 拆分而来，样式见 encounter.css。
   依赖主程序暴露的 window.__cv3（由 GameComponent 注入）。
   ============================================================ */
(function () {
    "use strict";
    if (window.__cn3_encounter_loaded) return;
    window.__cn3_encounter_loaded = true;

    var T = window.cn3T || function (zh, en) { return zh; };

    var CONFIG = {
        orbLifetime: 20000,
        firstDelayMin: 45000,
        firstDelayMax: 90000,
        respawnMin: 90000,
        respawnMax: 240000,
        orbSize: 78
    };

    var ORB_TYPES = {
        common: {
            id: "common", label: T("奇点宝珠", "Singularity Orb"), name: T("奇点宝珠", "Singularity Orb"),
            title: T("奇点宝珠：点击领取奖励", "Singularity Orb: click to claim reward"),
            prefix: T("奇遇！", "Encounter! "), mult: 1, progress: 1, life: 20000, weight: 72
        },
        golden: {
            id: "golden", label: T("黄金宝珠", "Golden Orb"), name: T("黄金宝珠", "Golden Orb"),
            title: T("黄金宝珠：点击领取双倍奖励", "Golden Orb: click to claim double reward"),
            prefix: T("【黄金宝珠】奇遇！", "[Golden Orb] Encounter! "), mult: 2, progress: 2, life: 16000, weight: 20
        },
        "void": {
            id: "void", label: T("深空宝珠", "Void Orb"), name: T("深空宝珠", "Void Orb"),
            title: T("深空宝珠：点击领取三倍奖励", "Void Orb: click to claim triple reward"),
            prefix: T("【深空宝珠】奇遇！", "[Void Orb] Encounter! "), mult: 3, progress: 3, life: 14000, weight: 8
        }
    };
    var ORB_ORDER = ["common", "golden", "void"];

    var PALETTES = {
        common: {
            core: ["#fff8dc", "#8fe9ff", "#5a6dff", "#1a0f4a"],
            ring: ["#fff3c9", "#7ee6ff", "#c792ff"],
            spark: "#fff2c4", dot1: "#d9f6ff", dot2: "#f3d58c", dot3: "#c9b8ff", stroke: "#e9fbff"
        },
        golden: {
            core: ["#fffbe6", "#ffe28a", "#e8a63a", "#4a2500"],
            ring: ["#fff5cc", "#ffd56a", "#ff9d2e"],
            spark: "#fff7dd", dot1: "#ffe7a8", dot2: "#ffd27a", dot3: "#ffb347", stroke: "#fff3cc"
        },
        "void": {
            core: ["#ffffff", "#e0ccff", "#945cff", "#160430"],
            ring: ["#f6eaff", "#b388ff", "#ff6ad5"],
            spark: "#ffe8ff", dot1: "#e0ccff", dot2: "#ff9ee8", dot3: "#b388ff", stroke: "#f2e4ff"
        }
    };

    function orbSvg(kind) {
        var p = PALETTES[kind] || PALETTES.common;
        return '<svg viewBox="0 0 64 64" aria-hidden="true">' +
            '<defs>' +
            '<radialGradient id="cn3-core" cx="42%" cy="38%" r="62%">' +
            '<stop offset="0" stop-color="' + p.core[0] + '"/>' +
            '<stop offset=".35" stop-color="' + p.core[1] + '"/>' +
            '<stop offset=".72" stop-color="' + p.core[2] + '"/>' +
            '<stop offset="1" stop-color="' + p.core[3] + '"/>' +
            '</radialGradient>' +
            '<linearGradient id="cn3-ring" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0" stop-color="' + p.ring[0] + '"/>' +
            '<stop offset=".5" stop-color="' + p.ring[1] + '"/>' +
            '<stop offset="1" stop-color="' + p.ring[2] + '"/>' +
            '</linearGradient>' +
            '</defs>' +
            '<ellipse cx="32" cy="34" rx="28" ry="10" fill="none" stroke="url(#cn3-ring)" stroke-width="2.4" transform="rotate(-24 32 34)" opacity=".92"/>' +
            '<ellipse cx="32" cy="34" rx="20" ry="6.4" fill="none" stroke="' + p.stroke + '" stroke-width="1.2" transform="rotate(-24 32 34)" opacity=".65"/>' +
            '<circle cx="32" cy="33" r="12.5" fill="url(#cn3-core)" stroke="' + p.stroke + '" stroke-width="1.4"/>' +
            '<path d="M45 12 L47.4 18.6 L54 21 L47.4 23.4 L45 30 L42.6 23.4 L36 21 L42.6 18.6 Z" fill="' + p.spark + '"/>' +
            '<circle cx="16" cy="17" r="1.7" fill="' + p.dot1 + '"/>' +
            '<circle cx="52" cy="45" r="1.4" fill="' + p.dot2 + '"/>' +
            '<circle cx="12" cy="42" r="1.1" fill="' + p.dot3 + '"/>' +
            '</svg>';
    }

    var orb = null;
    var orbType = null;
    var orbDeadline = 0;
    var orbLifetime = CONFIG.orbLifetime;
    var ringCircle = null;
    var ringTimer = null;
    var expireTimer = null;
    var scheduleTimer = null;

    function gameReady() {
        var g = window.__cv3;
        return !!(g && g.ds && g.data && g.data.tuto_done && !g.data.pause &&
            document.visibilityState !== "hidden" && /game\//.test(location.hash));
    }

    function fmt(n) {
        n = Math.floor(n);
        if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
        if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
        if (n >= 1e3) return (n / 1e3).toFixed(2) + "K";
        return "" + n;
    }

    function toast(msg, kind) {
        var el = document.createElement("div");
        el.className = "cn3-toast" + (kind && kind !== "common" ? " cn3-toast--" + kind : "");
        el.setAttribute("role", "status");
        el.setAttribute("data-cn-no-translate", "1");
        el.textContent = msg;
        document.body.appendChild(el);
        setTimeout(function () { el.classList.add("show"); }, 30);
        setTimeout(function () {
            el.classList.remove("show");
            setTimeout(function () { el.remove(); }, 400);
        }, 3600);
    }

    function pickReward(kindId) {
        var type = ORB_TYPES[kindId] || ORB_TYPES.common;
        var g = window.__cv3, ds = g.ds;
        var p = ds.player(0);
        var mult = type.mult;
        var rank = 0;
        try { rank = ds.currentScienceRank(0) || 0; } catch (e) { rank = 0; }
        var fail = { message: T("奇遇消散了……", "The encounter faded away..."), reward: "none", amount: 0, type: type.id, label: type.name };
        var roll = Math.random();
        try {
            if (roll < 0.35) {
                var cap = ds.capital(0);
                if (!cap) return fail;
                var max = ds.maxGold(cap);
                var base = Math.max(120, Math.floor(max * 0.04));
                var amt = Math.floor(base * mult);
                cap.gold = Math.min((cap.gold || 0) + amt, max);
                var capName = window.cnItem ? window.cnItem(cap.name) : cap.name;
                return { message: type.prefix + capName + T(" 获得 ", " gained ") + fmt(amt) + T(" 金币", " gold"), reward: "gold", amount: amt, type: type.id, label: type.name };
            } else if (roll < 0.55) {
                var f = Math.floor((15 + rank * 8) * mult);
                p.faith = (p.faith || 0) + f;
                return { message: type.prefix + T("获得 ", "Gained ") + fmt(f) + T(" 信仰", " faith"), reward: "faith", amount: f, type: type.id, label: type.name };
            } else if (roll < 0.75) {
                var c = Math.floor((15 + rank * 8) * mult);
                p.culture = (p.culture || 0) + c;
                return { message: type.prefix + T("获得 ", "Gained ") + fmt(c) + T(" 文化", " culture"), reward: "culture", amount: c, type: type.id, label: type.name };
            } else if (roll < 0.94 && p.science_queue && p.science_queue.length) {
                var sid = p.science_queue[0];
                var def = ds.conf.sciences[sid];
                var cost = ds.scienceCost(def, 0);
                var amt2 = Math.max(1, Math.floor(cost * 0.05 * mult));
                if (!p.sciences[sid]) p.sciences[sid] = { progress: 0, done: false };
                p.sciences[sid].progress += amt2;
                return { message: type.prefix + T("当前科技 +", "Current research +") + fmt(amt2) + T(" 进度", " progress"), reward: "tech", amount: amt2, type: type.id, label: type.name };
            } else {
                var prog = type.progress;
                p.progress = (p.progress || 0) + prog;
                return { message: type.prefix + T("获得 ", "Gained ") + prog + T(" 进度", " progress"), reward: "progress", amount: prog, type: type.id, label: type.name };
            }
        } catch (e) {
            return fail;
        }
    }

    function clearOrb() {
        if (ringTimer) { clearInterval(ringTimer); ringTimer = null; }
        if (expireTimer) { clearTimeout(expireTimer); expireTimer = null; }
        if (orb) { orb.remove(); orb = null; }
        orbType = null;
        ringCircle = null;
    }

    function tickRing() {
        if (!ringCircle || !orb) return;
        var left = Math.max(0, orbDeadline - Date.now());
        var ratio = 1 - left / orbLifetime;
        ringCircle.style.strokeDashoffset = String(Math.max(0, Math.min(100, ratio * 100)));
    }

    function collect() {
        if (!orb) return;
        var kind = orbType ? orbType.id : "common";
        var result = pickReward(kind);
        toast(result.message, kind);
        try {
            window.dispatchEvent(new CustomEvent("cn3:encounter-collected", {
                detail: { type: result.type, reward: result.reward, amount: result.amount, label: result.label }
            }));
        } catch (e) { /* 旧浏览器不支持 CustomEvent 构造时忽略 */ }
        clearOrb();
        schedule();
    }

    function chooseOrbType(forceType) {
        if (forceType && ORB_TYPES[forceType]) return ORB_TYPES[forceType];
        var total = 0, i;
        for (i = 0; i < ORB_ORDER.length; i++) total += ORB_TYPES[ORB_ORDER[i]].weight;
        var roll = Math.random() * total;
        for (i = 0; i < ORB_ORDER.length; i++) {
            roll -= ORB_TYPES[ORB_ORDER[i]].weight;
            if (roll < 0) return ORB_TYPES[ORB_ORDER[i]];
        }
        return ORB_TYPES.common;
    }

    function createOrbNode(type) {
        var node = document.createElement("button");
        node.type = "button";
        node.className = "cn3-orb cn3-orb--" + type.id;
        node.title = type.title;
        node.setAttribute("aria-label", type.title);
        node.setAttribute("data-cn-no-translate", "1");
        node.innerHTML =
            '<svg class="cn3-orb-ring" viewBox="0 0 80 80" aria-hidden="true">' +
            '<circle cx="40" cy="40" r="36" pathLength="100"></circle>' +
            '</svg>' +
            '<span class="cn3-orb-core">' + orbSvg(type.id) + '</span>' +
            '<span class="cn3-orb-tag" data-cn-no-translate="1">' + type.name + '</span>';
        return node;
    }

    function spawn(force, forceType) {
        if (orb) return;
        if (!force && !gameReady()) { schedule(); return; }
        var type = chooseOrbType(forceType);
        var size = CONFIG.orbSize;
        var w = window.innerWidth || 1024, h = window.innerHeight || 768;
        /* 尽量出现在主内容区域，避免遮挡侧栏导航与顶栏 */
        var minX = 24, minY = 90;
        var side = document.querySelector("app-leftmenu > div");
        if (side) {
            var sr = side.getBoundingClientRect();
            if (sr.width > 0 && sr.right < w * 0.5) minX = Math.max(minX, sr.right + 18);
        }
        var top = document.querySelector("app-topbar nav");
        if (top) {
            var tr = top.getBoundingClientRect();
            if (tr.height > 0 && tr.height < 180) minY = Math.max(minY, tr.bottom + 18);
        }
        var maxX = Math.max(minX + 30, w - size - 20);
        var maxY = Math.max(minY + 30, h - size - 88);
        var x = minX + Math.random() * Math.max(20, maxX - minX);
        var y = minY + Math.random() * Math.max(20, maxY - minY);
        orb = createOrbNode(type);
        orbType = type;
        orb.style.left = Math.round(x) + "px";
        orb.style.top = Math.round(y) + "px";
        ringCircle = orb.querySelector(".cn3-orb-ring circle");
        orbLifetime = type.life || CONFIG.orbLifetime;
        orbDeadline = Date.now() + orbLifetime;
        orb.addEventListener("click", collect);
        document.body.appendChild(orb);
        tickRing();
        ringTimer = setInterval(tickRing, 100);
        expireTimer = setTimeout(function () {
            if (orb) { clearOrb(); schedule(); }
        }, orbLifetime);
    }

    function schedule() {
        clearTimeout(scheduleTimer);
        scheduleTimer = setTimeout(function () {
            if (gameReady()) spawn(); else schedule();
        }, CONFIG.respawnMin + Math.random() * (CONFIG.respawnMax - CONFIG.respawnMin));
    }

    window.__cn3_spawn = function (kind) { clearOrb(); spawn(true, typeof kind === "string" ? kind : null); };
    window.__cn3_encounter = { spawn: spawn, collect: collect, config: CONFIG, types: ORB_TYPES };

    var wait = setInterval(function () {
        if (window.__cv3) {
            clearInterval(wait);
            setTimeout(function () {
                if (gameReady()) spawn(); else schedule();
            }, CONFIG.firstDelayMin + Math.random() * (CONFIG.firstDelayMax - CONFIG.firstDelayMin));
        }
    }, 3000);
})();
