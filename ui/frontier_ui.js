/* ============================================================
   文明III · 无垠世界开拓面板 UI（v3.0.1）
   入口：城市页「开拓」按钮、世界地图「开拓」按钮
   ============================================================ */
(function () {
    "use strict";

    var T = function (zh, en) {
        try { return window.cn3T ? window.cn3T(zh, en) : zh; } catch (e) { return zh; }
    };
    function isEn() {
        try { return !!(window.cn3IsEn && window.cn3IsEn()); } catch (e) { return false; }
    }
    function fmt(n) {
        n = Math.floor(Number(n) || 0);
        var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        return (n < 0 ? "-" : "") + s;
    }
    function esc(s) {
        return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
            return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
        });
    }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function API() { return window.__cn3_frontier || null; }
    function getDs() {
        var g = window.__cv3;
        return g && (g.ds || g.dataService) || null;
    }
    function todayStr() {
        var d = new Date();
        var m = d.getMonth() + 1, day = d.getDate();
        return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
    }
    function getMeta() {
        var api = API();
        if (!api) return null;
        try { return api.ensure(); } catch (e) { return null; }
    }
    function toast(msg, icon, level) {
        var ds = getDs();
        try {
            if (ds && ds.toastService) {
                var fn = ds.toastService[level || "info"] || ds.toastService.info;
                if (fn) fn.call(ds.toastService, msg, icon || "fas fa-compass", "");
            }
        } catch (e) { /* ignore */ }
    }

    var ui = {
        modalOpen: false,
        tab: "explore",
        mask: null,
        lastSig: "",
        scheduled: false,
        notice: "",
        noticeAt: 0
    };

    function progressView() {
        var api = API();
        if (!api) return null;
        try { return api.progress(); } catch (e) { return null; }
    }

    /* ---------- 事件/小卡片渲染 ---------- */
    function renderRecent(evt) {
        if (!evt) return "";
        var kind = evt.kind;
        var text = "", icon = "fas fa-compass", link = "";
        if (kind === "site") {
            var sd = API().siteDef(evt.type);
            text = T("发现「" + sd.zh + "」", "Discovered " + sd.en);
            icon = sd.icon;
            link = "#game/world?x=" + evt.x + "&y=" + evt.y;
        } else if (kind === "civ") {
            var nm = isEn() ? evt.nameEn : (evt.nameZh || evt.nameEn);
            text = T("首次发现文明「" + nm + "」", "First contact: " + nm);
            icon = "fas fa-flag";
            link = (evt.x != null) ? "#game/world?x=" + evt.x + "&y=" + evt.y : "";
        } else if (kind === "party") {
            text = T("探索队出发：" + (evt.dir || ""), "Survey party dispatched: " + (evt.dir || ""));
            icon = "fas fa-location-arrow";
        } else if (kind === "arrive") {
            text = T("探索队抵达 (" + evt.x + ", " + evt.y + ")", "Survey party reached (" + evt.x + ", " + evt.y + ")");
            icon = "fas fa-map-marked-alt";
            link = "#game/world?x=" + evt.x + "&y=" + evt.y;
        } else if (kind === "recall") {
            text = T("探索队已召回", "Survey party recalled");
            icon = "fas fa-undo-alt";
        } else if (kind === "quest") {
            var q = (API().quests || []).find(function (x) { return x.id === evt.id; });
            text = T("任务完成：", "Quest complete: ") + (q ? T(q.zh, q.en) : evt.id);
            icon = "fas fa-check-circle";
        } else if (kind === "milestone") {
            text = T("探索里程碑 " + fmt(evt.threshold) + " 格", "Milestone " + fmt(evt.threshold) + " tiles");
            icon = "fas fa-award";
        } else if (kind === "daily") {
            var d = (API().dailyTasks || []).find(function (x) { return x.id === evt.id; });
            text = T("每日任务完成：", "Daily task complete: ") + (d ? T(d.zh, d.en) : evt.id);
            icon = "fas fa-calendar-check";
        } else if (kind === "dailyClaim") {
            text = T("领取每日开拓礼（连续 " + evt.count + " 天）", "Daily frontier gift claimed (" + evt.count + "-day streak)");
            icon = "fas fa-gift";
        } else {
            return "";
        }
        var inner = '<span class="cn-fr-ev-ico"><i class="' + icon + '" aria-hidden="true"></i></span><span class="cn-fr-ev-text">' + esc(text) + '</span>';
        if (link) return '<a class="cn-fr-ev" href="' + link + '" data-fr-goto="1">' + inner + '</a>';
        return '<div class="cn-fr-ev">' + inner + '</div>';
    }

    function rewardText(reward) {
        try { return API().rewardText(reward); } catch (e) { return ""; }
    }

    /* ---------- 探索页 ---------- */
    function renderExplore(pv) {
        var meta = pv.meta;
        var tokens = pv.tokens, maxTokens = pv.tokenMax;
        var pips = "";
        for (var i = 0; i < maxTokens; i++) pips += '<span class="cn-fr-pip' + (i < tokens ? " on" : "") + '"></span>';
        var tokenSub = tokens >= maxTokens
            ? T("已满，可立即出发", "Full — ready to explore")
            : T("下一枚：" + formatMs(pv.tokenMsLeft), "Next token in " + formatMs(pv.tokenMsLeft));
        var canSend = tokens >= 1;

        var nextMs = pv.nextMilestone;
        var milestoneHtml =
            '<div class="cn-fr-milestone">' +
            '<div class="cn-fr-ms-head"><span><i class="fas fa-flag-checkered" aria-hidden="true"></i> ' +
            (nextMs != null
                ? T("下一里程碑：探索 " + fmt(nextMs) + " 格", "Next milestone: " + fmt(nextMs) + " tiles")
                : T("所有探索里程碑已达成", "All exploration milestones completed")) +
            '</span><small>' + fmt(meta.stats.tiles) + (nextMs != null ? " / " + fmt(nextMs) : "") + '</small></div>' +
            '<div class="cn-fr-bar"><i style="width:' + Math.round(clamp(pv.progress, 0, 1) * 100) + '%"></i></div>' +
            '<div class="cn-fr-ms-foot">' +
            (nextMs != null
                ? T("还差 " + fmt(pv.remaining) + " 格", fmt(pv.remaining) + " tiles to go") +
                  (pv.nextReward ? " · " + esc(rewardText(pv.nextReward)) : "")
                : T("无垠世界已尽收眼底", "The boundless world is fully charted")) +
            ' · ' + T("探索速度 " + Math.round(pv.speedMult * 100) + "%", "Survey speed " + Math.round(pv.speedMult * 100) + "%") +
            '</div></div>';

        // 方向/自动按钮
        var dirMeta = [
            { i: 0, arrow: "↑", zh: "北", en: "N" }, { i: 1, arrow: "↗", zh: "东北", en: "NE" }, { i: 2, arrow: "→", zh: "东", en: "E" },
            { i: 3, arrow: "↘", zh: "东南", en: "SE" }, { i: 4, arrow: "↓", zh: "南", en: "S" }, { i: 5, arrow: "↙", zh: "西南", en: "SW" },
            { i: 6, arrow: "←", zh: "西", en: "W" }, { i: 7, arrow: "↖", zh: "西北", en: "NW" }
        ];
        function dirBtn(i) {
            var d = dirMeta[i];
            return '<button type="button" class="cn-fr-dir" data-fr-act="send" data-dir="' + d.i + '"' + (canSend ? '' : ' disabled') +
                ' title="' + esc(T("向" + d.zh + "探索", "Explore " + d.en)) + '" aria-label="' + esc(T("向" + d.zh + "探索", "Explore " + d.en)) + '">' +
                '<b>' + d.arrow + '</b><small>' + esc(T(d.zh, d.en)) + '</small></button>';
        }
        var padHtml =
            '<div class="cn-fr-pad">' +
            dirBtn(7) + dirBtn(0) + dirBtn(1) +
            dirBtn(6) +
            '<button type="button" class="cn-fr-dir cn-fr-dir-auto" data-fr-act="send" data-dir="-1"' + (canSend ? '' : ' disabled') +
            ' title="' + esc(T("自动探索未知方向", "Auto explore an unexplored direction")) + '">' +
            '<i class="fas fa-compass" aria-hidden="true"></i><small>' + esc(T("自动", "Auto")) + '</small></button>' +
            dirBtn(2) +
            dirBtn(5) + dirBtn(4) + dirBtn(3) +
            '</div>';

        var autoChecked = meta.autoExplore ? " checked" : "";
        var sendHint = canSend
            ? T("消耗 1 枚探索令，沿途点亮地图并触发奇遇", "Costs 1 survey token; reveals the map and triggers discoveries along the way")
            : T("探索令恢复中，可先查看征程或图鉴", "Survey tokens are recharging — check Journey or Codex meanwhile");

        // 队伍列表
        var partiesHtml = "";
        if (!meta.parties.length) {
            partiesHtml = '<div class="cn-fr-empty">' + esc(T("暂无进行中的探索队。选择方向或自动探索即可出发！", "No active survey parties. Pick a direction or auto explore to set out!")) + '</div>';
        } else {
            for (var p = 0; p < meta.parties.length; p++) {
                var party = meta.parties[p];
                var total = party.totalSteps || Math.max(1, Math.abs(party.targetX - party.originX) + Math.abs(party.targetY - party.originY));
                var done = party.steps || 0;
                var pct = Math.round(clamp(done / total, 0, 1) * 100);
                partiesHtml +=
                    '<div class="cn-fr-party">' +
                    '<div class="cn-fr-party-head">' +
                    '<b><i class="fas fa-compass" aria-hidden="true"></i> ' + esc(T("探索队 #" + party.id, "Survey Party #" + party.id)) + '</b>' +
                    '<span>(' + party.x + ', ' + party.y + ') → (' + party.targetX + ', ' + party.targetY + ')</span>' +
                    '</div>' +
                    '<div class="cn-fr-bar"><i style="width:' + pct + '%"></i></div>' +
                    '<div class="cn-fr-party-foot">' +
                    '<small>' + esc(T("进度 " + pct + "% · 已探索 " + fmt(party.revealed || 0) + " 格", pct + "% · " + fmt(party.revealed || 0) + " tiles revealed")) + '</small>' +
                    '<span class="cn-fr-party-btns">' +
                    '<a class="cn-fr-mini-btn" href="#game/world?x=' + party.x + '&y=' + party.y + '" data-fr-goto="1">' + esc(T("查看", "View")) + '</a>' +
                    '<button type="button" class="cn-fr-mini-btn" data-fr-act="recall" data-id="' + party.id + '">' + esc(T("召回", "Recall")) + '</button>' +
                    '</span></div></div>';
            }
        }

        var recentHtml = "";
        var recents = (meta.recent || []).slice(0, 6);
        if (recents.length) {
            recentHtml = '<div class="cn-fr-recent">' + recents.map(renderRecent).join("") + '</div>';
        } else {
            recentHtml = '<div class="cn-fr-empty">' + esc(T("还没有探索记录，派出第一支探索队吧！", "No discoveries yet — send your first survey party!")) + '</div>';
        }

        var reserveHtml = (meta.reserveGold > 0)
            ? '<div class="cn-fr-reserve"><i class="fas fa-coins" aria-hidden="true"></i> ' +
              esc(T("开拓金库：" + fmt(meta.reserveGold) + " 金币（城市金库有空位时自动补入）", "Frontier Reserve: " + fmt(meta.reserveGold) + " gold (auto-credited when city vaults have room)")) + '</div>'
            : '';

        return '' +
            '<div class="cn-fr-stats">' +
            '<div class="cn-fr-stat"><span>' + esc(T("探索令", "Survey Tokens")) + '</span><div class="cn-fr-pips">' + pips + '</div><small>' + esc(tokenSub) + '</small></div>' +
            '<div class="cn-fr-stat"><span>' + esc(T("已探索", "Explored")) + '</span><strong>' + fmt(meta.stats.tiles) + '</strong><small>' + esc(T("格 · 世界 5000×5000", "tiles · 5000×5000 world")) + '</small></div>' +
            '<div class="cn-fr-stat"><span>' + esc(T("文明发现", "Civilizations")) + '</span><strong>' + fmt(meta.stats.civs) + '</strong><small>' + esc(T("已收录 " + meta.typeList.length + " / " + (API().archetypes || []).length + " 种类型", meta.typeList.length + " / " + (API().archetypes || []).length + " types recorded")) + '</small></div>' +
            '</div>' +
            milestoneHtml +
            reserveHtml +
            '<div class="cn-fr-section-title"><i class="fas fa-location-arrow" aria-hidden="true"></i> ' + esc(T("派出探索队", "Dispatch Survey Party")) + '<small>' + esc(sendHint) + '</small></div>' +
            '<div class="cn-fr-send-wrap">' +
            padHtml +
            '<div class="cn-fr-send-side">' +
            '<label class="cn-fr-check"><input type="checkbox" data-fr-act="auto"' + autoChecked + '><span>' + esc(T("自动连续探索", "Auto-continue exploring")) + '</span></label>' +
            '<p>' + esc(T("开启后，只要还有探索令且没有在途队伍，就会自动向新的方向派出探索队。探索令每 75 秒恢复 1 枚，离线也会恢复并推进已派出的队伍。", "When enabled, a new party is dispatched automatically whenever a token is available and no party is active. Tokens recharge every 75s, even offline, and active parties progress offline.")) + '</p>' +
            '</div></div>' +
            '<div class="cn-fr-section-title"><i class="fas fa-route" aria-hidden="true"></i> ' + esc(T("在途探索队", "Active Parties")) + ' <small>' + meta.parties.length + '</small></div>' +
            '<div class="cn-fr-list">' + partiesHtml + '</div>' +
            '<div class="cn-fr-section-title"><i class="fas fa-stream" aria-hidden="true"></i> ' + esc(T("最近发现", "Recent Discoveries")) + '</div>' +
            recentHtml;
    }

    function formatMs(ms) {
        ms = Math.max(0, Number(ms) || 0);
        var sec = Math.ceil(ms / 1000);
        var m = Math.floor(sec / 60), s = sec % 60;
        return m + ":" + (s < 10 ? "0" : "") + s;
    }

    /* ---------- 征程页（前期任务 / 每日 / 连续签到） ---------- */
    function renderJourney(pv) {
        var meta = pv.meta;
        var today = todayStr();
        var claimedToday = meta.streak && meta.streak.last === today;
        var streakCount = meta.streak && meta.streak.count || 0;
        // 若昨日未领，当前连续天数在领取时会重置
        var shownStreak = claimedToday ? streakCount : 0;
        var yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
        var ym = yesterday.getMonth() + 1, yd = yesterday.getDate();
        var ystr = yesterday.getFullYear() + "-" + (ym < 10 ? "0" : "") + ym + "-" + (yd < 10 ? "0" : "") + yd;
        if (!claimedToday && meta.streak && meta.streak.last === ystr) shownStreak = streakCount;

        var dailyHtml =
            '<div class="cn-fr-daily-head">' +
            '<div><b><i class="fas fa-gift" aria-hidden="true"></i> ' + esc(T("每日开拓礼", "Daily Frontier Gift")) + '</b>' +
            '<small>' + esc(T("连续签到 " + shownStreak + " 天 · 连续越久奖励越丰厚", shownStreak + "-day streak · longer streaks give bigger rewards")) + '</small></div>' +
            '<button type="button" class="cn-fr-claim' + (claimedToday ? ' is-done' : '') + '" data-fr-act="claim"' + (claimedToday ? ' disabled' : '') + '>' +
            esc(claimedToday ? T("今日已领取", "Claimed today") : T("领取奖励", "Claim reward")) + '</button></div>';

        var dailyTasksHtml = "";
        for (var d = 0; d < API().dailyTasks.length; d++) {
            var task = API().dailyTasks[d];
            var cur = Math.min(task.target, Number(meta.daily.counters[task.metric]) || 0);
            var done = !!meta.daily.tasks[task.id];
            var pct = Math.round(clamp(cur / task.target, 0, 1) * 100);
            dailyTasksHtml +=
                '<div class="cn-fr-quest' + (done ? ' done' : '') + '">' +
                '<span class="cn-fr-q-ico"><i class="' + (done ? 'fas fa-check' : 'fas fa-circle-notch') + '" aria-hidden="true"></i></span>' +
                '<div class="cn-fr-q-main">' +
                '<b>' + esc(T(task.zh, task.en)) + '</b>' +
                '<div class="cn-fr-bar"><i style="width:' + pct + '%"></i></div>' +
                '<small>' + cur + ' / ' + task.target + ' · ' + esc(rewardText(task.reward)) + '</small>' +
                '</div></div>';
        }

        var questsHtml = "";
        for (var q = 0; q < API().quests.length; q++) {
            var quest = API().quests[q];
            var qdone = !!meta.questsDone[quest.id];
            var qcur = Math.min(quest.target, Number(meta.stats[quest.metric]) || 0);
            var qpct = Math.round(clamp(qcur / quest.target, 0, 1) * 100);
            questsHtml +=
                '<div class="cn-fr-quest' + (qdone ? ' done' : '') + '">' +
                '<span class="cn-fr-q-ico"><i class="' + (qdone ? 'fas fa-check' : 'fas fa-star') + '" aria-hidden="true"></i></span>' +
                '<div class="cn-fr-q-main">' +
                '<b>' + esc(T(quest.zh, quest.en)) + '</b>' +
                '<div class="cn-fr-bar"><i style="width:' + (qdone ? 100 : qpct) + '%"></i></div>' +
                '<small>' + (qdone ? esc(T("已完成并自动领取", "Completed & auto-claimed")) : qcur + ' / ' + quest.target) + ' · ' + esc(rewardText(quest.reward)) + '</small>' +
                '</div></div>';
        }

        return '' +
            '<div class="cn-fr-daily">' + dailyHtml +
            '<div class="cn-fr-daily-tasks">' + dailyTasksHtml + '</div>' +
            '</div>' +
            '<div class="cn-fr-section-title"><i class="fas fa-scroll" aria-hidden="true"></i> ' + esc(T("前期开拓任务", "Early Frontier Quests")) + '<small>' + esc(T("完成后自动领取奖励，帮助前期发展", "Rewards auto-claim on completion to boost your early empire")) + '</small></div>' +
            '<div class="cn-fr-list">' + questsHtml + '</div>';
    }

    /* ---------- 图鉴页 ---------- */
    function renderCodex(pv) {
        var meta = pv.meta;
        var archetypes = API().archetypes || [];
        var totalTypes = archetypes.length;
        var seenTypes = meta.typeList.length;
        var cards = "";
        for (var i = 0; i < archetypes.length; i++) {
            var a = archetypes[i];
            var seen = !!meta.typeSeen[a.key];
            if (seen) {
                var cnt = Number(meta.typeCounts[a.key]) || 0;
                cards +=
                    '<div class="cn-fr-type seen">' +
                    '<div class="cn-fr-type-head"><b>' + esc(T(a.zh, a.en)) + '</b><span>' + esc(T("已收录 " + cnt, cnt + " found")) + '</span></div>' +
                    '<p>' + esc(T(a.descZh, a.descEn)) + '</p>' +
                    '</div>';
            } else {
                cards +=
                    '<div class="cn-fr-type locked">' +
                    '<div class="cn-fr-type-head"><b><i class="fas fa-lock" aria-hidden="true"></i> ' + esc(T("未知文明类型", "Unknown civilization type")) + '</b></div>' +
                    '<p>' + esc(T("继续探索无垠世界以发现并收录这种文明。", "Keep exploring the boundless world to discover and record this civilization type.")) + '</p>' +
                    '</div>';
            }
        }
        var civs = meta.civs || [];
        var civHtml = "";
        if (!civs.length) {
            civHtml = '<div class="cn-fr-empty">' + esc(T("尚未发现任何文明。派探索队向远处出发，遇见新的国度吧！", "No civilizations discovered yet. Send survey parties outward to meet new nations!")) + '</div>';
        } else {
            var ds = getDs();
            for (var j = civs.length - 1; j >= 0 && j >= civs.length - 40; j--) {
                var e = civs[j];
                var nm = isEn() ? e.nameEn : (e.nameZh || e.nameEn);
                var arch = e.archetype ? API().archetypeDef(e.archetype) : null;
                var col = "#f2cc78";
                try {
                    var pp = ds && ds.player(e.id);
                    if (pp && pp.color) col = pp.color;
                } catch (err) { /* ignore */ }
                var link = e.x != null ? '#game/world?x=' + e.x + '&y=' + e.y : '';
                var inner =
                    '<span class="cn-fr-civ-dot" style="background:' + esc(col) + '"></span>' +
                    '<div class="cn-fr-civ-main"><b>' + esc(nm) + '</b>' +
                    '<small>' + esc(arch ? T(arch.zh, arch.en) : T("原生文明", "Native civilization")) +
                    ' · ' + esc(e.frontier ? T("探索文明", "Frontier realm") : T("原生文明", "Native civilization")) +
                    (e.tier ? ' · ' + esc(T("层级 " + e.tier, "Tier " + e.tier)) : '') + '</small></div>' +
                    '<span class="cn-fr-civ-go"><i class="fas fa-map-marker-alt" aria-hidden="true"></i></span>';
                civHtml += link
                    ? '<a class="cn-fr-civ" href="' + link + '" data-fr-goto="1">' + inner + '</a>'
                    : '<div class="cn-fr-civ">' + inner + '</div>';
            }
        }
        var sites = meta.sites || [];
        var siteHtml = "";
        if (!sites.length) {
            siteHtml = '<div class="cn-fr-empty">' + esc(T("尚未发现探索地点。探索途中会遇到遗迹、宝库、书库、灵泉等奇遇。", "No exploration sites found yet. Expeditions reveal ruins, caches, archives, springs and more.")) + '</div>';
        } else {
            for (var k = sites.length - 1; k >= 0 && k >= sites.length - 40; k--) {
                var st = sites[k];
                var sd = API().siteDef(st.type);
                siteHtml +=
                    '<a class="cn-fr-site" href="#game/world?x=' + st.x + '&y=' + st.y + '" data-fr-goto="1">' +
                    '<span class="cn-fr-site-ico"><i class="' + sd.icon + '" aria-hidden="true"></i></span>' +
                    '<div class="cn-fr-civ-main"><b>' + esc(T(sd.zh, sd.en)) + '</b><small>(' + st.x + ', ' + st.y + ') · ' + esc(T("距中心 " + Math.abs(st.x) + " + " + Math.abs(st.y), "Distance " + Math.abs(st.x) + " + " + Math.abs(st.y))) + '</small></div>' +
                    '<span class="cn-fr-civ-go"><i class="fas fa-map-marker-alt" aria-hidden="true"></i></span></a>';
            }
        }
        return '' +
            '<div class="cn-fr-codex-stats">' +
            '<div><b>' + fmt(civs.length) + '</b><span>' + esc(T("已发现文明", "Civilizations found")) + '</span></div>' +
            '<div><b>' + seenTypes + ' / ' + totalTypes + '</b><span>' + esc(T("文明类型图鉴", "Civilization types")) + '</span></div>' +
            '<div><b>' + fmt(sites.length) + '</b><span>' + esc(T("探索地点", "Sites discovered")) + '</span></div>' +
            '</div>' +
            '<div class="cn-fr-section-title"><i class="fas fa-atlas" aria-hidden="true"></i> ' + esc(T("文明类型图鉴", "Civilization Type Codex")) + '<small>' + esc(T("首次收录新类型可获得额外奖励", "First-time type records grant bonus rewards")) + '</small></div>' +
            '<div class="cn-fr-types">' + cards + '</div>' +
            '<div class="cn-fr-section-title"><i class="fas fa-flag" aria-hidden="true"></i> ' + esc(T("已发现文明", "Discovered Civilizations")) + ' <small>' + civs.length + '</small></div>' +
            '<div class="cn-fr-list">' + civHtml + '</div>' +
            '<div class="cn-fr-section-title"><i class="fas fa-gem" aria-hidden="true"></i> ' + esc(T("探索地点", "Exploration Sites")) + ' <small>' + sites.length + '</small></div>' +
            '<div class="cn-fr-list">' + siteHtml + '</div>';
    }

    /* ---------- 主渲染 ---------- */
    function signature(pv) {
        var meta = pv.meta;
        var parts = [
            ui.tab, pv.tokens, pv.tokenMax, Math.ceil(pv.tokenMsLeft / 1000),
            Math.round(pv.speedMult * 100), pv.milestoneIdx,
            meta.stats.tiles, meta.stats.sites, meta.stats.civs, meta.stats.types, meta.stats.dispatches,
            meta.reserveGold || 0,
            meta.parties.map(function (p) { return p.id + "," + p.x + "," + p.y + "," + p.steps + "," + p.revealed; }).join(";"),
            meta.civs.length, meta.sites.length, meta.typeList.length,
            Object.keys(meta.questsDone).sort().join(","),
            Object.keys(meta.daily.tasks).sort().join(","),
            meta.daily.date, meta.daily.counters.tiles, meta.daily.counters.sites, meta.daily.counters.civs, meta.daily.counters.dispatches,
            meta.streak.last, meta.streak.count,
            meta.autoExplore ? 1 : 0,
            meta.recent.length ? (meta.recent[0].kind + ":" + meta.recent[0].at) : ""
        ];
        return parts.join("|");
    }

    function render(force) {
        if (!ui.modalOpen || !ui.mask) return;
        var pv = progressView();
        if (!pv) { closeModal(); return; }
        var sig = signature(pv);
        if (!force && sig === ui.lastSig) {
            // 仅更新倒计时文本也可在 sig 变化时处理；到期后由 tick 触发
            return;
        }
        ui.lastSig = sig;
        var body = ui.mask.querySelector(".cn-fr-body");
        var scrollTop = body ? body.scrollTop : 0;
        var meta = pv.meta;
        var content = "";
        if (ui.tab === "journey") content = renderJourney(pv);
        else if (ui.tab === "codex") content = renderCodex(pv);
        else content = renderExplore(pv);

        var noticeHtml = "";
        if (ui.notice && Date.now() - ui.noticeAt < 3500) {
            noticeHtml = '<div class="cn-fr-notice">' + esc(ui.notice) + '</div>';
        }
        var tabs = [
            { id: "explore", icon: "fas fa-map-marked-alt", zh: "探索", en: "Explore" },
            { id: "journey", icon: "fas fa-scroll", zh: "征程", en: "Journey" },
            { id: "codex", icon: "fas fa-book-open", zh: "图鉴", en: "Codex" }
        ];
        var tabsHtml = tabs.map(function (t) {
            var active = ui.tab === t.id ? " active" : "";
            return '<button type="button" class="cn-fr-tab' + active + '" data-fr-act="tab" data-tab="' + t.id + '">' +
                '<i class="' + t.icon + '" aria-hidden="true"></i><span>' + esc(T(t.zh, t.en)) + '</span>' +
                (t.id === "codex" ? '<em>' + meta.typeList.length + '/' + (API().archetypes || []).length + '</em>' : '') +
                '</button>';
        }).join("");

        ui.mask.innerHTML =
            '<div class="cn-fr-card" role="dialog" aria-modal="true" aria-label="' + esc(T("开拓探索", "Frontier Exploration")) + '">' +
            '<div class="cn-fr-head">' +
            '<span class="cn-fr-head-ico"><i class="fas fa-compass" aria-hidden="true"></i></span>' +
            '<div class="cn-fr-head-text"><h3>' + esc(T("开拓探索", "Frontier Exploration")) + ' <span>FRONTIER</span></h3>' +
            '<p>' + esc(T("5000×5000 无垠世界 · 探索未知、发现万国、每日签到与前期任务好礼相伴。", "A boundless 5000×5000 world — explore, discover diverse civilizations, and earn daily & early-game rewards.")) + '</p></div>' +
            '<button type="button" class="cn-fr-close" data-fr-act="close" aria-label="' + esc(T("关闭", "Close")) + '"><i class="fas fa-times" aria-hidden="true"></i></button>' +
            '</div>' +
            '<div class="cn-fr-tabs">' + tabsHtml + '</div>' +
            '<div class="cn-fr-body">' + noticeHtml + content + '</div>' +
            '</div>';
        if (body) {
            var nb = ui.mask.querySelector(".cn-fr-body");
            if (nb) nb.scrollTop = scrollTop;
        }
    }

    function refresh(force) {
        try { render(!!force); } catch (e) { /* ignore */ }
        updateBadges();
    }

    function setNotice(msg) {
        ui.notice = msg || "";
        ui.noticeAt = Date.now();
    }

    /* ---------- 打开/关闭 ---------- */
    function openModal(tab) {
        var api = API();
        if (!api) return;
        try { api.ensure(); } catch (e) { /* ignore */ }
        var pv = progressView();
        if (!pv) {
            toast(T("尚未进入游戏", "Game not started"), "fas fa-compass", "warning");
            return;
        }
        if (tab) ui.tab = tab;
        ui.modalOpen = true;
        ui.lastSig = "";
        if (!ui.mask) {
            var mask = document.createElement("div");
            mask.className = "cn-fr-mask";
            mask.setAttribute("data-cn-no-translate", "1");
            mask.addEventListener("click", function (ev) {
                if (ev.target === mask) { closeModal(); return; }
                var go = ev.target && ev.target.closest ? ev.target.closest("[data-fr-goto]") : null;
                if (go) { closeModal(); return; }
                var btn = ev.target && ev.target.closest ? ev.target.closest("[data-fr-act]") : null;
                if (!btn) return;
                var act = btn.getAttribute("data-fr-act");
                if (act === "close") { closeModal(); return; }
                if (act === "tab") {
                    ui.tab = btn.getAttribute("data-tab") || "explore";
                    ui.lastSig = "";
                    refresh(true);
                    return;
                }
                if (act === "send") {
                    var dir = parseInt(btn.getAttribute("data-dir"), 10);
                    if (isNaN(dir)) dir = -1;
                    var res = api.sendSurvey(dir);
                    if (res && !res.ok && res.message) {
                        setNotice(res.message);
                        toast(res.message, "fas fa-hourglass-half", "warning");
                    } else {
                        ui.lastSig = "";
                        setNotice(T("探索队已出发！", "Survey party dispatched!"));
                    }
                    refresh(true);
                    return;
                }
                if (act === "recall") {
                    var id = parseInt(btn.getAttribute("data-id"), 10);
                    if (!isNaN(id)) api.recall(id);
                    ui.lastSig = "";
                    setNotice(T("探索队已召回。", "Survey party recalled."));
                    refresh(true);
                    return;
                }
                if (act === "claim") {
                    var cr = api.claimDaily();
                    ui.lastSig = "";
                    if (cr && cr.ok) {
                        setNotice(T("每日开拓礼已领取（连续 " + cr.count + " 天）", "Daily frontier gift claimed (" + cr.count + "-day streak)"));
                    }
                    refresh(true);
                    return;
                }
            });
            mask.addEventListener("change", function (ev) {
                var t = ev.target;
                if (!t || !t.getAttribute) return;
                if (t.getAttribute("data-fr-act") === "auto") {
                    api = API();
                    if (api) api.setAuto(!!t.checked);
                    ui.lastSig = "";
                    refresh(true);
                }
            });
            document.body.appendChild(mask);
            ui.mask = mask;
        }
        ui.mask.style.display = "flex";
        refresh(true);
    }

    function closeModal() {
        ui.modalOpen = false;
        if (ui.mask) ui.mask.style.display = "none";
    }

    /* ---------- 按钮注入与角标 ---------- */
    function updateBadges() {
        var meta = getMeta();
        if (!meta) return;
        var tokens = meta.tokens || 0;
        var parties = meta.parties ? meta.parties.length : 0;
        var dailyClaimable = meta.streak && meta.streak.last !== todayStr();
        var badgeText = tokens > 0 ? String(tokens) : (parties > 0 ? "…" : "");
        var title = T("开拓探索", "Frontier Exploration") +
            " · " + T("探索令 ", "Survey tokens ") + tokens + "/" + (meta.tokenMax || 3) +
            " · " + T("在途 ", "Active ") + parties +
            " · " + T("已发现文明 ", "Civilizations ") + (meta.stats ? meta.stats.civs : 0) +
            (dailyClaimable ? " · " + T("每日奖励可领取", "Daily reward available") : "");
        var btns = document.querySelectorAll(".cn-frontier-open, .cn-frontier-world-btn");
        for (var i = 0; i < btns.length; i++) {
            var b = btns[i];
            if (b.title !== title) b.title = title;
            var badge = b.querySelector(".cn-frontier-badge");
            if (badge) {
                if (badge.textContent !== badgeText) badge.textContent = badgeText;
                badge.style.display = badgeText ? "" : "none";
            }
            b.classList.toggle("cn-fr-has-gift", !!dailyClaimable);
        }
    }

    function makeButton(cls) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = cls;
        btn.setAttribute("data-cn-no-translate", "1");
        btn.innerHTML = '<i class="fas fa-compass" aria-hidden="true"></i><span>' + esc(T("开拓", "Frontier")) + '</span><em class="cn-frontier-badge"></em>';
        btn.addEventListener("click", function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            openModal();
        });
        return btn;
    }

    function ensureButtons() {
        var g = window.__cv3;
        if (!g || !getDs()) return;
        // 城市页：放在“诸侯王”按钮旁边
        var col = document.querySelector("app-citycontainer .col-6");
        if (col) {
            var host = col.querySelector(":scope > .d-flex") || col.querySelector(".d-flex") || col;
            if (!col.querySelector(".cn-frontier-open")) {
                var existingVassal = host.querySelector(".cn-vassal-open");
                var btn = makeButton("cn-frontier-open");
                if (existingVassal && existingVassal.parentNode === host) host.insertBefore(btn, existingVassal.nextSibling);
                else host.appendChild(btn);
            }
        }
        // 世界地图右上角按钮组
        var world = document.querySelector("app-world");
        if (world) {
            var ctrls = world.querySelector(".position-absolute.d-flex.flex-column");
            if (ctrls && !ctrls.querySelector(".cn-frontier-world-btn")) {
                var wbtn = makeButton("btn btn-sm btn-light cn-frontier-world-btn");
                ctrls.appendChild(wbtn);
            }
        }
        updateBadges();
    }

    function scheduleUi() {
        if (ui.scheduled) return;
        ui.scheduled = true;
        requestAnimationFrame(function () {
            ui.scheduled = false;
            try { ensureButtons(); } catch (e) { /* ignore */ }
        });
    }

    function init() {
        var observer = new MutationObserver(function () { scheduleUi(); });
        if (document.body) observer.observe(document.body, { childList: true, subtree: true });
        else document.addEventListener("DOMContentLoaded", function () {
            observer.observe(document.body, { childList: true, subtree: true });
        });
        document.addEventListener("keydown", function (ev) {
            if (ev.key === "Escape" && ui.modalOpen) closeModal();
        });
        window.addEventListener("hashchange", function () {
            if (ui.modalOpen && location.hash.indexOf("game/world") !== -1) closeModal();
        });
        setInterval(function () {
            try { ensureButtons(); } catch (e) { /* ignore */ }
        }, 900);
        setInterval(function () {
            try {
                if (ui.modalOpen) render(false);
                updateBadges();
            } catch (e) { /* ignore */ }
        }, 350);
        scheduleUi();
    }

    window.__cn3FrontierUI = {
        open: openModal,
        close: closeModal,
        refresh: function () { refresh(true); },
        onNewData: function () { ui.lastSig = ""; ui.tab = "explore"; ui.notice = ""; },
        state: ui
    };

    init();
})();
