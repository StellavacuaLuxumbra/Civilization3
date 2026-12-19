/* ============================================================
   文明III · 奇遇系统（奇点宝珠）
   随机出现可点击的“奇点宝珠”，点击获得资源奖励。
   从 core.js 拆分而来，样式见 encounter.css。
   依赖主程序暴露的 window.__cv3（由 GameComponent 注入）。
   ============================================================ */
(function () {
    "use strict";
    if (window.__cn3_encounter_loaded) return;
    window.__cn3_encounter_loaded = true;

    var CONFIG = {
        orbLifetime: 20000,
        firstDelayMin: 45000,
        firstDelayMax: 90000,
        respawnMin: 90000,
        respawnMax: 240000,
        orbSize: 78
    };

    var ORB_SVG =
        '<svg viewBox="0 0 64 64" aria-hidden="true">' +
        '<defs>' +
        '<radialGradient id="cn3-core" cx="42%" cy="38%" r="62%">' +
        '<stop offset="0" stop-color="#fff8dc"/>' +
        '<stop offset=".35" stop-color="#8fe9ff"/>' +
        '<stop offset=".72" stop-color="#5a6dff"/>' +
        '<stop offset="1" stop-color="#1a0f4a"/>' +
        '</radialGradient>' +
        '<linearGradient id="cn3-ring" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#fff3c9"/>' +
        '<stop offset=".5" stop-color="#7ee6ff"/>' +
        '<stop offset="1" stop-color="#c792ff"/>' +
        '</linearGradient>' +
        '</defs>' +
        '<ellipse cx="32" cy="34" rx="28" ry="10" fill="none" stroke="url(#cn3-ring)" stroke-width="2.4" transform="rotate(-24 32 34)" opacity=".92"/>' +
        '<ellipse cx="32" cy="34" rx="20" ry="6.4" fill="none" stroke="#c9f4ff" stroke-width="1.2" transform="rotate(-24 32 34)" opacity=".65"/>' +
        '<circle cx="32" cy="33" r="12.5" fill="url(#cn3-core)" stroke="#e9fbff" stroke-width="1.4"/>' +
        '<path d="M45 12 L47.4 18.6 L54 21 L47.4 23.4 L45 30 L42.6 23.4 L36 21 L42.6 18.6 Z" fill="#fff2c4"/>' +
        '<circle cx="16" cy="17" r="1.7" fill="#d9f6ff"/>' +
        '<circle cx="52" cy="45" r="1.4" fill="#f3d58c"/>' +
        '<circle cx="12" cy="42" r="1.1" fill="#c9b8ff"/>' +
        '</svg>';

    var orb = null;
    var orbDeadline = 0;
    var ringCircle = null;
    var ringTimer = null;
    var expireTimer = null;
    var scheduleTimer = null;

    function gameReady() {
        var g = window.__cv3;
        return !!(g && g.ds && g.data && g.data.tuto_done && !g.data.pause &&
            document.visibilityState !== "hidden" && /\/game/.test(location.hash));
    }

    function fmt(n) {
        n = Math.floor(n);
        if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
        if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
        if (n >= 1e3) return (n / 1e3).toFixed(2) + "K";
        return "" + n;
    }

    function toast(msg) {
        var el = document.createElement("div");
        el.className = "cn3-toast";
        el.setAttribute("role", "status");
        el.textContent = msg;
        document.body.appendChild(el);
        setTimeout(function () { el.classList.add("show"); }, 30);
        setTimeout(function () {
            el.classList.remove("show");
            setTimeout(function () { el.remove(); }, 400);
        }, 3600);
    }

    function pickReward() {
        var g = window.__cv3, ds = g.ds;
        var p = ds.player(0);
        var rank = 0;
        try { rank = ds.currentScienceRank(0) || 0; } catch (e) { rank = 0; }
        var roll = Math.random();
        try {
            if (roll < 0.35) {
                var cap = ds.capital(0);
                if (!cap) return "奇遇消散了……";
                var max = ds.maxGold(cap);
                var amt = Math.max(120, Math.floor(max * 0.04));
                cap.gold = Math.min((cap.gold || 0) + amt, max);
                return "奇遇！" + cap.name + " 获得 " + fmt(amt) + " 金币";
            } else if (roll < 0.55) {
                var f = 15 + rank * 8;
                p.faith = (p.faith || 0) + f;
                return "奇遇！获得 " + fmt(f) + " 信仰";
            } else if (roll < 0.75) {
                var c = 15 + rank * 8;
                p.culture = (p.culture || 0) + c;
                return "奇遇！获得 " + fmt(c) + " 文化";
            } else if (roll < 0.94 && p.science_queue && p.science_queue.length) {
                var sid = p.science_queue[0];
                var def = ds.conf.sciences[sid];
                var cost = ds.scienceCost(def, 0);
                var amt2 = Math.floor(cost * 0.05);
                if (!p.sciences[sid]) p.sciences[sid] = { progress: 0, done: false };
                p.sciences[sid].progress += amt2;
                return "奇遇！当前科技 +" + fmt(amt2) + " 进度";
            } else {
                p.progress = (p.progress || 0) + 1;
                return "奇遇！获得 1 进度";
            }
        } catch (e) {
            return "奇遇消散了……";
        }
    }

    function clearOrb() {
        if (ringTimer) { clearInterval(ringTimer); ringTimer = null; }
        if (expireTimer) { clearTimeout(expireTimer); expireTimer = null; }
        if (orb) { orb.remove(); orb = null; }
        ringCircle = null;
    }

    function tickRing() {
        if (!ringCircle || !orb) return;
        var left = Math.max(0, orbDeadline - Date.now());
        var ratio = 1 - left / CONFIG.orbLifetime;
        ringCircle.style.strokeDashoffset = String(Math.max(0, Math.min(100, ratio * 100)));
    }

    function collect() {
        if (!orb) return;
        var msg = pickReward();
        toast(msg);
        clearOrb();
        schedule();
    }

    function createOrbNode() {
        var node = document.createElement("button");
        node.type = "button";
        node.className = "cn3-orb";
        node.title = "奇点宝珠：点击领取奖励";
        node.setAttribute("aria-label", "奇点宝珠：点击领取奖励");
        node.innerHTML =
            '<svg class="cn3-orb-ring" viewBox="0 0 80 80" aria-hidden="true">' +
            '<circle cx="40" cy="40" r="36" pathLength="100"></circle>' +
            '</svg>' +
            '<span class="cn3-orb-core">' + ORB_SVG + '</span>';
        return node;
    }

    function spawn(force) {
        if (orb) return;
        if (!force && !gameReady()) { schedule(); return; }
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
        orb = createOrbNode();
        orb.style.left = Math.round(x) + "px";
        orb.style.top = Math.round(y) + "px";
        ringCircle = orb.querySelector(".cn3-orb-ring circle");
        orbDeadline = Date.now() + CONFIG.orbLifetime;
        orb.addEventListener("click", collect);
        document.body.appendChild(orb);
        tickRing();
        ringTimer = setInterval(tickRing, 100);
        expireTimer = setTimeout(function () {
            if (orb) { clearOrb(); schedule(); }
        }, CONFIG.orbLifetime);
    }

    function schedule() {
        clearTimeout(scheduleTimer);
        scheduleTimer = setTimeout(function () {
            if (gameReady()) spawn(); else schedule();
        }, CONFIG.respawnMin + Math.random() * (CONFIG.respawnMax - CONFIG.respawnMin));
    }

    window.__cn3_spawn = function () { clearOrb(); spawn(true); };
    window.__cn3_encounter = { spawn: spawn, collect: collect, config: CONFIG };

    var wait = setInterval(function () {
        if (window.__cv3) {
            clearInterval(wait);
            setTimeout(function () {
                if (gameReady()) spawn(); else schedule();
            }, CONFIG.firstDelayMin + Math.random() * (CONFIG.firstDelayMax - CONFIG.firstDelayMin));
        }
    }, 3000);
})();
