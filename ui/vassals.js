/* ============================================================
   文明III · 诸侯王与远征系统（v3.0.1）
   - 总督可升级为诸侯王
   - 诸侯王可从城市派出远征：探索地图、遭遇并讨伐敌国城市
   - 胜利后占领城市并驻扎当地；失败则撤回出发城市
   ============================================================ */
(function () {
    "use strict";
    if (window.__cn3_vassals_loaded) return;
    window.__cn3_vassals_loaded = true;

    var T = window.cn3T || function (zh, en) { return zh; };
    var STEP_MS = 620;
    var REVEAL_RADIUS = 2;
    var EPS = 1e-6;
    var LATE_START_RANK = 16;   // 工业时代起进入后期
    var LATE_FULL_RANK = 20;    // 奇点时代达到后期巅峰

    var state = {
        modalOpen: false,
        modalCityId: null,
        lastResult: "",
        mask: null,
        lastSig: "",
        scheduled: false,
        lastUiCheck: 0,
        powerCache: null,
        powerCacheAt: 0
    };

    function getGame() {
        return window.__cv3 || null;
    }

    function ensureData(g) {
        if (!g || !g.data) return;
        if (!Array.isArray(g.data.cn3_expeditions)) g.data.cn3_expeditions = [];
        if (typeof g.data.cn3_vassalSeq !== "number") g.data.cn3_vassalSeq = 0;
    }

    function cityLabel(city) {
        if (!city) return "";
        if (window.cn3IsEn && window.cn3IsEn()) return city.cn3_nameEn || city.name || "";
        if (city.cn3_nameZh) return city.cn3_nameZh;
        var n = city.name || "";
        try { if (typeof window.cnItem === "function") n = window.cnItem(n) || n; } catch (e) { /* ignore */ }
        return n;
    }

    function civLabel(p) {
        if (!p) return "";
        if (window.cn3IsEn && window.cn3IsEn()) return p.cn3_nameEn || p.name || "";
        if (p.cn3_nameZh) return p.cn3_nameZh;
        var n = p.name || "";
        try { if (typeof window.cnItem === "function") n = window.cnItem(n) || n; } catch (e) { /* ignore */ }
        return n;
    }

    function allCities(ds) {
        try { return ds.allCities() || []; } catch (e) { return []; }
    }

    function findCityById(ds, id) {
        var arr = allCities(ds);
        for (var i = 0; i < arr.length; i++) {
            if (arr[i] && arr[i].id === id) return arr[i];
        }
        return null;
    }

    function getPlayerCities(g) {
        try { return (g.data.players[0] && g.data.players[0].cities) || []; } catch (e) { return []; }
    }

    function getSelectedCity(g) {
        var cities = getPlayerCities(g);
        if (!cities.length) return null;
        var id = g.data.sel_cityid;
        if (id !== undefined && id !== null) {
            for (var i = 0; i < cities.length; i++) {
                if (cities[i].id === id) return cities[i];
            }
        }
        var cap = null;
        try { cap = g.ds && g.ds.capital ? g.ds.capital(0) : null; } catch (e) { cap = null; }
        return cap || cities[0];
    }

    function getModalCity(g) {
        if (state.modalCityId !== null) {
            var c = findCityById(g.ds, state.modalCityId);
            if (c && c.ownerid === 0) return c;
        }
        return getSelectedCity(g);
    }

    function num(v) {
        v = Number(v);
        return isFinite(v) ? v : 0;
    }

    function clamp(v, lo, hi) {
        return Math.max(lo, Math.min(hi, v));
    }

    function fmt(n) {
        n = Math.floor(num(n));
        var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        return (n < 0 ? "-" : "") + s;
    }

    /* 当前总督经费（与城市招募界面显示一致） */
    function governorCost(ds) {
        var cost = 0;
        try {
            var gov = ds.conf && ds.conf.troops && ds.conf.troops.governor;
            if (gov && typeof gov.gold === "function") {
                cost = num(gov.gold(ds, 0));
            } else if (typeof ds.govCost === "function") {
                cost = num(ds.govCost(0));
            }
        } catch (e) { cost = 0; }
        if (cost <= 0) {
            try {
                var p = ds.player(0);
                var e = ((p && p.cities) ? p.cities.length : 1) +
                    (typeof ds.troopNbById === "function" ? num(ds.troopNbById(0, "governor")) : 0);
                cost = Math.floor(500 + 50 * Math.pow(e, 3.15)) *
                    (typeof ds.hasPolicy === "function" && ds.hasPolicy("collective_rules", 0) ? 0.75 : 1);
            } catch (err) { cost = 500; }
        }
        return Math.max(0, Math.floor(cost));
    }

    /* 诸侯王经费 = 当前总督经费 × 10 */
    function upgradeCost(ds) {
        var cost = 0;
        try {
            var vk = ds.conf && ds.conf.troops && ds.conf.troops.vassal_king;
            if (vk && typeof vk.gold === "function") cost = num(vk.gold(ds, 0));
        } catch (e) { cost = 0; }
        if (cost <= 0) cost = governorCost(ds) * 10;
        return Math.max(0, Math.floor(cost));
    }

    function troopStat(v, player) {
        try {
            return num(typeof v === "function" ? v(player) : v);
        } catch (e) { return 0; }
    }

    function troopWeight(ds, ownerPlayer, counts, includeBase) {
        var total = 0;
        var keys = Object.keys(counts || {});
        for (var i = 0; i < keys.length; i++) {
            var id = keys[i];
            var n = num(counts[id]);
            if (n <= 0) continue;
            var td = ds.conf && ds.conf.troops ? ds.conf.troops[id] : null;
            if (!td) continue;
            var atk = troopStat(td.attack, ownerPlayer);
            var def = troopStat(td.defense, ownerPlayer);
            total += n * (atk + def + (includeBase === false ? 0 : 4));
        }
        return total;
    }

    function findNearestEnemy(ds, x, y) {
        var arr = allCities(ds), best = null, bestD = 1e9;
        for (var i = 0; i < arr.length; i++) {
            var c = arr[i];
            if (!c || c.ownerid === 0) continue;
            var d = Math.abs(c.x - x) + Math.abs(c.y - y);
            if (d < bestD) { bestD = d; best = c; }
        }
        return best ? { city: best, dist: bestD } : null;
    }

    function findAdjacentEnemy(ds, x, y) {
        var arr = allCities(ds), best = null, bestD = 1e9;
        for (var i = 0; i < arr.length; i++) {
            var c = arr[i];
            if (!c || c.ownerid === 0) continue;
            var d = Math.max(Math.abs(c.x - x), Math.abs(c.y - y));
            if (d <= 1 && d < bestD) { bestD = d; best = c; }
        }
        return best;
    }

    function cityEnemyPower(ds, city) {
        var counts = (city && city.troops) || {};
        var owner = 1;
        try { owner = city ? city.ownerid : 1; } catch (e) { owner = 1; }
        var ownerPlayer = null;
        try { ownerPlayer = ds.player(owner); } catch (e) { ownerPlayer = null; }
        var power = troopWeight(ds, ownerPlayer, counts, true);
        var defVal = 1;
        try { defVal = num(ds.defense(city)) || 1; } catch (e) { defVal = 1; }
        return Math.floor(10 + power * 0.8 + defVal * 10);
    }

    /* 文明综合国力：军队 + 城防 + 城市价值 + 人口 + 科技时代 */
    function civStrength(ds, player) {
        if (!player || !player.cities || !player.cities.length) return 0;
        var pid = player.id;
        var rank = 0;
        try { rank = num(ds.currentScienceRank(pid)); } catch (e) { rank = 0; }
        var troopSum = 0, rawAtk = 0, cityDefPower = 0, value = 0, popTotal = 0;
        for (var i = 0; i < player.cities.length; i++) {
            var city = player.cities[i];
            if (!city) continue;
            var counts = city.troops || {};
            troopSum += troopWeight(ds, player, counts, true);
            var keys = Object.keys(counts);
            for (var k = 0; k < keys.length; k++) {
                var cnt = num(counts[keys[k]]);
                if (cnt <= 0) continue;
                var td = ds.conf && ds.conf.troops ? ds.conf.troops[keys[k]] : null;
                if (td) rawAtk += cnt * troopStat(td.attack, player);
            }
            try { cityDefPower += num(ds.defense(city)) * 10; } catch (e) { /* ignore */ }
            try {
                if (typeof ds.cityValue === "function") value += num(ds.cityValue(city));
            } catch (e) { /* ignore */ }
            try { popTotal += num(ds.pop(city)); } catch (e) { /* ignore */ }
        }
        var effAtk = rawAtk;
        try {
            if (typeof ds.playerAttack === "function") effAtk = Math.max(effAtk, num(ds.playerAttack(player)));
        } catch (e) { /* ignore */ }
        var adjustedTroopSum = troopSum + Math.max(0, effAtk - rawAtk);
        var cityPowerSum = 10 * player.cities.length + adjustedTroopSum * 0.8 + cityDefPower;
        var rankMult = 1 + rank * 0.12;
        var score = cityPowerSum * rankMult + value * 0.35 + popTotal * 8 + rank * 500;
        return Math.floor(score);
    }

    function getPowerInfo(g, ds) {
        var rank = 0;
        try { rank = num(ds.currentScienceRank(0)); } catch (e) { rank = 0; }
        var ownStrength = 0;
        try { ownStrength = civStrength(ds, ds.player(0)); } catch (e) { ownStrength = 0; }

        var rivalStrength = 0, rivalName = "";
        var maxCityPower = 0, maxCityName = "";
        try {
            var players = (ds.data && ds.data.players) || [];
            for (var i = 0; i < players.length; i++) {
                var p = players[i];
                if (!p || p.id === 0) continue;
                var s = civStrength(ds, p);
                if (s > rivalStrength) {
                    rivalStrength = s;
                    rivalName = civLabel(p);
                }
                var pcities = p.cities || [];
                for (var j = 0; j < pcities.length; j++) {
                    var cp = cityEnemyPower(ds, pcities[j]);
                    if (cp > maxCityPower) {
                        maxCityPower = cp;
                        maxCityName = cityLabel(pcities[j]);
                    }
                }
            }
        } catch (e) { /* ignore */ }

        var lateProgress = clamp((rank - (LATE_START_RANK - 1)) / (LATE_FULL_RANK - (LATE_START_RANK - 1)), 0, 1);
        var lateGame = rank >= LATE_START_RANK;
        var extraRanks = Math.max(0, rank - LATE_FULL_RANK);
        var ownPower = Math.floor(ownStrength * (1.05 + rank * 0.05));
        var cityFactor = lateGame ? (1 + 1.6 * lateProgress + 0.3 * extraRanks) : 0.9;
        var cityFloor = Math.floor(maxCityPower * cityFactor);
        var rivalFactor = lateGame ? (1 + 1.5 * lateProgress + 0.25 * extraRanks) : 0;
        var rivalFloor = Math.floor(rivalStrength * rivalFactor);
        var power = Math.max(ownPower, cityFloor, rivalFloor, 10);
        var strongest = rivalStrength <= 0 || power >= rivalStrength * 1.05;
        var dominant = lateGame && strongest;
        return {
            power: power,
            ownStrength: ownStrength,
            rivalStrength: rivalStrength,
            rivalName: rivalName,
            maxCityPower: maxCityPower,
            maxCityName: maxCityName,
            rank: rank,
            lateGame: lateGame,
            lateProgress: lateProgress,
            strongest: strongest,
            dominant: dominant
        };
    }

    function getCachedPowerInfo(g, ds, force) {
        var now = Date.now();
        if (!force && state.powerCache && state.powerCacheAt &&
            now - state.powerCacheAt < 1200 &&
            state.powerCache.dataRef === g.data) {
            return state.powerCache.info;
        }
        var info = getPowerInfo(g, ds);
        state.powerCache = { info: info, dataRef: g.data };
        state.powerCacheAt = now;
        return info;
    }

    function invalidatePower() {
        state.powerCache = null;
        state.powerCacheAt = 0;
    }

    function revealArea(ds, x, y, radius) {
        var p = null;
        try { p = ds.player(0); } catch (e) { p = null; }
        if (!p) return;
        var lim = 45;
        try { lim = Number(ds.mapSize()) || 45; } catch (e) { lim = 45; }
        var tiles = [];
        try { tiles = ds.viewRange(x, y, radius) || []; } catch (e) { tiles = []; }
        if (!tiles.length) {
            for (var dx = -radius; dx <= radius; dx++) {
                for (var dy = -radius; dy <= radius; dy++) {
                    if (Math.abs(dx) + Math.abs(dy) <= radius + 1) tiles.push([x + dx, y + dy]);
                }
            }
        }
        for (var i = 0; i < tiles.length; i++) {
            var tx = tiles[i][0], ty = tiles[i][1];
            if (tx < -lim || tx > lim || ty < -lim || ty > lim) continue;
            try {
                if (!ds.isDiscovered(0, tx, ty)) {
                    ds.setTile(p, tx, ty);
                    if (typeof ds.checkNewCiv === "function") ds.checkNewCiv(p, [tx, ty]);
                }
            } catch (e) { /* ignore */ }
        }
    }

    function toast(ds, msg, icon, link) {
        try {
            if (ds && ds.toastService && ds.toastService.info) {
                ds.toastService.info(msg, icon || "fas fa-crown", link || "");
            }
        } catch (e) { /* ignore */ }
    }

    function updatePower(g, ds) {
        var info = getCachedPowerInfo(g, ds, true);
        if (g && g.data && Array.isArray(g.data.cn3_expeditions)) {
            for (var i = 0; i < g.data.cn3_expeditions.length; i++) {
                if (!g.data.cn3_expeditions[i].returning) g.data.cn3_expeditions[i].power = info.power;
            }
        }
        return info.power;
    }

    /* ---------- 升级 / 派遣 ---------- */
    function upgradeGovernor(g, city) {
        if (!city || city.ownerid !== 0) return;
        var cost = upgradeCost(g.ds);
        var troops = city.troops || (city.troops = {});
        var gov = Number(troops.governor) || 0;
        if (gov < 1) {
            state.lastResult = T("升级失败：需要 1 名总督驻扎本城。", "Upgrade failed: requires 1 Governor in this city.");
            state.lastSig = "";
            renderModal();
            return;
        }
        if ((Number(city.gold) || 0) + EPS < cost) {
            state.lastResult = T("升级失败：金币不足（需要 " + fmt(cost) + "）。", "Upgrade failed: not enough gold (needs " + fmt(cost) + ").");
            state.lastSig = "";
            renderModal();
            return;
        }
        city.gold = Math.max(0, (Number(city.gold) || 0) - cost);
        troops.governor = gov - 1;
        if (troops.governor <= 0) delete troops.governor;
        troops.vassal_king = (Number(troops.vassal_king) || 0) + 1;
        invalidatePower();
        state.lastResult = T(
            "总督已升级为诸侯王！经费为当前总督的 10 倍；可在本城派出远征。",
            "Governor promoted to Vassal King! Funding is 10× the current Governor cost; dispatch an expedition from this city."
        );
        toast(g.ds, cityLabel(city) + " · " + state.lastResult, "fas fa-crown", "/game/city/" + city.id);
        state.lastSig = "";
        renderModal();
        updateButtonBadge();
    }

    function dispatchVassal(g, city) {
        if (!city || city.ownerid !== 0) return;
        var ds = g.ds;
        ensureData(g);
        var troops = city.troops || (city.troops = {});
        var v = Number(troops.vassal_king) || 0;
        if (v < 1) {
            state.lastResult = T("派遣失败：需要 1 名诸侯王驻扎本城。", "Dispatch failed: requires 1 Vassal King in this city.");
            return;
        }
        var target = findNearestEnemy(ds, city.x, city.y);
        var tx, ty, targetCityId = null, targetLabel;
        var lim = 45;
        try { lim = Number(ds.mapSize()) || 45; } catch (e) { lim = 45; }
        if (target && target.city) {
            tx = target.city.x;
            ty = target.city.y;
            targetCityId = target.city.id;
            targetLabel = cityLabel(target.city);
        } else {
            var dir = Math.floor(Math.random() * 4);
            var dist = Math.max(12, Math.floor(lim * 0.65));
            tx = city.x + (dir === 0 ? dist : dir === 1 ? -dist : Math.floor((Math.random() * 2 - 1) * dist));
            ty = city.y + (dir === 2 ? dist : dir === 3 ? -dist : Math.floor((Math.random() * 2 - 1) * dist));
            tx = Math.max(-lim, Math.min(lim, Math.round(tx)));
            ty = Math.max(-lim, Math.min(lim, Math.round(ty)));
            targetLabel = T("未知区域", "Unknown lands");
        }
        troops.vassal_king = v - 1;
        if (troops.vassal_king <= 0) delete troops.vassal_king;
        invalidatePower();
        var pInfo = getCachedPowerInfo(g, ds, true);
        var exp = {
            id: ++g.data.cn3_vassalSeq,
            originId: city.id,
            originX: city.x,
            originY: city.y,
            x: city.x,
            y: city.y,
            targetX: tx,
            targetY: ty,
            targetCityId: targetCityId,
            targetLabel: targetLabel,
            power: pInfo.power,
            returning: false,
            acc: 0,
            steps: 0,
            kills: 0,
            born: Date.now()
        };
        g.data.cn3_expeditions.push(exp);
        state.lastResult = T(
            "诸侯王已从 " + cityLabel(city) + " 出发远征，目标：" + targetLabel + "，战力 " + fmt(pInfo.power) + "。",
            "Vassal King dispatched from " + cityLabel(city) + ", target: " + targetLabel + ", power " + fmt(pInfo.power) + "."
        );
        toast(ds, state.lastResult, "fas fa-crown", "");
        state.lastSig = "";
        renderModal();
        updateButtonBadge();
    }

    function recallExpedition(g, id) {
        ensureData(g);
        var arr = g.data.cn3_expeditions;
        for (var i = 0; i < arr.length; i++) {
            if (arr[i].id === id && !arr[i].returning) {
                startReturn(g, arr[i]);
                state.lastResult = T("已召回诸侯王远征队。", "Vassal King expedition recalled.");
                state.lastSig = "";
                renderModal();
                return;
            }
        }
    }

    function startReturn(g, exp) {
        var ds = g.ds;
        exp.returning = true;
        exp.targetCityId = null;
        var home = findCityById(ds, exp.originId);
        if (!home || home.ownerid !== 0) {
            try { home = ds.capital(0); } catch (e) { home = null; }
        }
        if (!home) {
            var cities = getPlayerCities(g);
            home = cities.length ? cities[0] : null;
        }
        if (home) {
            exp.targetX = home.x;
            exp.targetY = home.y;
            exp.targetLabel = cityLabel(home);
        } else {
            exp.targetX = exp.x;
            exp.targetY = exp.y;
            exp.targetLabel = "";
        }
        exp.acc = 0;
    }

    function removeExpedition(g, exp) {
        var arr = g.data.cn3_expeditions;
        var idx = arr.indexOf(exp);
        if (idx !== -1) arr.splice(idx, 1);
        state.lastSig = "";
    }

    function fightExpedition(g, ds, exp, city) {
        var cityName = cityLabel(city);
        var enemyPower = cityEnemyPower(ds, city);
        var roll = exp.power * (0.85 + Math.random() * 0.3);
        if (roll >= enemyPower) {
            var owner = city.ownerid;
            if (owner > 1) {
                try {
                    var p = ds.player(0);
                    if (typeof ds.haveRelation === "function" && !ds.haveRelation(0, owner) && typeof ds.checkNewCiv === "function") {
                        ds.checkNewCiv(p, [city.x, city.y]);
                    }
                    if (typeof ds.atWar === "function" && typeof ds.war === "function" && !ds.atWar(0, owner)) {
                        ds.war(0, owner);
                    }
                } catch (e) { /* ignore */ }
            }
            city.troops = { vassal_king: 1 };
            city.troop_queue = [];
            city.troops_progress = {};
            try { ds.transferCity(city.id, 0); } catch (e) { /* ignore */ }
            revealArea(ds, city.x, city.y, REVEAL_RADIUS);
            invalidatePower();
            exp.kills += 1;
            state.lastResult = T(
                "诸侯王攻占了 " + cityName + "！并驻扎当地。",
                "Vassal King captured " + cityName + " and garrisoned there!"
            );
            toast(ds, state.lastResult, "fas fa-crown", "/game/city/" + city.id);
            removeExpedition(g, exp);
        } else {
            exp.kills += 0;
            state.lastResult = T(
                "诸侯王远征受挫（" + cityName + "），正在撤回。",
                "Vassal King expedition repelled at " + cityName + ", retreating."
            );
            toast(ds, state.lastResult, "fas fa-undo-alt", "/game/attacks");
            startReturn(g, exp);
        }
        state.lastSig = "";
    }

    function stepToward(exp, lim) {
        var dx = exp.targetX - exp.x;
        var dy = exp.targetY - exp.y;
        if (dx === 0 && dy === 0) return false;
        if (dx !== 0 && (Math.abs(dx) >= Math.abs(dy) || dy === 0)) {
            exp.x += dx > 0 ? 1 : -1;
        } else if (dy !== 0) {
            exp.y += dy > 0 ? 1 : -1;
        } else if (dx !== 0) {
            exp.x += dx > 0 ? 1 : -1;
        }
        exp.x = Math.max(-lim, Math.min(lim, exp.x));
        exp.y = Math.max(-lim, Math.min(lim, exp.y));
        exp.steps++;
        return true;
    }

    function advanceExpedition(g, ds, exp) {
        var lim = 45;
        try { lim = Number(ds.mapSize()) || 45; } catch (e) { lim = 45; }
        if (exp.returning) {
            if (exp.x === exp.targetX && exp.y === exp.targetY) {
                var home = null;
                try { home = ds.city(exp.x, exp.y); } catch (e) { home = null; }
                if (home && home.ownerid === 0) {
                    home.troops = home.troops || {};
                    home.troops.vassal_king = (Number(home.troops.vassal_king) || 0) + 1;
                    state.lastResult = T(
                        "诸侯王已返回 " + cityLabel(home) + "。",
                        "Vassal King returned to " + cityLabel(home) + "."
                    );
                    toast(ds, state.lastResult, "fas fa-crown", "/game/city/" + home.id);
                }
                removeExpedition(g, exp);
                return;
            }
            stepToward(exp, lim);
            return;
        }
        if (exp.targetCityId !== null && exp.targetCityId !== undefined) {
            var tc = findCityById(ds, exp.targetCityId);
            if (!tc || tc.ownerid === 0) {
                var next = findNearestEnemy(ds, exp.x, exp.y);
                if (next && next.city) {
                    exp.targetX = next.city.x;
                    exp.targetY = next.city.y;
                    exp.targetCityId = next.city.id;
                    exp.targetLabel = cityLabel(next.city);
                    exp.power = updatePower(g, ds);
                } else {
                    startReturn(g, exp);
                    return;
                }
            }
        }
        if (!stepToward(exp, lim)) {
            startReturn(g, exp);
            return;
        }
        revealArea(ds, exp.x, exp.y, REVEAL_RADIUS);
        var enemy = findAdjacentEnemy(ds, exp.x, exp.y);
        if (enemy) {
            fightExpedition(g, ds, exp, enemy);
            return;
        }
        if (exp.x === exp.targetX && exp.y === exp.targetY) {
            var next2 = findNearestEnemy(ds, exp.x, exp.y);
            if (exp.targetCityId === null && next2 && next2.city) {
                exp.targetX = next2.city.x;
                exp.targetY = next2.city.y;
                exp.targetCityId = next2.city.id;
                exp.targetLabel = cityLabel(next2.city);
            } else {
                startReturn(g, exp);
            }
        }
    }

    function tickExpeditions() {
        var g = getGame();
        if (!g || !g.data || !g.ds) return;
        ensureData(g);
        var arr = g.data.cn3_expeditions;
        var now = Date.now();
        if (arr.length && !g.data.pause) {
            if (!state.lastTickAt) state.lastTickAt = now;
            var dt = Math.min(1200, Math.max(0, now - state.lastTickAt));
            state.lastTickAt = now;
            var pInfo = getCachedPowerInfo(g, g.ds, false);
            var copy = arr.slice();
            for (var i = 0; i < copy.length; i++) {
                var exp = copy[i];
                if (arr.indexOf(exp) === -1) continue;
                if (!exp.returning) exp.power = pInfo.power;
                exp.acc = (exp.acc || 0) + dt;
                var guard = 0;
                while (exp.acc >= STEP_MS && guard < 2) {
                    exp.acc -= STEP_MS;
                    guard++;
                    if (arr.indexOf(exp) === -1) break;
                    advanceExpedition(g, g.ds, exp);
                }
            }
        } else if (!arr.length) {
            state.lastTickAt = 0;
        }
        var shouldCheck = arr.length > 0 ||
            (state.modalOpen && now - (state.lastUiCheck || 0) >= 500);
        if (shouldCheck) {
            state.lastUiCheck = now;
            var sig = getSignature(g, g.ds);
            if (sig !== state.lastSig) {
                renderModal();
                updateButtonBadge();
            } else if (!state.modalOpen) {
                updateButtonBadge();
            }
        }
    }

    function getSignature(g, ds) {
        var city = getModalCity(g);
        if (!city) return "";
        var info = getCachedPowerInfo(g, ds, false);
        var parts = [
            city.id,
            Math.floor(Number(city.gold) || 0),
            Number(city.troops && city.troops.governor) || 0,
            Number(city.troops && city.troops.vassal_king) || 0,
            upgradeCost(ds),
            governorCost(ds),
            info.power,
            info.rivalStrength,
            info.rivalName,
            info.rank,
            info.dominant ? 1 : 0,
            info.strongest ? 1 : 0,
            state.lastResult || ""
        ];
        var arr = g.data.cn3_expeditions || [];
        for (var i = 0; i < arr.length; i++) {
            var e = arr[i];
            parts.push(e.id + ":" + e.x + "," + e.y + ":" + (e.returning ? "R" : "T") + ":" + e.targetX + "," + e.targetY + ":" + e.targetCityId + ":" + e.power);
        }
        return parts.join("|");
    }

    /* ---------- 界面 ---------- */
    function openModal() {
        var g = getGame();
        if (!g || !g.ds) return;
        var city = getSelectedCity(g);
        state.modalCityId = city ? city.id : null;
        state.modalOpen = true;
        state.lastSig = "";
        state.lastUiCheck = 0;
        invalidatePower();
        if (!state.mask) {
            var mask = document.createElement("div");
            mask.className = "cn-vassal-mask";
            mask.setAttribute("data-cn-no-translate", "1");
            mask.addEventListener("click", function (ev) {
                if (ev.target === mask) { closeModal(); return; }
                var btn = ev.target && ev.target.closest ? ev.target.closest("[data-vassal-act]") : null;
                if (!btn) return;
                var act = btn.getAttribute("data-vassal-act");
                var gg = getGame();
                if (!gg || !gg.ds) return;
                if (act === "close") { closeModal(); return; }
                if (act === "upgrade") {
                    var c = getModalCity(gg);
                    if (c) upgradeGovernor(gg, c);
                    return;
                }
                if (act === "dispatch") {
                    var c2 = getModalCity(gg);
                    if (c2) dispatchVassal(gg, c2);
                    return;
                }
                if (act === "recall") {
                    var id = parseInt(btn.getAttribute("data-id"), 10);
                    if (!isNaN(id)) recallExpedition(gg, id);
                    return;
                }
            });
            document.body.appendChild(mask);
            state.mask = mask;
        }
        state.mask.style.display = "flex";
        renderModal();
    }

    function closeModal() {
        state.modalOpen = false;
        state.lastTickAt = 0;
        if (state.mask) state.mask.style.display = "none";
    }

    function renderModal() {
        if (!state.modalOpen || !state.mask) return;
        var g = getGame();
        if (!g || !g.ds) { closeModal(); return; }
        var ds = g.ds;
        ensureData(g);
        var city = getModalCity(g);
        if (!city) { closeModal(); return; }
        state.modalCityId = city.id;
        var sig = getSignature(g, ds);
        if (sig === state.lastSig) return;
        state.lastSig = sig;
        var troops = city.troops || {};
        var gov = Number(troops.governor) || 0;
        var vassal = Number(troops.vassal_king) || 0;
        var gold = Math.floor(num(city.gold));
        var gc = governorCost(ds);
        var uc = upgradeCost(ds);
        var canUpgrade = gov >= 1 && gold >= uc;
        var canDispatch = vassal >= 1;
        var info = getCachedPowerInfo(g, ds, false);
        var power = info.power;
        var nearest = findNearestEnemy(ds, city.x, city.y);
        var targetText = nearest && nearest.city
            ? T("目标：", "Target: ") + cityLabel(nearest.city) + T("（距离 ", " (distance ") + nearest.dist + T("）", ")")
            : T("目标：未知区域", "Target: Unknown lands");
        var upgradeHint;
        var costBreakZh = "（当前总督经费 " + fmt(gc) + " × 10）";
        var costBreakEn = " (current Governor funding " + fmt(gc) + " × 10)";
        if (gov < 1) upgradeHint = T("需要 1 名总督驻扎本城", "Requires 1 Governor in this city");
        else if (gold < uc) upgradeHint = T("金币不足（需 " + fmt(uc) + costBreakZh + "）", "Not enough gold (needs " + fmt(uc) + costBreakEn + ")");
        else upgradeHint = T("消耗 1 名总督 + " + fmt(uc) + " 金币" + costBreakZh, "Costs 1 Governor + " + fmt(uc) + " gold" + costBreakEn);
        var dispatchHint = vassal < 1
            ? T("需要 1 名诸侯王驻扎本城", "Requires 1 Vassal King in this city")
            : targetText + T(" · 战力 ", " · Power ") + fmt(power);

        var rivalLabel = info.rivalStrength > 0
            ? (info.rivalName || T("未知文明", "Unknown civilization"))
            : T("无", "None");
        var statusCls = info.dominant ? " cn-vassal-dominant" : (info.strongest ? " cn-vassal-ahead" : "");
        var statusIcon = info.dominant ? "fas fa-crown" : (info.strongest ? "fas fa-arrow-up" : "fas fa-hourglass-half");
        var statusText;
        if (info.dominant) {
            statusText = T(
                "后期制霸：诸侯王战力已超越所有文明（当前时代等级 " + info.rank + "）",
                "Late-game dominance: the Vassal King already outpowers every civilization (era rank " + info.rank + ")"
            );
        } else if (info.strongest) {
            statusText = T(
                "当前已超越最强敌国；后期将更加无可匹敌（当前时代等级 " + info.rank + "）",
                "Already stronger than the mightiest rival; late game will be even more overwhelming (era rank " + info.rank + ")"
            );
        } else {
            statusText = T(
                "进入后期（时代等级 16+）后，诸侯王将冠绝所有文明（当前 " + info.rank + "）",
                "In the late game (era rank 16+), the Vassal King will eclipse all civilizations (current " + info.rank + ")"
            );
        }

        var exps = g.data.cn3_expeditions || [];
        var expHtml = "";
        if (!exps.length) {
            expHtml = '<div class="cn-vassal-empty">' + T("暂无进行中的诸侯王远征队。", "No active Vassal King expeditions.") + '</div>';
        } else {
            for (var i = 0; i < exps.length; i++) {
                var e = exps[i];
                var status = e.returning ? T("返程中", "Returning") : T("行军中", "Marching");
                var expTarget = e.returning
                    ? T("返回 ", "Return to ") + (e.targetLabel || T("城市", "city"))
                    : T("目标 ", "Target ") + (e.targetLabel || T("未知区域", "Unknown lands"));
                expHtml +=
                    '<div class="cn-vassal-exp-row">' +
                    '<span class="cn-vassal-exp-ico"><i class="fas fa-crown" aria-hidden="true"></i></span>' +
                    '<div class="cn-vassal-exp-main">' +
                    '<b>' + T("远征队 #", "Expedition #") + e.id + '</b>' +
                    '<small>(' + e.x + ', ' + e.y + ') · ' + status + ' · ' + expTarget + ' · ' + T("战力 ", "Power ") + fmt(e.power) + '</small>' +
                    '</div>' +
                    (e.returning ? '' : '<button type="button" class="cn-vassal-mini-btn" data-vassal-act="recall" data-id="' + e.id + '">' + T("召回", "Recall") + '</button>') +
                    '</div>';
            }
        }

        state.mask.innerHTML =
            '<div class="cn-vassal-card" role="dialog" aria-modal="true" aria-label="' + T("诸侯王", "Vassal Kings") + '">' +
            '<div class="cn-vassal-head">' +
            '<span class="cn-vassal-head-ico"><i class="fas fa-crown" aria-hidden="true"></i></span>' +
            '<div class="cn-vassal-head-text"><h3>' + T("诸侯王", "Vassal Kings") + ' <span>VASSAL KINGS</span></h3>' +
            '<p>' + T("升级总督为诸侯王（经费为当前总督的 10 倍），派往地图远征：探索未知区域、讨伐新国家；后期国力冠绝所有文明。", "Promote Governors to Vassal Kings (cost: 10× current Governor funding) and send them on expeditions: explore unknown lands, fight new nations; in the late game they outshine every civilization.") + '</p></div>' +
            '<button type="button" class="cn-vassal-close" data-vassal-act="close" aria-label="' + T("关闭", "Close") + '"><i class="fas fa-times" aria-hidden="true"></i></button>' +
            '</div>' +
            '<div class="cn-vassal-body">' +
            '<div class="cn-vassal-city"><i class="fas fa-city" aria-hidden="true"></i><b>' + cityLabel(city) + '</b>' +
            '<span>' + T("总督 ", "Governors ") + gov + ' · ' + T("诸侯王 ", "Vassal Kings ") + vassal + ' · ' + T("金币 ", "Gold ") + fmt(gold) + '</span></div>' +
            '<div class="cn-vassal-power">' +
            '<div class="cn-vassal-power-main"><span>' + T("诸侯王战力", "Vassal King Power") + '</span><strong>' + fmt(power) + '</strong></div>' +
            '<div class="cn-vassal-power-div"></div>' +
            '<div class="cn-vassal-power-side"><span>' + T("最强文明国力", "Strongest Civilization") + '</span><b>' + fmt(info.rivalStrength) + '</b><small>' + rivalLabel + '</small></div>' +
            '</div>' +
            '<div class="cn-vassal-status' + statusCls + '"><i class="' + statusIcon + '" aria-hidden="true"></i><span>' + statusText + '</span></div>' +
            '<div class="cn-vassal-section">' +
            '<button type="button" class="cn-vassal-btn cn-vassal-upgrade" data-vassal-act="upgrade"' + (canUpgrade ? '' : ' disabled') + '>' +
            '<i class="fas fa-chess-king" aria-hidden="true"></i><span>' + T("升级总督为诸侯王", "Promote Governor to Vassal King") + '<small>' + upgradeHint + '</small></span></button>' +
            '<button type="button" class="cn-vassal-btn cn-vassal-dispatch" data-vassal-act="dispatch"' + (canDispatch ? '' : ' disabled') + '>' +
            '<i class="fas fa-flag" aria-hidden="true"></i><span>' + T("派出诸侯王远征", "Dispatch Vassal King") + '<small>' + dispatchHint + '</small></span></button>' +
            '</div>' +
            (state.lastResult ? '<div class="cn-vassal-result">' + state.lastResult + '</div>' : '') +
            '<div class="cn-vassal-section-title">' + T("远征队", "Active Expeditions") + ' <small>' + exps.length + '</small></div>' +
            '<div class="cn-vassal-list">' + expHtml + '</div>' +
            '</div></div>';
    }

    function updateButtonBadge() {
        var g = getGame();
        if (!g || !g.ds) return;
        var btn = document.querySelector(".cn-vassal-open");
        if (!btn) return;
        ensureData(g);
        var city = getSelectedCity(g);
        var v = city && city.troops ? Number(city.troops.vassal_king) || 0 : 0;
        var active = (g.data.cn3_expeditions || []).length;
        var badge = btn.querySelector(".cn-vassal-badge");
        if (!badge) return;
        var txt = active > 0 ? String(active) : (v > 0 ? String(v) : "");
        if (badge.textContent !== txt) badge.textContent = txt;
        badge.style.display = txt ? "" : "none";
        var tip = T("诸侯王与远征", "Vassal Kings & Expeditions") + " · " + T("诸侯王 ", "Vassal Kings ") + v + " · " + T("远征队 ", "Expeditions ") + active;
        if (btn.title !== tip) btn.title = tip;
    }

    function ensureCityButton() {
        var g = getGame();
        if (!g || !g.ds) return;
        var col = document.querySelector("app-citycontainer .col-6");
        if (!col) return;
        var host = col.querySelector(":scope > .d-flex") || col.querySelector(".d-flex") || col;
        var btn = col.querySelector(".cn-vassal-open");
        if (!btn) {
            btn = document.createElement("button");
            btn.type = "button";
            btn.className = "cn-vassal-open";
            btn.setAttribute("data-cn-no-translate", "1");
            btn.innerHTML = '<i class="fas fa-crown" aria-hidden="true"></i><span>' + T("诸侯王", "Vassal Kings") + '</span><em class="cn-vassal-badge"></em>';
            btn.addEventListener("click", function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                openModal();
            });
            host.appendChild(btn);
        }
        updateButtonBadge();
    }

    function scheduleUi() {
        if (state.scheduled) return;
        state.scheduled = true;
        requestAnimationFrame(function () {
            state.scheduled = false;
            try { ensureCityButton(); } catch (e) { /* ignore */ }
        });
    }

    var observer = new MutationObserver(function () { scheduleUi(); });

    function init() {
        if (document.body) {
            observer.observe(document.body, { childList: true, subtree: true });
        } else {
            document.addEventListener("DOMContentLoaded", init, { once: true });
            return;
        }
        document.addEventListener("keydown", function (ev) {
            if (ev.key === "Escape" && state.modalOpen) closeModal();
        });
        scheduleUi();
        setInterval(function () {
            try { tickExpeditions(); } catch (e) { /* ignore */ }
        }, 260);
        setInterval(function () {
            try { ensureCityButton(); } catch (e) { /* ignore */ }
        }, 800);
    }

    window.__cn3_vassals = {
        open: openModal,
        close: closeModal,
        upgrade: function () { var g = getGame(); if (g) { var c = getModalCity(g) || getSelectedCity(g); if (c) upgradeGovernor(g, c); } },
        dispatch: function () { var g = getGame(); if (g) { var c = getModalCity(g) || getSelectedCity(g); if (c) dispatchVassal(g, c); } },
        tick: tickExpeditions,
        powerInfo: function () { var g = getGame(); return g && g.ds ? getPowerInfo(g, g.ds) : null; },
        upgradeCost: function () { var g = getGame(); return g && g.ds ? upgradeCost(g.ds) : 0; },
        governorCost: function () { var g = getGame(); return g && g.ds ? governorCost(g.ds) : 0; },
        state: state
    };

    init();
})();
