/* ============================================================
   文明III · 战术战斗系统（v3.6.0+ / v3.7.0 军校加成）
   - 保留原兵种 / 科技 / 建筑 / 政策加成
   - 多回合战术战斗：阵型、士气、兵种分工、克制、
     逐层攻城、预备队、指挥目标、总督斩首
   - 玩家发起的攻城战进入手动指挥界面
   - 其余战斗（防御战 / AI 混战 / 模拟器）自动委任结算
   ============================================================ */
(function () {
    "use strict";
    if (window.__cn3_tactical_loaded) return;
    window.__cn3_tactical_loaded = true;
    var T = window.cn3T || function (zh, en) { return zh; };

    var MODE_KEY = "cn3_battle_mode";
    var MAX_ROUNDS = 14;
    var ROUT_RATIO = 0.22;

    function escapeHtml(text) {
        return String(text === null || text === undefined ? "" : text)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    /* 防守战从玩家视角显示战报：互换“我军/敌军、我方/敌方”称谓 */
    function swapDefenseText(text) {
        if (text === null || text === undefined) return "";
        var s = String(text);
        if (!s) return s;
        s = s.replace(/我军/g, "\u0001").replace(/敌军/g, "我军").replace(/\u0001/g, "敌军");
        s = s.replace(/我方/g, "\u0002").replace(/敌方/g, "我方").replace(/\u0002/g, "敌方");
        s = s.replace(/\bOur army\b/g, "\u0003")
            .replace(/\bOur\b/g, "\u0004")
            .replace(/\bour\b/g, "\u0005")
            .replace(/\bEnemy\b/g, "\u0006")
            .replace(/\benemy\b/g, "\u0007");
        s = s.replace(/\u0003/g, "Enemy army")
            .replace(/\u0004/g, "Enemy")
            .replace(/\u0005/g, "enemy")
            .replace(/\u0006/g, "Our")
            .replace(/\u0007/g, "our");
        return s;
    }
    function displayLogText(text, defense) {
        return defense ? swapDefenseText(text) : String(text === null || text === undefined ? "" : text);
    }

    var ROLES = ["melee", "mounted", "ranged", "siege"];
    var ROLE_LABEL = { melee: T("步兵", "Infantry"), mounted: T("骑兵", "Cavalry"), ranged: T("远程", "Ranged"), siege: T("攻城", "Siege") };
    var ROLE_ICON = { melee: "fa-chess-pawn", mounted: "fa-horse", ranged: "fa-bullseye", siege: "fa-hammer" };

    var SUPPORT = {
        governor: 1, slaver: 1, scout: 1, explorer: 1, worker: 1, engineer: 1,
        archeologist: 1, spy: 1, caravan: 1, caravel: 1, plague_doctor: 1
    };
    var MOUNTED = { horseman: 1, knight: 1, cavalry: 1, lancier: 1 };

    var K = {
        ranged: 0.15,
        flank: 0.13,
        melee: 0.15,
        rangedMax: 0.32,
        flankMax: 0.30,
        meleeMax: 0.34,
        siege: 0.95,
        siegeCounter: 0.10,
        siegeCounterMax: 0.22,
        pikeCounter: 0.12,
        pikeCounterMax: 0.28
    };

    var FORMATIONS = {
        line: {
            id: "line", name: T("方圆阵", "Square Formation"), icon: "fa-square",
            desc: T("全军防御 +10%，初始士气 +5，稳健推进。", "All units take 10% less damage and start with +5 morale. Steady advance."),
            atk: {}, taken: 0.90, moraleStart: 5
        },
        wedge: {
            id: "wedge", name: T("锋矢阵", "Arrowhead Formation"), icon: "fa-chevron-up",
            desc: T("步兵与骑兵攻击 +12%，远程攻击 -5%，速战速决。", "Infantry and cavalry attack +12%, ranged attack -5%. Strike fast."),
            atk: { melee: 1.12, mounted: 1.12, ranged: 0.95, siege: 0.95 }, taken: 1.0, moraleStart: 0
        },
        echelon: {
            id: "echelon", name: T("雁行阵", "Echelon Formation"), icon: "fa-align-right",
            desc: T("远程与攻城攻击 +15%，步兵与骑兵攻击 -5%，火力压制。", "Ranged and siege attack +15%, infantry and cavalry attack -5%. Fire suppression."),
            atk: { melee: 0.95, mounted: 0.95, ranged: 1.15, siege: 1.15 }, taken: 1.05, moraleStart: 0
        }
    };

    var TACTICS = {
        assault: {
            id: "assault", name: T("猛攻", "Assault"), icon: "fa-bolt",
            desc: T("步兵 +28% / 骑兵 +15% 攻击，远程与攻城 -5%；自身承受伤害 +10%。", "Infantry +28% / Cavalry +15% attack, ranged and siege -5%; units take +10% damage."),
            atk: { melee: 1.28, mounted: 1.15, ranged: 0.95, siege: 0.95 }, taken: 1.10
        },
        hold: {
            id: "hold", name: T("固守", "Hold"), icon: "fa-shield-alt",
            desc: T("承受伤害 -28%，远程 +10%，步骑 -15%，回合结束回复 4 士气；可阻挠敌方斩首进度。", "Take 28% less damage, ranged +10%, infantry and cavalry -15%, recover 4 morale at the end of the round; hinders enemy decapitation progress."),
            atk: { melee: 0.85, mounted: 0.85, ranged: 1.10, siege: 0.95 }, taken: 0.72, moraleGain: 4
        },
        volley: {
            id: "volley", name: T("齐射", "Volley"), icon: "fa-crosshairs",
            desc: T("远程攻击 +55%，步骑 -20%；本回合对敌方造成的士气伤害 +25%。", "Ranged attack +55%, infantry and cavalry -20%; +25% morale damage dealt to the enemy this round."),
            atk: { melee: 0.80, mounted: 0.85, ranged: 1.55, siege: 0.95 }, taken: 0.95, moraleDmg: 1.25
        },
        flank: {
            id: "flank", name: T("包抄", "Flank"), icon: "fa-route",
            desc: T("骑兵攻击 +65%，优先突袭敌方远程 / 攻城；长矛兵可以反制骑兵。", "Cavalry attack +65%, prioritizes enemy ranged / siege; pikemen can counter cavalry."),
            atk: { melee: 0.95, mounted: 1.65, ranged: 0.90, siege: 0.90 }, taken: 1.0
        },
        siege: {
            id: "siege", name: T("攻城", "Siege"), icon: "fa-hammer",
            desc: T("攻城器械破坏工事 +75%，守军远程反击减半；需攻城器械与敌方工事。", "Siege engines deal +75% damage to fortifications, enemy ranged counterattack is halved; requires siege units and enemy forts."),
            atk: { melee: 0.90, mounted: 0.90, ranged: 0.95, siege: 1.75 }, taken: 0.95, siegeCounter: 0.5
        },
        reserve: {
            id: "reserve", name: T("预备队", "Reserves"), icon: "fa-users",
            desc: T("每战一次：全军攻击 +25%，承受伤害 -15%，士气 +10。", "Once per battle: all units attack +25%, take 15% less damage, morale +10."),
            atk: { melee: 1.25, mounted: 1.25, ranged: 1.25, siege: 1.25 }, taken: 0.85, once: true, moraleGain: 10
        }
    };

    var FOCUS = {
        balanced: { id: "balanced", name: T("均衡", "Balanced"), icon: "fa-balance-scale", desc: T("常规目标分配，无额外偏向。", "Normal target allocation with no bias.") },
        ranged: { id: "ranged", name: T("压制远程", "Suppress Ranged"), icon: "fa-bullseye", desc: T("优先打击远程 / 攻城；敌方有该类目标时伤害 +15%。", "Prioritize ranged / siege; +15% damage when the enemy has such units.") },
        mounted: { id: "mounted", name: T("反制骑兵", "Counter Cavalry"), icon: "fa-horse", desc: T("优先打击骑兵；敌方有骑兵时伤害 +20%。", "Prioritize cavalry; +20% damage when the enemy has cavalry.") },
        command: { id: "command", name: T("斩首指挥", "Decapitation Strike"), icon: "fa-skull", desc: T("士气伤害 +30%；连续 2 回合（敌方未固守；敌方拥有军校时需 3 回合）可击杀敌方总督。", "Morale damage +30%; 2 consecutive rounds (unless the enemy Holds; 3 rounds if the enemy has an Officer Academy) to kill the enemy governor.") }
    };

    /* ---------- 基础工具 ---------- */
    function clamp(v, lo, hi) {
        v = Number(v);
        if (!isFinite(v)) v = 0;
        if (lo !== undefined && v < lo) v = lo;
        if (hi !== undefined && v > hi) v = hi;
        return v;
    }

    function tr(text) {
        if (text === null || text === undefined) return "";
        text = String(text);
        try {
            if (typeof window.cnItem === "function") {
                var out = window.cnItem(text);
                if (out) return out;
            }
        } catch (e) { /* ignore */ }
        return text;
    }

    function getMode() {
        try { return localStorage.getItem(MODE_KEY) === "auto" ? "auto" : "manual"; }
        catch (e) { return "manual"; }
    }

    function setMode(mode) {
        mode = mode === "auto" ? "auto" : "manual";
        try { localStorage.setItem(MODE_KEY, mode); } catch (e) { /* ignore */ }
        ui.mode = mode;
        if (mode === "auto") releaseStaleHeld();
        return mode;
    }

    function playerOf(ds, id) {
        try { return ds.player(id) || { civ_id: "", name: "", cities: [] }; }
        catch (e) { return { civ_id: "", name: "", cities: [] }; }
    }

    function safeNum(fn, fallback) {
        try { var v = Number(fn()); return isFinite(v) ? v : fallback; }
        catch (e) { return fallback; }
    }

    function safeBool(fn) {
        try { return !!fn(); } catch (e) { return false; }
    }

    function fmtCount(n) {
        n = Number(n) || 0;
        if (n <= 0.049) return "0";
        if (n < 1) return (Math.round(n * 10) / 10).toFixed(1);
        if (Math.abs(n - Math.round(n)) < 0.05) return String(Math.round(n));
        return (Math.round(n * 10) / 10).toFixed(1);
    }

    /* ---------- 兵种识别与属性 ---------- */
    function roleOf(id, td, player) {
        if (td.siege) return "siege";
        var ranged = false;
        try { ranged = !!(td.ranged && td.ranged(player)); } catch (e) { ranged = false; }
        if (ranged) return "ranged";
        if (MOUNTED[id]) return "mounted";
        return "melee";
    }

    function unitStats(id, td, player, conf) {
        var atk = safeNum(function () { return td.attack(player); }, 0);
        var def = safeNum(function () { return td.defense ? td.defense(player) : 0; }, 0);
        var role = roleOf(id, td, player);
        var hp = 10 + 0.6 * Math.max(0, def) + (role === "siege" ? 2 : 0);
        var name = id;
        try { if (typeof td.name === "function") name = td.name(player); else if (td.name) name = td.name; } catch (e) { name = id; }
        return { id: id, atk: atk, def: def, hp: hp, role: role, name: tr(name) };
    }

    function buildArmy(troops, player, conf) {
        var counts = {}, support = {}, stats = {}, governor = false;
        Object.keys(troops || {}).forEach(function (id) {
            var n = Number(troops[id]) || 0;
            if (n <= 0) return;
            var td = conf.troops[id];
            if (!td || SUPPORT[id]) {
                support[id] = (support[id] || 0) + n;
                if (id === "governor") governor = true;
                return;
            }
            var st = unitStats(id, td, player, conf);
            if (st.atk <= 0) {
                support[id] = (support[id] || 0) + n;
                return;
            }
            counts[id] = (counts[id] || 0) + n;
            stats[id] = st;
        });
        return { counts: counts, support: support, stats: stats, governor: governor };
    }

    function totalCombat(side) {
        var t = 0;
        for (var id in side.counts) {
            if (Object.prototype.hasOwnProperty.call(side.counts, id)) t += side.counts[id] || 0;
        }
        return t;
    }

    function roleCount(side, role) {
        var t = 0;
        for (var id in side.counts) {
            if (Object.prototype.hasOwnProperty.call(side.counts, id) && side.stats[id] && side.stats[id].role === role) {
                t += side.counts[id] || 0;
            }
        }
        return t;
    }

    function roleTotals(side) {
        var t = { melee: 0, mounted: 0, ranged: 0, siege: 0, all: 0 };
        for (var id in side.counts) {
            if (!Object.prototype.hasOwnProperty.call(side.counts, id)) continue;
            var n = side.counts[id] || 0;
            if (n <= 0) continue;
            var r = side.stats[id] ? side.stats[id].role : "melee";
            t[r] += n;
            t.all += n;
        }
        return t;
    }

    function rawRole(side, role) {
        var p = 0;
        for (var id in side.counts) {
            if (!Object.prototype.hasOwnProperty.call(side.counts, id)) continue;
            var st = side.stats[id];
            if (!st || st.role !== role) continue;
            p += (side.counts[id] || 0) * st.atk;
        }
        return p;
    }

    function copyCounts(c) {
        var o = {};
        for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) o[k] = c[k];
        return o;
    }

    /* ---------- 战斗初始化 ---------- */
    function selectedFormation(side) {
        return FORMATIONS[side.formation] || FORMATIONS.line;
    }

    function applyFormationMorale(side) {
        var f = selectedFormation(side);
        side.morale = clamp((side.baseMorale || 0) + (f.moraleStart || 0), 0, 100);
    }

    function setFormation(battle, side, formationId) {
        if (!FORMATIONS[formationId]) formationId = "line";
        side.formation = formationId;
        if (!battle.started) applyFormationMorale(side);
    }

    function ownsOfficerAcademy(ds, player) {
        try {
            var cities = player && player.cities;
            if (!cities || !cities.length || !ds || !ds.hasBuilding) return false;
            for (var i = 0; i < cities.length; i++) {
                if (ds.hasBuilding(cities[i], "officer_academy")) return true;
            }
        } catch (e) { /* ignore */ }
        return false;
    }

    function commandNeed(enemySide) {
        return 2 + (enemySide && enemySide.officerAcademy ? 1 : 0);
    }

    function makeSide(battle, army, isAttacker, ownerId, formation) {
        var player = playerOf(battle.ds, ownerId);
        var tmp = { counts: army.counts, stats: army.stats };
        var totals = roleTotals(tmp);
        var fortCount = countForts(battle);
        var officerAcademy = ownsOfficerAcademy(battle.ds, player);
        var baseMorale = isAttacker ? 76 : 80;
        if (army.governor) baseMorale += 6;
        if (officerAcademy) baseMorale += 8;
        if (!isAttacker) {
            baseMorale += fortCount * 3;
            if (battle.city && battle.city.capital) baseMorale += 4;
        }
        var side = {
            isAttacker: !!isAttacker,
            ownerId: ownerId,
            player: player,
            counts: army.counts,
            support: army.support,
            stats: army.stats,
            governor: !!army.governor,
            officerAcademy: officerAcademy,
            formation: formation || "line",
            baseMorale: baseMorale,
            morale: baseMorale,
            tactic: null,
            focus: "balanced",
            reserveUsed: false,
            commandProgress: 0,
            killedGovernor: false,
            startCounts: copyCounts(army.counts),
            startSupport: copyCounts(army.support),
            startRoles: totals,
            startTotal: totals.all,
            totalLosses: 0
        };
        applyFormationMorale(side);
        return side;
    }

    function createBattle(ds, attackerTroops, defenderTroops, city, attackerOwnerId, opts) {
        var conf = ds.conf;
        var attackerPlayer = playerOf(ds, attackerOwnerId);
        var defenderId = city && city.ownerid !== undefined ? city.ownerid : 1;
        var defenderPlayer = playerOf(ds, defenderId);
        var battle = {
            ds: ds,
            conf: conf,
            city: city || {},
            attackerOwnerId: attackerOwnerId,
            defenderOwnerId: defenderId,
            attackerPlayer: attackerPlayer,
            defenderPlayer: defenderPlayer,
            attackerName: tr(attackerPlayer.name || T("我军", "Our army")),
            defenderName: tr(defenderPlayer.name || T("守军", "Defenders")),
            cityName: tr((city && city.name) || T("目标城市", "Target city")),
            round: 0,
            maxRounds: MAX_ROUNDS,
            started: false,
            finished: false,
            attackerWin: null,
            timeout: false,
            defenderWiped: false,
            fortsLost: { walls: false, castle: false, fortress: false },
            forts: {},
            log: [],
            manual: !!(opts && opts.manual),
            isDefense: !!(opts && opts.defense),
            item: null
        };
        ["walls", "castle", "fortress"].forEach(function (k) {
            var has = safeBool(function () { return ds.hasBuilding(city, k); });
            var maxHp = k === "walls" ? 100 : k === "castle" ? 160 : 230;
            battle.forts[k] = { done: has, hp: has ? maxHp : 0, max: maxHp };
        });
        var atkArmy = buildArmy(attackerTroops, attackerPlayer, conf);
        var defArmy = buildArmy(defenderTroops, defenderPlayer, conf);
        battle.atkArmy = atkArmy;
        battle.defArmy = defArmy;
        battle.atk = makeSide(battle, atkArmy, true, attackerOwnerId, "line");
        battle.def = makeSide(battle, defArmy, false, defenderId, "line");
        return battle;
    }

    /* ---------- 工事 ---------- */
    function fortOrder() { return ["walls", "castle", "fortress"]; }

    function countForts(battle) {
        var n = 0;
        fortOrder().forEach(function (k) { if (battle.forts[k] && battle.forts[k].done) n++; });
        return n;
    }

    function fortLabel(k) {
        return k === "walls" ? T("城墙", "Walls") : k === "castle" ? T("城堡", "Castle") : T("要塞", "Fortress");
    }

    function damageForts(battle, damage) {
        if (!(damage > 0)) return { applied: 0, destroyed: [] };
        var rem = damage, applied = 0, destroyed = [];
        fortOrder().forEach(function (k) {
            var f = battle.forts[k];
            if (!f || !f.done || rem <= 0) return;
            var d = Math.min(rem, f.hp);
            f.hp -= d;
            rem -= d;
            applied += d;
            if (f.hp <= 0.001) {
                f.hp = 0;
                f.done = false;
                battle.fortsLost[k] = true;
                destroyed.push(k);
                try {
                    if (battle.city && battle.city.buildings && battle.city.buildings[k]) {
                        battle.city.buildings[k].done = false;
                        battle.city.buildings[k].progress = 0;
                    }
                } catch (e) { /* ignore */ }
                battle.def.morale = clamp(battle.def.morale - 8, 0, 100);
                battle.atk.morale = clamp(battle.atk.morale + 4, 0, 100);
            }
        });
        if (destroyed.length) {
            addLog(battle, "fort", T("攻城：", "Siege: ") + destroyed.map(fortLabel).join(T("、", ", ")) + T("被摧毁！守军士气 -", " destroyed! Defender morale -") + (destroyed.length * 8));
        }
        return { applied: applied, destroyed: destroyed };
    }

    /* ---------- 倍率 ---------- */
    function defenderGlobalMult(battle) {
        var m = safeNum(function () { return battle.ds.getPlayerRatio(battle.city.ownerid, "defense"); }, 1);
        try {
            if (battle.city.ownerid === 1 && battle.ds.hasPolicy("code_of_honor", battle.attackerOwnerId)) m *= 1.15;
        } catch (e) { /* ignore */ }
        return m || 1;
    }

    function attackerGlobalMult(battle) {
        return safeNum(function () { return battle.ds.attackMult(battle.attackerOwnerId); }, 1) || 1;
    }

    function attackerSiegeBonus(battle) {
        try {
            if (battle.ds.hasPolicy("discipline", battle.attackerOwnerId)) return 1.2;
        } catch (e) { /* ignore */ }
        return 1;
    }

    function combinedArms(side) {
        var arms = 0;
        if (roleCount(side, "melee") > 0.2) arms++;
        if (roleCount(side, "mounted") > 0.2) arms++;
        if (roleCount(side, "ranged") + roleCount(side, "siege") > 0.2) arms++;
        return arms >= 2 ? 1.08 : 1;
    }

    function outgoingMods(battle, side) {
        var f = selectedFormation(side);
        var t = TACTICS[side.tactic] || TACTICS.hold;
        var base = side.isAttacker ? attackerGlobalMult(battle) : defenderGlobalMult(battle);
        base *= combinedArms(side);
        if (side.governor) base *= 1.04;
        var out = {};
        ROLES.forEach(function (r) {
            var m = base;
            if (f.atk && f.atk[r]) m *= f.atk[r];
            if (t.atk && t.atk[r]) m *= t.atk[r];
            if (r === "siege" && side.isAttacker) m *= attackerSiegeBonus(battle);
            out[r] = m;
        });
        return out;
    }

    function takenMods(battle, side) {
        var f = selectedFormation(side);
        var t = TACTICS[side.tactic] || TACTICS.hold;
        return (f.taken || 1) * (t.taken || 1);
    }

    function cityMitigation(battle) {
        var def = safeNum(function () { return battle.ds.defense(battle.city); }, 1);
        var infl = 0;
        try {
            if (battle.city && battle.city.id !== -1) {
                infl = battle.ds.influenceEffectFromPlayer(battle.city, playerOf(battle.ds, battle.attackerOwnerId)) || 0;
            }
        } catch (e) { infl = 0; }
        def *= Math.max(0.1, 1 - infl);
        return 1 / (1 + 0.22 * Math.max(0, def));
    }

    function focusBonus(focus, targetSide) {
        if (focus === "ranged") {
            if (roleCount(targetSide, "ranged") + roleCount(targetSide, "siege") > 0.15) return 1.15;
        } else if (focus === "mounted") {
            if (roleCount(targetSide, "mounted") > 0.15) return 1.2;
        }
        return 1;
    }

    function orderFor(focus, phase) {
        if (focus === "ranged") return ["ranged", "siege", "melee", "mounted"];
        if (focus === "mounted") return ["mounted", "melee", "ranged", "siege"];
        if (phase === "flank") return ["ranged", "siege", "melee", "mounted"];
        return ["melee", "mounted", "ranged", "siege"];
    }

    function pikeScreen(enemySide, ownMounted) {
        var p = enemySide.counts.pikeman || 0;
        if (p <= 0.05 || ownMounted <= 0.05) return 1;
        var share = p / (p + ownMounted * 1.1);
        return 1 - Math.min(0.62, share * 0.95);
    }

    function pikeCounterPower(side, out) {
        var p = side.counts.pikeman || 0;
        if (p <= 0.05) return 0;
        var st = side.stats.pikeman;
        if (!st) return 0;
        return p * (st.atk + st.def * 0.6) * (out.melee || 1);
    }

    function sideDefenseScore(side) {
        var s = 0;
        for (var id in side.counts) {
            if (!Object.prototype.hasOwnProperty.call(side.counts, id)) continue;
            var st = side.stats[id];
            if (st && side.counts[id] > 0) s += side.counts[id] * (Math.max(0, st.def) + 2);
        }
        return Math.max(1, s);
    }

    function sideHp(side) {
        var h = 0;
        for (var id in side.counts) {
            if (!Object.prototype.hasOwnProperty.call(side.counts, id)) continue;
            var st = side.stats[id];
            if (st && side.counts[id] > 0) h += side.counts[id] * st.hp;
        }
        return h;
    }

    function strike(targetSide, rawPower, factor, maxLoss, order, takenMod) {
        if (!(rawPower > 0.005)) return 0;
        var ratio = 10 * rawPower / sideDefenseScore(targetSide);
        var frac = factor * (Math.log(ratio) / Math.LN10 + 0.2);
        frac = clamp(frac, 0.01, maxLoss) * clamp(takenMod === undefined ? 1 : takenMod, 0.2, 2);
        return applyDamageToSide(targetSide, frac * sideHp(targetSide), order);
    }

    function roleMetrics(side, role) {
        var ids = [], pool = 0, score = 0;
        for (var id in side.counts) {
            if (!Object.prototype.hasOwnProperty.call(side.counts, id)) continue;
            var st = side.stats[id];
            if (st && st.role === role && side.counts[id] > 0) {
                ids.push(id);
                pool += side.counts[id] * st.hp;
                score += side.counts[id] * (Math.max(0, st.def) + 2);
            }
        }
        return { ids: ids, pool: pool, score: score };
    }

    function strikeRole(targetSide, role, rawPower, factor, maxLoss, takenMod) {
        if (!(rawPower > 0.005)) return 0;
        var m = roleMetrics(targetSide, role);
        if (m.pool <= 0.001) return 0;
        var ratio = 10 * rawPower / Math.max(1, m.score);
        var frac = factor * (Math.log(ratio) / Math.LN10 + 0.2);
        frac = clamp(frac, 0.01, maxLoss) * clamp(takenMod === undefined ? 1 : takenMod, 0.2, 2);
        return applyDamageToRole(targetSide, role, frac * m.pool);
    }

    /* ---------- 伤害分配 ---------- */
    function applyDamageToRole(side, role, damage) {
        if (!(damage > 0)) return 0;
        var ids = [], pool = 0;
        for (var id in side.counts) {
            if (!Object.prototype.hasOwnProperty.call(side.counts, id)) continue;
            var st = side.stats[id];
            if (st && st.role === role && side.counts[id] > 0) {
                ids.push(id);
                pool += side.counts[id] * st.hp;
            }
        }
        if (!pool || !ids.length) return 0;
        var d = Math.min(damage, pool);
        var frac = d / pool;
        var lost = 0;
        ids.forEach(function (id) {
            var before = side.counts[id];
            var after = before * (1 - frac);
            if (after < 0.001) after = 0;
            side.counts[id] = after;
            lost += before - after;
        });
        return lost;
    }

    function applyDamageToSide(side, damage, order) {
        if (!(damage > 0)) return 0;
        var remaining = damage, lost = 0;
        for (var i = 0; i < order.length && remaining > 0.001; i++) {
            var role = order[i];
            var ids = [], pool = 0;
            for (var id in side.counts) {
                if (!Object.prototype.hasOwnProperty.call(side.counts, id)) continue;
                var st = side.stats[id];
                if (st && st.role === role && side.counts[id] > 0) {
                    ids.push(id);
                    pool += side.counts[id] * st.hp;
                }
            }
            if (!pool || !ids.length) continue;
            var d = Math.min(remaining, pool);
            var frac = d / pool;
            ids.forEach(function (id) {
                var before = side.counts[id];
                var after = before * (1 - frac);
                if (after < 0.001) after = 0;
                side.counts[id] = after;
                lost += before - after;
            });
            remaining -= d;
        }
        return lost;
    }

    /* ---------- 日志 ---------- */
    function addLog(battle, kind, text) {
        battle.log.push({ round: battle.round || 0, kind: kind || "sys", text: text });
    }

    /* ---------- 自动策略 ---------- */
    function formationFor(battle, side) {
        var t = side.startRoles || { melee: 0, mounted: 0, ranged: 0, siege: 0, all: 1 };
        var total = Math.max(1, t.all);
        var rangedShare = (t.ranged + t.siege) / total;
        var mountedShare = t.mounted / total;
        var forts = countForts(battle);
        if (side.isAttacker) {
            if (forts > 0 && t.siege > 0.5 && rangedShare >= 0.28) return "echelon";
            if (rangedShare >= 0.38) return "echelon";
            if (mountedShare >= 0.32) return "wedge";
            return "line";
        }
        if (mountedShare >= 0.35) return "wedge";
        if (rangedShare >= 0.35) return "echelon";
        return "line";
    }

    function tacticAvailable(tactic, side, battle) {
        if (!TACTICS[tactic]) return false;
        if (tactic === "volley") return roleCount(side, "ranged") > 0.12;
        if (tactic === "flank") return roleCount(side, "mounted") > 0.12;
        if (tactic === "siege") return roleCount(side, "siege") > 0.12 && countForts(battle) > 0;
        if (tactic === "reserve") return !side.reserveUsed;
        return true;
    }

    function roughPower(side) {
        var p = 0;
        for (var id in side.counts) {
            if (!Object.prototype.hasOwnProperty.call(side.counts, id)) continue;
            var st = side.stats[id];
            if (!st) continue;
            p += (side.counts[id] || 0) * (st.atk + st.def * 0.45);
        }
        return p;
    }

    function chooseAutoOrders(battle, side) {
        var enemy = side.isAttacker ? battle.def : battle.atk;
        var total = Math.max(1, totalCombat(side));
        var eTotal = Math.max(1, totalCombat(enemy));
        var forts = countForts(battle);
        var hasR = roleCount(side, "ranged") > 0.12;
        var hasM = roleCount(side, "mounted") > 0.12;
        var hasS = roleCount(side, "siege") > 0.12;
        var eR = roleCount(enemy, "ranged") / eTotal;
        var eS = roleCount(enemy, "siege") / eTotal;
        var eM = roleCount(enemy, "mounted") / eTotal;
        var eBack = eR + eS;
        var ePike = enemy.counts.pikeman || 0;
        var ownPower = roughPower(side), enemyPower = roughPower(enemy);

        var sc = { assault: 1.0, hold: 0.5, volley: 0, flank: 0, siege: 0, reserve: 0 };
        if (!side.reserveUsed && side.morale <= 42) sc.reserve = 8;
        else if (!side.reserveUsed && side.morale <= 58 && ownPower < enemyPower * 0.75) sc.reserve = 2.6;

        if (hasR) sc.volley = 1.0 + eBack * 2.2 + (side.isAttacker ? 0.3 : 0.2);
        if (hasM) {
            sc.flank = 0.8 + eBack * 2.4 - (ePike > 0.15 ? Math.min(1.5, ePike / Math.max(1, total) * 2.0) : 0);
            if (sc.flank < 0.25) sc.flank = 0.25;
        }
        if (hasS && forts > 0) sc.siege = 2.0 + forts * 0.45;
        if (side.isAttacker) {
            if (forts === 0) sc.siege = 0;
            if (ownPower > enemyPower * 1.25) sc.assault += 1.15;
            else if (ownPower < enemyPower * 0.8) { sc.hold += 1.25; sc.assault -= 0.2; }
            if (forts > 0 && !hasS) { sc.assault += 0.35; }
        } else {
            if (forts > 0) { sc.hold += 1.35; if (hasR) sc.volley += 1.0; }
            else {
                sc.assault += 0.75;
                if (hasR) sc.volley += 0.8;
                if (hasM && eBack > 0.25) sc.flank += 0.7;
            }
            if (side.morale < 46) sc.hold += 1.2;
        }
        if (side.morale > 82 && ownPower > enemyPower * 1.3) sc.assault += 0.5;

        var bestTactic = "assault", bestScore = -1;
        for (var t in sc) {
            if (!Object.prototype.hasOwnProperty.call(sc, t)) continue;
            if (sc[t] > bestScore && tacticAvailable(t, side, battle)) {
                bestScore = sc[t];
                bestTactic = t;
            }
        }
        if (!tacticAvailable(bestTactic, side, battle)) bestTactic = "assault";

        var fsc = { balanced: 1.0, ranged: 0, mounted: 0, command: 0 };
        if (eBack > 0.22) fsc.ranged = 1.0 + eBack * 1.8;
        if (eM > 0.20) fsc.mounted = 0.9 + eM * 1.6 + (side.counts.pikeman > 0.2 ? 0.8 : 0);
        if (enemy.governor) {
            if (side.isAttacker) {
                fsc.command = 1.08 + (eBack > 0.3 ? 0.22 : 0);
            } else {
                fsc.command = 0.82 + (side.morale <= 38 ? 0.34 : 0) + (enemy.morale <= 32 ? 0.24 : 0);
            }
            if ((side.commandProgress || 0) > 0) fsc.command += 0.9;
        }
        /* 自动委任时，进攻方会主动保护己方总督免受斩首 */
        if (side.isAttacker && side.governor && enemy.focus === "command" && (enemy.commandProgress || 0) > 0) {
            sc.hold = Math.max(sc.hold, 4);
        }
        var bestFocus = "balanced", bestF = -1;
        for (var f in fsc) {
            if (!Object.prototype.hasOwnProperty.call(fsc, f)) continue;
            if (fsc[f] > bestF) { bestF = fsc[f]; bestFocus = f; }
        }
        return { tactic: bestTactic, focus: bestFocus };
    }

    /* ---------- 回合结算 ---------- */
    function finishBattle(battle, attackerWin, reason) {
        if (battle.finished) return;
        battle.finished = true;
        battle.attackerWin = !!attackerWin;
        battle.endReason = reason || (attackerWin ? "attacker" : "defender");
        if (reason === "timeout") battle.timeout = true;
    }

    function routDefender(battle) {
        addLog(battle, "crit", T("守军士气崩溃、全线溃败！", "Defender morale collapses and the line breaks!"));
        battle.defenderWiped = true;
        Object.keys(battle.def.counts).forEach(function (id) { battle.def.counts[id] = 0; });
        finishBattle(battle, true, "defender_rout");
    }

    function routAttacker(battle) {
        addLog(battle, "crit", T("我军士气崩溃，残部溃退！", "Our army's morale collapses; the remnants retreat!"));
        var factor = 0.72;
        Object.keys(battle.atk.counts).forEach(function (id) { battle.atk.counts[id] = (battle.atk.counts[id] || 0) * factor; });
        finishBattle(battle, false, "attacker_rout");
    }

    function checkElimination(battle) {
        if (battle.finished) return true;
        var a = totalCombat(battle.atk), d = totalCombat(battle.def);
        if (a <= 0.3 && d <= 0.3) {
            addLog(battle, "crit", T("双方全军覆没……", "Both armies are annihilated..."));
            battle.defenderWiped = true;
            finishBattle(battle, false, "mutual");
            return true;
        }
        if (d <= 0.3) {
            addLog(battle, "crit", T("守军已被全歼！", "Defenders wiped out!"));
            battle.defenderWiped = true;
            finishBattle(battle, true, "defender_eliminated");
            return true;
        }
        if (a <= 0.3) {
            addLog(battle, "crit", T("我军全军覆没……", "Our army is annihilated..."));
            Object.keys(battle.atk.counts).forEach(function (id) { battle.atk.counts[id] = 0; });
            finishBattle(battle, false, "attacker_eliminated");
            return true;
        }
        return false;
    }

    function resolveRound(battle) {
        if (battle.finished) return;
        var a = battle.atk, d = battle.def;
        battle.started = true;
        battle.round++;

        // 未指定或不可用则自动补全
        if (!a.tactic || !tacticAvailable(a.tactic, a, battle)) {
            var ao = chooseAutoOrders(battle, a);
            a.tactic = ao.tactic;
            if (!a.focus) a.focus = ao.focus;
        }
        if (!d.tactic || !tacticAvailable(d.tactic, d, battle)) {
            var doo = chooseAutoOrders(battle, d);
            d.tactic = doo.tactic;
            if (!d.focus) d.focus = doo.focus;
        }
        if (!a.focus) a.focus = "balanced";
        if (!d.focus) d.focus = "balanced";

        ["atk", "def"].forEach(function (key) {
            var side = battle[key];
            if (side.tactic === "reserve" && !side.reserveUsed) {
                side.reserveUsed = true;
                side.morale = clamp(side.morale + 10, 0, 100);
                addLog(battle, side.isAttacker ? "atk" : "def", (side.isAttacker ? T("我军", "Our army") : T("敌军", "Enemy")) + T("投入预备队，士气 +10、攻击 +25%！", " commits reserves: morale +10, attack +25%!"));
            }
        });

        addLog(battle, "round", T("第 ", "Turn ") + battle.round + T(" 回合：", ": ") +
            T("我军【", "Our army [") + TACTICS[a.tactic].name + T("】优先", "] focuses ") + FOCUS[a.focus].name +
            T(" ｜ 敌军【", " | Enemy [") + TACTICS[d.tactic].name + T("】优先", "] focuses ") + FOCUS[d.focus].name);

        var aBefore = totalCombat(a), dBefore = totalCombat(d);
        var aOut = outgoingMods(battle, a), dOut = outgoingMods(battle, d);
        var aTaken = takenMods(battle, a);
        var dTaken = takenMods(battle, d) * cityMitigation(battle);
        var aFocus = focusBonus(a.focus, d), dFocus = focusBonus(d.focus, a);

        /* 1. 攻城阶段 */
        var forts = countForts(battle);
        if (!battle.finished && forts > 0 && roleCount(a, "siege") > 0.05) {
            var siegePower = rawRole(a, "siege") * aOut.siege;
            var sdmg = siegePower * K.siege;
            damageForts(battle, sdmg);
            // 守军远程反击攻城器械
            if (roleCount(d, "ranged") > 0.05) {
                var counterPower = rawRole(d, "ranged") * dOut.ranged;
                var counterMod = aTaken * (a.tactic === "siege" ? 0.5 : 1);
                var lostSiege = strikeRole(a, "siege", counterPower, K.siegeCounter, K.siegeCounterMax, counterMod);
                if (lostSiege > 0.05) addLog(battle, "def", T("守军远程反击，我军攻城器械损失 ", "Defender ranged counterattack: our siege engines lost ") + fmtCount(lostSiege) + T("。", "."));
            }
            // 更新工事后，若工事尽毁，重算减伤对后续阶段使用
            dTaken = takenMods(battle, d) * cityMitigation(battle);
            if (checkElimination(battle)) { finalizeRoundMorale(battle, aBefore, dBefore); return; }
        }

        /* 2. 远程阶段 */
        if (!battle.finished) {
            var aR = rawRole(a, "ranged") * aOut.ranged;
            var dR = rawRole(d, "ranged") * dOut.ranged;
            if (countForts(battle) === 0) {
                aR += rawRole(a, "siege") * aOut.siege * 0.45;
            }
            dR += rawRole(d, "siege") * dOut.siege * 0.45;
            var dmgD = aR * aFocus;
            var dmgA = dR * dFocus;
            var lostD = 0, lostA = 0;
            if (dmgD > 0.01) lostD = strike(d, dmgD, K.ranged, K.rangedMax, orderFor(a.focus, "ranged"), dTaken);
            if (dmgA > 0.01) lostA = strike(a, dmgA, K.ranged, K.rangedMax, orderFor(d.focus, "ranged"), aTaken);
            if (lostA + lostD > 0.05) {
                addLog(battle, "ranged", T("远程齐射：我军损失 ", "Ranged volley: our losses ") + fmtCount(lostA) + T("，敌军损失 ", ", enemy losses ") + fmtCount(lostD) + T("。", "."));
            }
            if (checkElimination(battle)) { finalizeRoundMorale(battle, aBefore, dBefore); return; }
        }

        /* 3. 骑兵包抄阶段 */
        if (!battle.finished) {
            var aM = rawRole(a, "mounted") * aOut.mounted;
            var dM = rawRole(d, "mounted") * dOut.mounted;
            if (aM > 0.05 || dM > 0.05) {
                var pikeCounterD = pikeCounterPower(d, dOut);
                var pikeCounterA = pikeCounterPower(a, aOut);
                var fDmgD = 0, fDmgA = 0;
                if (aM > 0.05) {
                    fDmgD = aM * aFocus * pikeScreen(d, roleCount(a, "mounted"));
                }
                if (dM > 0.05) {
                    fDmgA = dM * dFocus * pikeScreen(a, roleCount(d, "mounted"));
                }
                var fLostD = 0, fLostA = 0;
                if (fDmgD > 0.01) fLostD += strike(d, fDmgD, K.flank, K.flankMax, orderFor(a.focus, "flank"), dTaken);
                if (fDmgA > 0.01) fLostA += strike(a, fDmgA, K.flank, K.flankMax, orderFor(d.focus, "flank"), aTaken);
                // 长矛兵反击骑兵
                var pLostA = 0, pLostD = 0;
                if (pikeCounterD > 0.01) pLostA = strikeRole(a, "mounted", pikeCounterD, K.pikeCounter, K.pikeCounterMax, aTaken);
                if (pikeCounterA > 0.01) pLostD = strikeRole(d, "mounted", pikeCounterA, K.pikeCounter, K.pikeCounterMax, dTaken);
                if (fLostA + fLostD + pLostA + pLostD > 0.05) {
                    var msg = T("骑兵包抄：我军损失 ", "Cavalry flank: our losses ") + fmtCount(fLostA + pLostA) + T("，敌军损失 ", ", enemy losses ") + fmtCount(fLostD + pLostD) + T("。", ".");
                    if (pLostA > 0.05) msg += T(" 敌方长矛兵反击，我军骑兵损失 ", " Enemy pikemen counterattack: our cavalry lost ") + fmtCount(pLostA) + T("。", ".");
                    if (pLostD > 0.05) msg += T(" 我方长矛兵反击，敌军骑兵损失 ", " Our pikemen counterattack: enemy cavalry lost ") + fmtCount(pLostD) + T("。", ".");
                    addLog(battle, "flank", msg);
                }
                if (checkElimination(battle)) { finalizeRoundMorale(battle, aBefore, dBefore); return; }
            }
        }

        /* 4. 近战阶段 */
        if (!battle.finished) {
            var aMelee = rawRole(a, "melee") * aOut.melee +
                rawRole(a, "mounted") * aOut.mounted * 0.65 +
                rawRole(a, "ranged") * aOut.ranged * 0.35 +
                rawRole(a, "siege") * aOut.siege * 0.10;
            var dMelee = rawRole(d, "melee") * dOut.melee +
                rawRole(d, "mounted") * dOut.mounted * 0.65 +
                rawRole(d, "ranged") * dOut.ranged * 0.35 +
                rawRole(d, "siege") * dOut.siege * 0.10;
            var mDmgD = aMelee * aFocus;
            var mDmgA = dMelee * dFocus;
            var mLostD = 0, mLostA = 0;
            if (mDmgD > 0.01) mLostD = strike(d, mDmgD, K.melee, K.meleeMax, orderFor(a.focus, "melee"), dTaken);
            if (mDmgA > 0.01) mLostA = strike(a, mDmgA, K.melee, K.meleeMax, orderFor(d.focus, "melee"), aTaken);
            if (mLostA + mLostD > 0.05) {
                addLog(battle, "melee", T("近战决战：我军损失 ", "Melee clash: our losses ") + fmtCount(mLostA) + T("，敌军损失 ", ", enemy losses ") + fmtCount(mLostD) + T("。", "."));
            }
            if (checkElimination(battle)) { finalizeRoundMorale(battle, aBefore, dBefore); return; }
        }

        /* 5. 斩首指挥 */
        if (!battle.finished) {
            ["atk", "def"].forEach(function (key) {
                var side = battle[key];
                var enemy = side.isAttacker ? battle.def : battle.atk;
                if (side.focus !== "command" || !enemy.governor) return;
                var sideName = side.isAttacker ? T("我军", "Our army") : T("敌军", "Enemy");
                var enemyName = enemy.isAttacker ? T("我军", "Our army") : T("敌军", "Enemy");
                if (enemy.tactic === "hold") {
                    if (side.commandProgress > 0) side.commandProgress = Math.max(0, side.commandProgress - 1);
                    addLog(battle, "info", enemyName + T("结阵固守，保护总督，敌军斩首进度受阻。", "Holds formation to protect the governor; enemy decapitation progress hindered."));
                    return;
                }
                side.commandProgress = (side.commandProgress || 0) + 1;
                var need = commandNeed(enemy);
                if (side.commandProgress >= need) {
                    enemy.governor = false;
                    enemy.killedGovernor = true;
                    if (enemy.support) delete enemy.support.governor;
                    enemy.morale = clamp(enemy.morale - 14, 0, 100);
                    var extra = enemy.isAttacker ? T("，且无法占领城市", ", and cannot capture the city") : T("，失去指挥加成", ", loses command bonus");
                    addLog(battle, "crit", enemyName + T("总督被斩首！士气 -14", "Governor assassinated! Morale -14") + extra + T("。", "."));
                } else {
                    addLog(battle, "info", sideName + T("斩首进度 ", "Decapitation progress ") + side.commandProgress + "/" + need + T("。", "."));
                }
            });
        }

        /* 6. 士气与胜负 */
        finalizeRoundMorale(battle, aBefore, dBefore);
    }

    function finalizeRoundMorale(battle, aBefore, dBefore) {
        if (battle.round <= 0) return;
        var a = battle.atk, d = battle.def;
        if (battle.finished) return;
        var aAfter = totalCombat(a), dAfter = totalCombat(d);
        var lostA = Math.max(0, aBefore - aAfter);
        var lostD = Math.max(0, dBefore - dAfter);
        var aStart = Math.max(1, a.startTotal);
        var dStart = Math.max(1, d.startTotal);
        var dMoraleMult = (d.focus === "command" ? 1.3 : 1) * (d.tactic === "volley" ? 1.25 : 1);
        var aMoraleMult = (a.focus === "command" ? 1.3 : 1) * (a.tactic === "volley" ? 1.25 : 1);
        if (lostA > 0.01) {
            var rA = lostA / aStart;
            a.morale = clamp(a.morale - (rA * 70 + (rA > 0.18 ? 8 : 0)) * dMoraleMult, 0, 100);
        }
        if (lostD > 0.01) {
            var rD = lostD / dStart;
            d.morale = clamp(d.morale - (rD * 70 + (rD > 0.18 ? 8 : 0)) * aMoraleMult, 0, 100);
        }
        if (a.tactic === "hold" && aAfter > 0.3) a.morale = clamp(a.morale + 4, 0, 100);
        if (d.tactic === "hold" && dAfter > 0.3) d.morale = clamp(d.morale + 4, 0, 100);

        if (a.morale <= 35 && a.morale > 20) addLog(battle, "warn", T("我军士气低落（", "Our morale is low (") + Math.round(a.morale) + T("），接近崩溃边缘！", "), on the verge of collapse!"));
        if (d.morale <= 35 && d.morale > 20) addLog(battle, "warn", T("敌军士气动摇（", "Enemy morale wavers (") + Math.round(d.morale) + T("），接近崩溃边缘！", "), on the verge of collapse!"));

        if (totalCombat(d) <= 0.35) {
            addLog(battle, "crit", T("守军已被全歼！", "Defenders wiped out!"));
            battle.defenderWiped = true;
            finishBattle(battle, true, "defender_eliminated");
            return;
        }
        if (totalCombat(a) <= 0.35) {
            addLog(battle, "crit", T("我军全军覆没……", "Our army is annihilated..."));
            Object.keys(a.counts).forEach(function (id) { a.counts[id] = 0; });
            finishBattle(battle, false, "attacker_eliminated");
            return;
        }
        var aRatio = aAfter / Math.max(1, a.startTotal);
        var dRatio = dAfter / Math.max(1, d.startTotal);
        if (aRatio <= ROUT_RATIO || dRatio <= ROUT_RATIO) {
            if (aRatio <= ROUT_RATIO && dRatio <= ROUT_RATIO) {
                if (aRatio < dRatio) routAttacker(battle); else routDefender(battle);
            } else if (dRatio <= ROUT_RATIO) {
                routDefender(battle);
            } else {
                routAttacker(battle);
            }
            return;
        }
        if (a.morale <= 20 || d.morale <= 20) {
            if (a.morale <= 20 && d.morale <= 20) {
                if (a.morale < d.morale) routAttacker(battle); else routDefender(battle);
            } else if (a.morale <= 20) routAttacker(battle);
            else routDefender(battle);
            return;
        }
        if (battle.round >= battle.maxRounds) {
            addLog(battle, "crit", T("围攻超时，我军粮尽撤军。", "Siege timed out; our army runs out of supplies and withdraws."));
            finishBattle(battle, false, "timeout");
        }
    }

    /* ---------- 结果 ---------- */
    function roundArmy(side, preserveSupport, keepRatio) {
        var out = {};
        Object.keys(side.counts).forEach(function (id) {
            var n = (side.counts[id] || 0) * (keepRatio === undefined ? 1 : keepRatio);
            if (n <= 0.2) return;
            var r = Math[keepRatio !== undefined ? "floor" : "round"](n);
            if (r < 1 && n >= 0.45) r = 1;
            if (r > 0) out[id] = r;
        });
        if (preserveSupport) {
            Object.keys(side.support).forEach(function (id) {
                var n = Math.round(Number(side.support[id]) || 0);
                if (n > 0) out[id] = (out[id] || 0) + n;
            });
        }
        return out;
    }

    function zeroArmy(side) {
        var out = {};
        Object.keys(side.startCounts || {}).forEach(function (id) { out[id] = 0; });
        Object.keys(side.startSupport || {}).forEach(function (id) { out[id] = 0; });
        return out;
    }

    function fillZeroKeys(out, side) {
        Object.keys(side.startCounts || {}).forEach(function (id) {
            if (out[id] === undefined) out[id] = 0;
        });
        Object.keys(side.startSupport || {}).forEach(function (id) {
            if (out[id] === undefined) out[id] = 0;
        });
        return out;
    }

    function finalizeBattle(battle) {
        var a = battle.atk, d = battle.def;
        var atkWin = !!battle.attackerWin;
        var aCombat = totalCombat(a);
        var dCombat = totalCombat(d);
        var atkPreserve = aCombat > 0.3;
        var defPreserve = !battle.defenderWiped && dCombat > 0.3;
        var atkOut = atkPreserve ? fillZeroKeys(roundArmy(a, true), a) : zeroArmy(a);
        var defOut = defPreserve ? fillZeroKeys(roundArmy(d, true), d) : zeroArmy(d);
        if (atkWin && battle.endReason === "defender_eliminated") {
            defOut = zeroArmy(d);
        }
        var meta = {
            rounds: battle.round,
            winner: atkWin ? "attacker" : "defender",
            reason: battle.endReason || "",
            atkStart: Math.round(battle.atk.startTotal || 0),
            atkEnd: Math.round(aCombat),
            defStart: Math.round(battle.def.startTotal || 0),
            defEnd: Math.round(dCombat),
            fortLost: [],
            governorLost: !!a.killedGovernor,
            enemyGovernorLost: !!d.killedGovernor,
            atkGovStart: !!battle.atkArmy.governor,
            defGovStart: !!battle.defArmy.governor,
            atkGovAlive: (atkOut.governor || 0) > 0,
            defGovAlive: (defOut.governor || 0) > 0,
            timeout: !!battle.timeout
        };
        if (battle.fortsLost.walls) meta.fortLost.push(T("城墙", "Walls"));
        if (battle.fortsLost.castle) meta.fortLost.push(T("城堡", "Castle"));
        if (battle.fortsLost.fortress) meta.fortLost.push(T("要塞", "Fortress"));
        return {
            troops: [atkOut, defOut],
            walls: !!battle.fortsLost.walls,
            castle: !!battle.fortsLost.castle,
            fortress: !!battle.fortsLost.fortress,
            cn3AttackerWin: atkWin,
            cn3Meta: meta,
            cn3Log: battle.isDefense ? battle.log.slice(-18).map(function (l) {
                return { round: l.round, kind: l.kind, text: swapDefenseText(l.text) };
            }) : battle.log.slice(-18)
        };
    }

    function autoResolve(ds, attackerTroops, defenderTroops, city, attackerOwnerId) {
        try {
            var battle = createBattle(ds, attackerTroops, defenderTroops, city, attackerOwnerId, { manual: false });
            setFormation(battle, battle.atk, formationFor(battle, battle.atk));
            setFormation(battle, battle.def, formationFor(battle, battle.def));
            battle.started = true;
            var guard = 0;
            while (!battle.finished && guard < 20) {
                var oa = chooseAutoOrders(battle, battle.atk);
                var od = chooseAutoOrders(battle, battle.def);
                battle.atk.tactic = oa.tactic;
                battle.atk.focus = oa.focus;
                battle.def.tactic = od.tactic;
                battle.def.focus = od.focus;
                resolveRound(battle);
                guard++;
            }
            if (!battle.finished) finishBattle(battle, false, "timeout");
            var res = finalizeBattle(battle);
            res.cn3Log = battle.log.slice(-18);
            return res;
        } catch (e) {
            if (window.console && console.warn) console.warn("[cn3] tactical autoResolve failed", e);
            return null;
        }
    }

    /* ============================================================
       UI 与手动指挥
       ============================================================ */
    var sessionSeq = 0;
    var toastTimer = null;
    var ui = {
        active: null,
        activeSession: null,
        sessions: [],
        mask: null,
        savedPause: false,
        stage: "deploy",
        formation: "line",
        tactic: "assault",
        focus: "balanced",
        mode: getMode()
    };

    function playerSide(battle) {
        return battle && battle.isDefense ? battle.def : battle.atk;
    }
    function enemySide(battle) {
        return battle && battle.isDefense ? battle.atk : battle.def;
    }
    function isPlayerSide(battle, side) {
        return battle && side === playerSide(battle);
    }
    function sideTitle(battle, side) {
        return isPlayerSide(battle, side) ? T("我军", "Our army") : T("敌军", "Enemy");
    }

    function storeActiveSession() {
        var s = ui.activeSession;
        if (!s) return;
        s.stage = ui.stage;
        s.formation = ui.formation;
        s.tactic = ui.tactic;
        s.focus = ui.focus;
        if (ui.active) {
            ui.active.uiFormation = ui.formation;
            ui.active.uiTactic = ui.tactic;
            ui.active.uiFocus = ui.focus;
        }
    }

    function sessionCityName(session) {
        var city = session && session.item && session.item.city;
        return tr((city && city.name) || T("未知城市", "Unknown city"));
    }

    function sessionLabel(session) {
        return (session.isDefense ? T("守卫 ", "Defend ") : T("进攻 ", "Attack ")) + escapeHtml(sessionCityName(session));
    }

    function sessionStatus(session) {
        if (session.stage === "result") return T("结算", "Result");
        if (session === ui.activeSession && session.battle) {
            if (session.stage === "deploy") return T("部署", "Deploy");
            if (session.battle.finished) return T("结算", "Result");
            return T("回合 ", "Round ") + Math.min(session.battle.maxRounds, session.battle.round + 1);
        }
        if (session.battle && session.battle.finished) return T("结算", "Result");
        return T("待命", "Standby");
    }

    function tabsHtml() {
        if (ui.sessions.length <= 1) return "";
        var html = '<div class="cn-tac-tabs" role="tablist">';
        ui.sessions.forEach(function (s) {
            var active = s === ui.activeSession;
            html += '<button type="button" class="cn-tac-tab' + (active ? " is-active" : "") + (s.fresh ? " is-fresh" : "") +
                '" data-tac-tab="' + s.id + '" role="tab" aria-selected="' + (active ? "true" : "false") + '">' +
                '<i class="fas ' + (s.isDefense ? "fa-shield-alt" : "fa-crosshairs") + '" aria-hidden="true"></i>' +
                '<span class="cn-tac-tab-body"><b>' + sessionLabel(s) + '</b><small>' + sessionStatus(s) + '</small></span>' +
                (s.fresh && !active ? '<em class="cn-tac-tab-new">' + T("新", "NEW") + '</em>' : '') +
                '</button>';
        });
        html += '</div>';
        return html;
    }

    function showTacToast(msg) {
        if (!document.body || !msg) return;
        var el = document.querySelector(".cn-tac-toast");
        if (!el) {
            el = document.createElement("div");
            el.className = "cn-tac-toast";
            el.setAttribute("data-cn-no-translate", "1");
            document.body.appendChild(el);
        }
        el.innerHTML = '<i class="fas fa-bell" aria-hidden="true"></i><span>' + escapeHtml(msg) + '</span>';
        el.classList.add("show");
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            el.classList.remove("show");
            setTimeout(function () { if (el && el.parentNode) el.parentNode.removeChild(el); }, 320);
        }, 4200);
    }

    function notifyNewBattle(ds, msg, link) {
        try {
            if (ds && ds.toastService && ds.toastService.info) {
                ds.toastService.info(msg, "", link || "/game/notifications");
            }
        } catch (e) { /* ignore */ }
        showTacToast(msg);
    }

    function activateSession(session) {
        if (!session) return;
        ui.activeSession = session;
        session.fresh = false;
        ui.active = session.battle;
        ui.stage = session.stage || "deploy";
        ui.formation = session.formation || "line";
        ui.tactic = session.tactic || "assault";
        ui.focus = session.focus || "balanced";
        if (ui.active) {
            ui.active.uiFormation = ui.formation;
            ui.active.uiTactic = ui.tactic;
            ui.active.uiFocus = ui.focus;
        }
    }

    function buildSessionBattle(session) {
        var item = session.item;
        var e = item.e;
        var b = createBattle(item.ds, e.troops, item.city.troops || {}, item.city, e.ownerid, { manual: true, defense: !!session.isDefense });
        b.item = item;
        var mine = playerSide(b), foe = enemySide(b);
        setFormation(b, foe, formationFor(b, foe));
        setFormation(b, mine, session.formation || "line");
        b.uiFormation = session.formation || "line";
        b.uiTactic = session.tactic || "assault";
        b.uiFocus = session.focus || "balanced";
        session.battle = b;
        return b;
    }

    function finishAllClosed() {
        closeMask();
        ui.active = null;
        ui.activeSession = null;
        ui.stage = "deploy";
        ui.formation = "line";
        ui.tactic = "assault";
        ui.focus = "balanced";
        var g = window.__cv3;
        if (g && g.data) g.data.pause = ui.savedPause;
    }

    function openSessionOrNext(session) {
        if (!session) { finishAllClosed(); return; }
        try {
            if (!session.battle) buildSessionBattle(session);
            activateSession(session);
            var g = window.__cv3;
            if (g && g.data) g.data.pause = true;
            renderModal();
        } catch (err) {
            if (window.console && console.warn) console.warn("[cn3] open tactical battle failed", err);
            if (session.item && session.item.e) {
                session.item.e.cn3Held = false;
                session.item.e.progress = session.item.e.dist;
            }
            var idx = ui.sessions.indexOf(session);
            if (idx !== -1) ui.sessions.splice(idx, 1);
            openSessionOrNext(ui.sessions[0]);
        }
    }

    function switchSession(id) {
        var target = null;
        for (var i = 0; i < ui.sessions.length; i++) {
            if (ui.sessions[i].id === id) { target = ui.sessions[i]; break; }
        }
        if (!target || target === ui.activeSession) return;
        storeActiveSession();
        if (!target.battle) {
            try {
                buildSessionBattle(target);
            } catch (err) {
                if (window.console && console.warn) console.warn("[cn3] open tactical battle failed", err);
                if (target.item && target.item.e) {
                    target.item.e.cn3Held = false;
                    target.item.e.progress = target.item.e.dist;
                }
                var idx = ui.sessions.indexOf(target);
                if (idx !== -1) ui.sessions.splice(idx, 1);
                renderModal();
                return;
            }
        }
        activateSession(target);
        renderModal();
    }

    function unitName(id, side) {
        var st = side.stats[id];
        return st ? st.name : tr(id);
    }

    function listUnits(side) {
        var rows = [];
        ROLES.forEach(function (role) {
            var ids = [];
            for (var id in side.counts) {
                if (Object.prototype.hasOwnProperty.call(side.counts, id) && side.counts[id] > 0.04 && side.stats[id] && side.stats[id].role === role) {
                    ids.push(id);
                }
            }
            ids.sort(function (a, b) {
                return (side.counts[b] || 0) - (side.counts[a] || 0);
            });
            if (!ids.length) return;
            var html = '<div class="cn-tac-role-group"><div class="cn-tac-role-title"><i class="fas ' + (ROLE_ICON[role] || "fa-circle") + '"></i>' + ROLE_LABEL[role] + '</div>';
            ids.forEach(function (id) {
                html += '<div class="cn-tac-unit"><span>' + unitName(id, side) + '</span><b>' + fmtCount(side.counts[id]) + '</b></div>';
            });
            html += '</div>';
            rows.push(html);
        });
        return rows.join("") || T('<div class="cn-tac-empty">无作战单位</div>', "<div class=\"cn-tac-empty\">No combat units</div>");
    }

    function roleSummary(side) {
        var parts = [];
        ROLES.forEach(function (r) {
            var n = roleCount(side, r);
            if (n > 0.05) parts.push('<span class="cn-tac-chip"><i class="fas ' + ROLE_ICON[r] + '"></i>' + ROLE_LABEL[r] + " " + fmtCount(n) + '</span>');
        });
        return parts.join("") || T('<span class="cn-tac-chip">无</span>', "<span class=\"cn-tac-chip\">None</span>");
    }

    function moraleHtml(side, label, cls) {
        var m = clamp(side.morale, 0, 100);
        var level = m > 60 ? "high" : m > 35 ? "mid" : "low";
        return '<div class="cn-tac-morale ' + cls + '" data-level="' + level + '">' +
            '<div class="cn-tac-morale-top"><span>' + label + '</span><b>' + Math.round(m) + '</b></div>' +
            '<div class="cn-tac-bar"><i style="width:' + m + '%"></i></div></div>';
    }

    function fortHtml(battle) {
        var parts = [];
        fortOrder().forEach(function (k) {
            var f = battle.forts[k];
            if (!f || (!f.done && !battle.fortsLost[k] && !f.max)) return;
            var present = f.done || battle.fortsLost[k];
            if (!present) return;
            var cls = f.done ? "is-up" : "is-down";
            var txt = fortLabel(k) + (f.done ? " " + Math.round(f.hp) + "/" + f.max : T(" 已毁", " destroyed"));
            parts.push('<span class="cn-tac-fort ' + cls + '"><i class="fas fa-chess-rook"></i>' + txt + '</span>');
        });
        if (!parts.length) parts.push(T('<span class="cn-tac-fort is-none">无防御工事</span>', "<span class=\"cn-tac-fort is-none\">No fortifications</span>"));
        return parts.join("");
    }

    function advisorTextDefense(battle) {
        var mine = battle.def, enemy = battle.atk;
        var eTot = Math.max(1, totalCombat(enemy));
        var eBack = (roleCount(enemy, "ranged") + roleCount(enemy, "siege")) / eTot;
        var eM = roleCount(enemy, "mounted") / eTot;
        var forts = countForts(battle);
        var enemyNeed = commandNeed(mine);
        var ownNeed = commandNeed(enemy);
        var tips = [];
        if ((enemy.commandProgress || 0) > 0 && mine.governor) {
            tips.push(T("敌军斩首进度 ", "Enemy decapitation progress ") + Math.min(enemyNeed, enemy.commandProgress) + "/" + enemyNeed + T("：使用【固守】可阻挠并击退进度！", ": use Hold to hinder and push back progress!"));
        }
        if (enemy.governor) tips.push(T("敌军总督在阵：连续 ", "Enemy governor present: ") + ownNeed + T(" 回合【斩首指挥】可击杀敌军总督，使其无法占领城市。", " consecutive Decapitation Strike rounds can kill the enemy governor, preventing city capture."));
        if (forts > 0) tips.push(T("我军城防工事尚在：可依托工事防守；敌军攻城器械会逐层破坏工事。", "Our fortifications still stand: use them to defend; enemy siege engines destroy them layer by layer."));
        else tips.push(T("我军已无工事：城市减伤降低，注意守军损耗。", "No fortifications remain: city damage reduction is lower; watch your losses."));
        if (eM > 0.22 && (mine.counts.pikeman || 0) > 0.2) tips.push(T("敌军骑兵较多：长矛兵可结阵反制，建议【反制骑兵】。", "Enemy has many cavalry: pikemen can counter them; consider Counter Cavalry."));
        if (eBack > 0.28) tips.push(T("敌军远程/攻城较多：【固守】可减少伤亡并保护总督。", "Enemy has many ranged/siege units: Hold reduces losses and protects the governor."));
        if (!mine.reserveUsed && mine.morale <= 45) tips.push(T("我军士气低迷：可投入【预备队】扭转局势。", "Our morale is low: use Reserves to turn the tide."));
        var rec = chooseAutoOrders(battle, mine);
        if (!tips.length) {
            tips.push(T("当前建议使用【", "Current advice: use [") + TACTICS[rec.tactic].name + T("】配合【", "] with [") + FOCUS[rec.focus].name + T("】。", "]."));
        } else {
            tips.push(T("军师推荐：【", "Advisor recommends: [") + TACTICS[rec.tactic].name + T("】+【", "] + [") + FOCUS[rec.focus].name + T("】。", "]."));
        }
        return tips.slice(0, 3).join(" ");
    }

    function advisorText(battle) {
        if (battle.isDefense) return advisorTextDefense(battle);
        var a = battle.atk, d = battle.def;
        var enemy = d;
        var eTot = Math.max(1, totalCombat(enemy));
        var eBack = (roleCount(enemy, "ranged") + roleCount(enemy, "siege")) / eTot;
        var eM = roleCount(enemy, "mounted") / eTot;
        var forts = countForts(battle);
        var tips = [];
        var enemyNeed = commandNeed(d);
        var ownNeed = commandNeed(a);
        if (a.killedGovernor) tips.push(T("总督已阵亡：本战无法占领城市，可考虑撤退保存兵力。", "Governor killed: this battle cannot capture the city. Consider retreating to save your troops."));
        else if (!a.governor) tips.push(T("未携带总督：即使击溃守军也无法占领城市。", "No governor: even if the defenders are crushed, the city cannot be captured."));
        if (a.officerAcademy && d.officerAcademy) tips.push(T("双方均拥有军校：初始士气各 +8，互相斩首均需额外 1 回合。", "Both sides have an Officer Academy: +8 starting morale each, and decapitation needs 1 extra round."));
        else if (a.officerAcademy) tips.push(T("我军拥有军校：初始士气 +8，敌方斩首我方总督需额外 1 回合。", "We have an Officer Academy: +8 starting morale, and enemy decapitation needs 1 extra round."));
        else if (d.officerAcademy) tips.push(T("敌军拥有军校：敌方初始士气 +8，我方斩首敌方总督需额外 1 回合。", "Enemy has an Officer Academy: +8 starting morale for them, and our decapitation needs 1 extra round."));
        if ((d.commandProgress || 0) > 0 && a.governor) tips.push(T("敌军斩首进度 ", "Enemy decapitation progress ") + Math.min(ownNeed, d.commandProgress) + "/" + ownNeed + T("：使用【固守】可阻挠并击退进度！", ": use Hold to hinder and push back progress!"));
        if (d.governor) tips.push(T("敌方总督在阵：连续 ", "Enemy governor present: ") + enemyNeed + T(" 回合【斩首指挥】可击杀总督；敌方【固守】会阻挠进度。", " consecutive Decapitation Strike rounds to kill the governor; enemy Hold hinders progress."));
        if (forts > 0 && roleCount(a, "siege") > 0.1) tips.push(T("敌方尚有工事：使用【攻城】可快速拆除城墙/城堡/要塞，并减少守军远程反击。", "Enemy forts remain: use Siege to quickly destroy Walls/Castle/Fortress and halve ranged counterattacks."));
        if (forts > 0 && roleCount(a, "siege") <= 0.1) tips.push(T("敌方有工事而我军无攻城器械：守城减伤较高，建议集中兵力速战或先撤回。", "Enemy has forts but we have no siege engines: city damage reduction is high; focus on a quick fight or retreat."));
        if (eBack > 0.28 && roleCount(a, "mounted") > 0.1) tips.push(T("敌方远程/攻城较多：可用【包抄】配合骑兵切入后排。", "Enemy has many ranged/siege units: use Flank with cavalry to strike the backline."));
        if (eM > 0.22 && (a.counts.pikeman || 0) > 0.2) tips.push(T("敌方骑兵较多：长矛兵可结阵反制，建议【反制骑兵】。", "Enemy has many cavalry: pikemen can form up to counter; consider Counter Cavalry."));
        if (!a.reserveUsed && a.morale <= 45) tips.push(T("我军士气低迷：可投入【预备队】扭转局势。", "Our morale is low: use Reserves to turn the tide."));
        var rec = chooseAutoOrders(battle, a);
        if (!tips.length) {
            tips.push(T("当前建议使用【", "Current advice: use [") + TACTICS[rec.tactic].name + T("】配合【", "] with [") + FOCUS[rec.focus].name + T("】。", "]."));
        } else {
            tips.push(T("军师推荐：【", "Advisor recommends: [") + TACTICS[rec.tactic].name + T("】+【", "] + [") + FOCUS[rec.focus].name + T("】。", "]."));
        }
        return tips.slice(0, 3).join(" ");
    }

    function cityDefInfo(battle) {
        var def = safeNum(function () { return battle.ds.defense(battle.city); }, 1);
        var mit = cityMitigation(battle);
        return T("城防 ", "City defense ") + (Math.round(def * 100) / 100) + T(" · 守军减伤 ", " · defender damage reduction ") + Math.round((1 - mit) * 100) + "%";
    }

    function combatLosses(battle) {
        return {
            atk: Math.max(0, battle.atk.startTotal - totalCombat(battle.atk)),
            def: Math.max(0, battle.def.startTotal - totalCombat(battle.def))
        };
    }

    function renderDeploy(battle) {
        var a = battle.atk, d = battle.def;
        var def = !!battle.isDefense;
        var foe = enemySide(battle);
        var formHtml = "";
        ["line", "wedge", "echelon"].forEach(function (id) {
            var f = FORMATIONS[id];
            var active = battle.uiFormation === id;
            formHtml += '<button type="button" class="cn-tac-form' + (active ? " is-active" : "") + '" data-tac-form="' + id + '">' +
                '<i class="fas ' + f.icon + '"></i><b>' + f.name + '</b><span>' + f.desc + '</span></button>';
        });
        var atkFoot = a.governor
            ? (def
                ? T('<span class="cn-tac-warn"><i class="fas fa-chess-king"></i>敌军总督随军：城破可占领城市</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-chess-king\"></i>Enemy governor present: can capture the city if defenses fall</span>")
                : T('<span class="cn-tac-ok"><i class="fas fa-chess-king"></i>总督随军：可占领城市</span>', "<span class=\"cn-tac-ok\"><i class=\"fas fa-chess-king\"></i>Governor present: can capture the city</span>"))
            : (def
                ? T('<span class="cn-tac-ok"><i class="fas fa-exclamation-triangle"></i>敌军未携带总督：无法占领城市</span>', "<span class=\"cn-tac-ok\"><i class=\"fas fa-exclamation-triangle\"></i>No enemy governor: cannot capture the city</span>")
                : T('<span class="cn-tac-warn"><i class="fas fa-exclamation-triangle"></i>未携带总督：无法占领城市</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-exclamation-triangle\"></i>No governor: cannot capture city</span>"));
        var defFoot = d.governor
            ? (def
                ? T('<span class="cn-tac-ok"><i class="fas fa-chess-king"></i>总督在阵：可组织防守</span>', "<span class=\"cn-tac-ok\"><i class=\"fas fa-chess-king\"></i>Governor present: organizes the defense</span>")
                : T('<span class="cn-tac-warn"><i class="fas fa-skull"></i>敌方总督在阵</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-skull\"></i>Enemy governor present</span>"))
            : (def
                ? T('<span class="cn-tac-warn"><i class="fas fa-skull"></i>我方无总督：失去指挥加成</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-skull\"></i>No governor: loses command bonus</span>")
                : T('<span class="cn-tac-muted">敌方无总督</span>', "<span class=\"cn-tac-muted\">Enemy has no governor</span>"));
        return '' +
            '<div class="cn-tac-intel-grid">' +
            '<section class="cn-tac-side-panel cn-tac-atk-panel">' +
            '<div class="cn-tac-panel-title"><i class="fas fa-flag"></i><span>' + T("进攻方 · ", "Attacker · ") + battle.attackerName + '</span><small>' + sideTitle(battle, a) + '</small></div>' +
            '<div class="cn-tac-role-summary">' + roleSummary(a) + '</div>' +
            '<div class="cn-tac-units">' + listUnits(a) + '</div>' +
            '<div class="cn-tac-side-foot">' + atkFoot +
            (a.officerAcademy ? T('<span class="cn-tac-ok"><i class="fas fa-graduation-cap"></i>军校：初始士气 +8 · 抗斩首 +1 回合</span>', "<span class=\"cn-tac-ok\"><i class=\"fas fa-graduation-cap\"></i>Officer Academy: +8 starting morale · +1 turn vs decapitation</span>") : '') + '</div>' +
            '</section>' +
            '<section class="cn-tac-side-panel cn-tac-def-panel">' +
            '<div class="cn-tac-panel-title"><i class="fas fa-chess-rook"></i><span>' + T("防守方 · ", "Defender · ") + battle.defenderName + ' · ' + battle.cityName + '</span><small>' + sideTitle(battle, d) + '</small></div>' +
            '<div class="cn-tac-role-summary">' + roleSummary(d) + '</div>' +
            '<div class="cn-tac-units">' + listUnits(d) + '</div>' +
            '<div class="cn-tac-side-foot"><div class="cn-tac-forts">' + fortHtml(battle) + '</div>' +
            defFoot +
            (d.officerAcademy ? (def
                ? T('<span class="cn-tac-ok"><i class="fas fa-graduation-cap"></i>我军军校：士气 +8 · 抗斩首 +1 回合</span>', "<span class=\"cn-tac-ok\"><i class=\"fas fa-graduation-cap\"></i>Our Officer Academy: +8 morale · +1 turn vs decapitation</span>")
                : T('<span class="cn-tac-warn"><i class="fas fa-graduation-cap"></i>敌军军校：士气 +8 · 斩首需 +1 回合</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-graduation-cap\"></i>Enemy Officer Academy: +8 morale · decapitation needs +1 turn</span>")) : '') +
            '<span class="cn-tac-muted"><i class="fas fa-chess-board"></i>' + T("敌军阵型：", "Enemy formation: ") + (FORMATIONS[foe.formation] || FORMATIONS.line).name + '</span>' +
            '<span class="cn-tac-muted"><i class="fas fa-chess-rook"></i>' + cityDefInfo(battle) + '</span>' +
            '</div></section></div>' +
            '<div class="cn-tac-advice"><i class="fas fa-lightbulb"></i><span>' + advisorText(battle) + '</span></div>' +
            T('<div class="cn-tac-section-label">选择阵型 <small>FORMATION</small></div>', "<div class=\"cn-tac-section-label\">Choose Formation <small>FORMATION</small></div>") +
            '<div class="cn-tac-forms">' + formHtml + '</div>' +
            '<div class="cn-tac-actions">' +
            (def ? '' : T('<button type="button" class="btn btn-sm btn-outline-dark cn-tac-btn-retreat" data-tac-act="retreat"><i class="fas fa-undo-alt"></i> 撤退</button>', "<button type=\"button\" class=\"btn btn-sm btn-outline-dark cn-tac-btn-retreat\" data-tac-act=\"retreat\"><i class=\"fas fa-undo-alt\"></i> Retreat</button>")) +
            '<span class="cn-tac-spacer"></span>' +
            T('<button type="button" class="btn btn-sm btn-secondary cn-tac-btn-auto" data-tac-act="auto"><i class="fas fa-forward"></i> 自动委任</button>', "<button type=\"button\" class=\"btn btn-sm btn-secondary cn-tac-btn-auto\" data-tac-act=\"auto\"><i class=\"fas fa-forward\"></i> Auto-Resolve</button>") +
            (def
                ? T('<button type="button" class="btn btn-sm btn-primary cn-tac-btn-start" data-tac-act="start"><i class="fas fa-shield-alt"></i> 开始守卫</button>', "<button type=\"button\" class=\"btn btn-sm btn-primary cn-tac-btn-start\" data-tac-act=\"start\"><i class=\"fas fa-shield-alt\"></i> Begin Defense</button>")
                : T('<button type="button" class="btn btn-sm btn-primary cn-tac-btn-start" data-tac-act="start"><i class="fas fa-play"></i> 开始交战</button>', "<button type=\"button\" class=\"btn btn-sm btn-primary cn-tac-btn-start\" data-tac-act=\"start\"><i class=\"fas fa-play\"></i> Begin Battle</button>")) +
            '</div>';
    }

    function renderBattle(battle) {
        var a = battle.atk, d = battle.def;
        var def = !!battle.isDefense;
        var mine = playerSide(battle), enemy = enemySide(battle);
        var rec = chooseAutoOrders(battle, mine);
        var enemyOrd = chooseAutoOrders(battle, enemy);
        var selT = battle.uiTactic || rec.tactic;
        var selF = battle.uiFocus || rec.focus;
        var nextRound = Math.min(battle.maxRounds, battle.round + 1);
        var tacticHtml = "";
        ["assault", "hold", "volley", "flank", "siege", "reserve"].forEach(function (id) {
            var t = TACTICS[id];
            var avail = tacticAvailable(id, mine, battle);
            var active = selT === id;
            var suggested = rec.tactic === id;
            tacticHtml += '<button type="button" class="cn-tac-tactic' + (active ? " is-active" : "") + (suggested ? " is-suggested" : "") + (avail ? "" : " is-disabled") + '" data-tac-tactic="' + id + '"' + (avail ? "" : ' disabled') + ' title="' + t.desc + '">' +
                '<i class="fas ' + t.icon + '"></i><span class="cn-tac-tactic-body"><b>' + t.name + (suggested ? T('<em>推荐</em>', '<em>Suggested</em>') : '') + '</b><small>' + t.desc + '</small></span></button>';
        });
        var focusHtml = "";
        ["balanced", "ranged", "mounted", "command"].forEach(function (id) {
            var f = FOCUS[id];
            var active = selF === id;
            var extra = "";
            if (id === "command" && enemy.governor) {
                var need = commandNeed(enemy);
                var prog = Math.min(need, (mine.commandProgress || 0) + (selF === "command" ? 1 : 0));
                extra = T('<em class="cn-tac-prog">斩首 ', "<em class=\"cn-tac-prog\">Decapitation ") + prog + '/' + need + '</em>';
            }
            focusHtml += '<button type="button" class="cn-tac-focus' + (active ? " is-active" : "") + (rec.focus === id ? " is-suggested" : "") + '" data-tac-focus="' + id + '" title="' + f.desc + '">' +
                '<i class="fas ' + f.icon + '"></i><span>' + f.name + '</span>' + extra + '</button>';
        });
        var logHtml = "";
        battle.log.slice(-24).forEach(function (l) {
            logHtml += '<div class="cn-tac-log-line cn-tac-log-' + l.kind + '">' + displayLogText(l.text, def) + '</div>';
        });
        var aFoot = a.governor
            ? (def
                ? T('<span class="cn-tac-warn"><i class="fas fa-chess-king"></i>敌军总督在阵 · 可被斩首</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-chess-king\"></i>Enemy governor present · can be decapitated</span>")
                : T('<span class="cn-tac-ok"><i class="fas fa-chess-king"></i>可占领城市</span>', "<span class=\"cn-tac-ok\"><i class=\"fas fa-chess-king\"></i>Can capture the city</span>"))
            : (a.killedGovernor
                ? (def
                    ? T('<span class="cn-tac-ok"><i class="fas fa-skull"></i>敌军总督已阵亡 · 无法占领城市</span>', "<span class=\"cn-tac-ok\"><i class=\"fas fa-skull\"></i>Enemy governor killed · cannot capture the city</span>")
                    : T('<span class="cn-tac-warn"><i class="fas fa-skull"></i>总督已阵亡：无法占领</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-skull\"></i>Governor killed: cannot capture</span>"))
                : (def
                    ? T('<span class="cn-tac-muted">敌军无总督</span>', "<span class=\"cn-tac-muted\">Enemy has no governor</span>")
                    : T('<span class="cn-tac-warn"><i class="fas fa-exclamation-triangle"></i>无总督：无法占领</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-exclamation-triangle\"></i>No governor: cannot capture</span>")));
        var dFoot = d.governor
            ? (def
                ? T('<span class="cn-tac-ok"><i class="fas fa-chess-king"></i>总督在阵 · 可组织防守</span>', "<span class=\"cn-tac-ok\"><i class=\"fas fa-chess-king\"></i>Governor present · organizes the defense</span>")
                : T('<span class="cn-tac-warn"><i class="fas fa-skull"></i>总督在阵 · 可被斩首</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-skull\"></i>Governor present · can be decapitated</span>"))
            : (d.killedGovernor
                ? (def
                    ? T('<span class="cn-tac-warn"><i class="fas fa-skull"></i>总督已阵亡 · 失去指挥加成</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-skull\"></i>Governor killed · loses command bonus</span>")
                    : T('<span class="cn-tac-muted">无总督</span>', "<span class=\"cn-tac-muted\">No governor</span>"))
                : (def
                    ? T('<span class="cn-tac-warn"><i class="fas fa-exclamation-triangle"></i>我方无总督 · 失去指挥加成</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-exclamation-triangle\"></i>No governor · loses command bonus</span>")
                    : T('<span class="cn-tac-muted">无总督</span>', "<span class=\"cn-tac-muted\">No governor</span>")));
        return '' +
            '<div class="cn-tac-status">' +
            T('<div class="cn-tac-round">第 <b>', "<div class=\"cn-tac-round\">Turn <b>") + nextRound + T('</b> 回合 <small>/ ', "</b> / <small>") + battle.maxRounds + '</small></div>' +
            '<div class="cn-tac-forts">' + fortHtml(battle) + '</div>' +
            '<div class="cn-tac-morale-wrap">' + moraleHtml(a, def ? T("敌军士气", "Enemy morale") : T("我军士气", "Our morale"), "cn-tac-morale-atk") + moraleHtml(d, def ? T("我军士气", "Our morale") : T("敌军士气", "Enemy morale"), "cn-tac-morale-def") + '</div>' +
            '</div>' +
            '<div class="cn-tac-battle-grid">' +
            '<div class="cn-tac-armies">' +
            '<div class="cn-tac-army cn-tac-army-atk"><div class="cn-tac-panel-title"><span>' + sideTitle(battle, a) + '</span><small>' + T("进攻方 · ", "Attacker · ") + fmtCount(totalCombat(a)) + '</small></div><div class="cn-tac-role-summary">' + roleSummary(a) + '</div><div class="cn-tac-units">' + listUnits(a) + '</div>' +
            '<div class="cn-tac-side-foot">' + aFoot + (a.officerAcademy ? T('<span class="cn-tac-ok"><i class="fas fa-graduation-cap"></i>军校加持 · 士气 +8</span>', "<span class=\"cn-tac-ok\"><i class=\"fas fa-graduation-cap\"></i>Academy bonus · +8 morale</span>") : '') + '</div></div>' +
            '<div class="cn-tac-army cn-tac-army-def"><div class="cn-tac-panel-title"><span>' + sideTitle(battle, d) + ' · ' + battle.cityName + '</span><small>' + T("防守方 · ", "Defender · ") + fmtCount(totalCombat(d)) + '</small></div><div class="cn-tac-role-summary">' + roleSummary(d) + '</div><div class="cn-tac-units">' + listUnits(d) + '</div>' +
            '<div class="cn-tac-side-foot">' + dFoot + (d.officerAcademy ? (def
                ? T('<span class="cn-tac-ok"><i class="fas fa-graduation-cap"></i>我军军校 · 士气 +8</span>', "<span class=\"cn-tac-ok\"><i class=\"fas fa-graduation-cap\"></i>Our Officer Academy · +8 morale</span>")
                : T('<span class="cn-tac-warn"><i class="fas fa-graduation-cap"></i>军校 · 斩首需 +1 回合</span>', "<span class=\"cn-tac-warn\"><i class=\"fas fa-graduation-cap\"></i>Academy · decapitation needs +1 turn</span>")) : '') + '</div></div>' +
            '</div>' +
            '<div class="cn-tac-orders">' +
            T('<div class="cn-tac-section-label">战术指令 <small>TACTICS</small></div>', "<div class=\"cn-tac-section-label\">Tactics <small>TACTICS</small></div>") +
            '<div class="cn-tac-tactics">' + tacticHtml + '</div>' +
            T('<div class="cn-tac-section-label">优先目标 <small>FOCUS</small></div>', "<div class=\"cn-tac-section-label\">Priority Target <small>FOCUS</small></div>") +
            '<div class="cn-tac-focus-row">' + focusHtml + '</div>' +
            T('<div class="cn-tac-intent"><i class="fas fa-binoculars"></i><span>敌军动向（推测）：<b>【', "<div class=\"cn-tac-intent\"><i class=\"fas fa-binoculars\"></i><span>Enemy intent (estimated): <b>[") + TACTICS[enemyOrd.tactic].name + T('】</b>优先<b>', "]</b> focuses <b>") + FOCUS[enemyOrd.focus].name + T('</b></span><small>敌军将根据战况调整</small></div>', "</b></span><small>Enemy adapts to the battle</small></div>") +
            '<div class="cn-tac-advice cn-tac-advice-compact"><i class="fas fa-lightbulb"></i><span>' + advisorText(battle) + '</span></div>' +
            '<div class="cn-tac-actions">' +
            (def ? '' : T('<button type="button" class="btn btn-sm btn-outline-dark cn-tac-btn-retreat" data-tac-act="retreat"><i class="fas fa-undo-alt"></i> 撤退</button>', "<button type=\"button\" class=\"btn btn-sm btn-outline-dark cn-tac-btn-retreat\" data-tac-act=\"retreat\"><i class=\"fas fa-undo-alt\"></i> Retreat</button>")) +
            '<span class="cn-tac-spacer"></span>' +
            T('<button type="button" class="btn btn-sm btn-secondary cn-tac-btn-auto" data-tac-act="auto"><i class="fas fa-forward"></i> 自动委任</button>', "<button type=\"button\" class=\"btn btn-sm btn-secondary cn-tac-btn-auto\" data-tac-act=\"auto\"><i class=\"fas fa-forward\"></i> Auto-Resolve</button>") +
            T('<button type="button" class="btn btn-sm btn-primary cn-tac-btn-go" data-tac-act="execute"><i class="fas fa-chevron-right"></i> 执行指令</button>', "<button type=\"button\" class=\"btn btn-sm btn-primary cn-tac-btn-go\" data-tac-act=\"execute\"><i class=\"fas fa-chevron-right\"></i> Execute Orders</button>") +
            '</div>' +
            '</div></div>' +
            T('<div class="cn-tac-log"><div class="cn-tac-section-label">战况记录 <small>BATTLE LOG</small></div><div class="cn-tac-log-body">', "<div class=\"cn-tac-log\"><div class=\"cn-tac-section-label\">Battle Log <small>BATTLE LOG</small></div><div class=\"cn-tac-log-body\">") + logHtml + '</div></div>';
    }

    function resultSummary(battle) {
        var res = finalizeBattle(battle);
        var a = battle.atk, d = battle.def;
        var def = !!battle.isDefense;
        var lostA = Math.max(0, Math.round(a.startTotal) - res.cn3Meta.atkEnd);
        var lostD = Math.max(0, Math.round(d.startTotal) - res.cn3Meta.defEnd);
        var win = def ? !battle.attackerWin : !!battle.attackerWin;
        var title, sub;
        if (def) {
            if (win) {
                title = T("守卫成功", "Defense Successful");
                if (battle.timeout) sub = T("敌军久攻不下，粮尽退兵，城市守住了。", "The enemy siege drags on until supplies run out; the city holds.");
                else if (battle.endReason === "attacker_rout") sub = T("敌军士气崩溃溃退，城市守住了。", "The enemy's morale collapses and they rout; the city holds.");
                else if (battle.endReason === "attacker_eliminated") sub = T("敌军全军覆没，城市守住了。", "The enemy army is annihilated; the city holds.");
                else sub = T("敌军攻势被击退，城市守住了。", "The enemy assault is repelled; the city holds.");
            } else {
                title = T("城市失守", "City Lost");
                if (battle.endReason === "defender_eliminated") sub = T("守军全军覆没，敌军攻入城市。", "The garrison is wiped out; the enemy storms the city.");
                else if (battle.endReason === "defender_rout") sub = T("守军士气崩溃溃退，敌军攻入城市。", "The garrison's morale collapses and they rout; the enemy storms the city.");
                else sub = T("敌军击溃守军，城市陷落。", "The enemy overwhelms the defenders; the city falls.");
            }
        } else if (win) {
            title = T("战斗胜利", "Victory");
            if (res.cn3Meta.defEnd <= 0 && a.governor) sub = T("守军全线溃败，城市 ", "The defenders rout; the city of ") + battle.cityName + T(" 即将被我军占领。", " is about to be captured.");
            else if (a.killedGovernor) sub = T("守军已被击溃，但我军总督阵亡，无人主持受降，无法占领城市。", "Defenders crushed, but our governor is dead; no one can accept the surrender, so the city cannot be captured.");
            else if (res.cn3Meta.defEnd <= 0) sub = T("守军已被击溃，但我军未携带总督，无法占领城市。", "Defenders crushed, but we brought no governor, so the city cannot be captured.");
            else sub = T("我军击溃守军。", "Our army has crushed the defenders.");
        } else if (battle.timeout) {
            title = T("围攻超时", "Siege Timed Out");
            sub = T("久攻不下，我军粮尽撤军，残部返回出发城市。", "The siege drags on; our supplies run out and the remnants return to the home city.");
        } else if (battle.endReason === "attacker_rout") {
            title = T("士气崩溃", "Morale Collapsed");
            sub = T("我军士气涣散，残部溃退。", "Our army's morale shatters; the remnants retreat.");
        } else {
            title = T("攻城失败", "Siege Failed");
            sub = T("我军全军覆没，进攻失败。", "Our army is annihilated; the attack fails.");
        }
        var forts = res.cn3Meta.fortLost.length ? res.cn3Meta.fortLost.join(T("、", ", ")) : T("无", "None");
        var atkGov = battle.atkArmy.governor
            ? ((battle.atk.killedGovernor || !res.cn3Meta.atkGovAlive) ? T("阵亡", "Killed") : T("幸存", "Survived"))
            : T("未随军", "Not present");
        var defGov = battle.defArmy.governor
            ? ((battle.def.killedGovernor || !res.cn3Meta.defGovAlive) ? T("阵亡", "Killed") : T("幸存", "Survived"))
            : T("无", "None");
        var myLost = def ? lostD : lostA;
        var enemyLost = def ? lostA : lostD;
        var myGov = def ? defGov : atkGov;
        var enemyGov = def ? atkGov : defGov;
        var logHtml = "";
        battle.log.slice(-16).forEach(function (l) {
            logHtml += '<div class="cn-tac-log-line cn-tac-log-' + l.kind + '">' + displayLogText(l.text, def) + '</div>';
        });
        return { res: res, html: '' +
            '<div class="cn-tac-result ' + (win ? "is-win" : "is-lose") + '">' +
            '<div class="cn-tac-result-icon"><i class="fas ' + (win ? "fa-trophy" : "fa-skull-crossbones") + '"></i></div>' +
            '<h3>' + title + '</h3><p>' + sub + '</p>' +
            '<div class="cn-tac-result-grid">' +
            T('<div><small>回合数</small><b>', "<div><small>Rounds</small><b>") + battle.round + '</b></div>' +
            T('<div><small>我军损失</small><b>', "<div><small>Our losses</small><b>") + myLost + '</b></div>' +
            T('<div><small>敌军损失</small><b>', "<div><small>Enemy losses</small><b>") + enemyLost + '</b></div>' +
            T('<div><small>摧毁工事</small><b>', "<div><small>Forts destroyed</small><b>") + forts + '</b></div>' +
            T('<div><small>我军总督</small><b>', "<div><small>Our governor</small><b>") + myGov + '</b></div>' +
            T('<div><small>敌军总督</small><b>', "<div><small>Enemy governor</small><b>") + enemyGov + '</b></div>' +
            '</div>' +
            '<div class="cn-tac-log cn-tac-result-log"><div class="cn-tac-log-body">' + logHtml + '</div></div>' +
            '<div class="cn-tac-actions cn-tac-result-actions">' +
            T('<button type="button" class="btn btn-sm btn-primary" data-tac-act="done"><i class="fas fa-check"></i> 完成战斗</button>', "<button type=\"button\" class=\"btn btn-sm btn-primary\" data-tac-act=\"done\"><i class=\"fas fa-check\"></i> Finish Battle</button>") +
            '</div></div>' };
    }

    function modalShell(battle, bodyHtml) {
        var def = !!battle.isDefense;
        var titleZh = def ? '<div class="cn-tac-title"><i class="fas fa-shield-alt"></i><div><h3>守卫战 <span>DEFENSE COMMAND</span></h3>' : '<div class="cn-tac-title"><i class="fas fa-chess-knight"></i><div><h3>战术指挥 <span>TACTICAL COMMAND</span></h3>';
        var titleEn = def ? '<div class="cn-tac-title"><i class="fas fa-shield-alt"></i><div><h3>Defense Battle <span>DEFENSE COMMAND</span></h3>' : '<div class="cn-tac-title"><i class="fas fa-chess-knight"></i><div><h3>Tactical Command <span>TURN-BASED COMBAT</span></h3>';
        return T('<div class="cn-tac-modal" role="dialog" aria-modal="true" aria-label="' + (def ? "守卫战" : "战术指挥") + '">', "<div class=\"cn-tac-modal\" role=\"dialog\" aria-modal=\"true\" aria-label=\"" + (def ? "Defense Battle" : "Tactical Command") + "\">") +
            tabsHtml() +
            '<div class="cn-tac-head">' +
            T(titleZh, titleEn) +
            (def
                ? T('<p>守卫「', '<p>Defending "') + battle.cityName + T('」 · ', '" · ') + battle.attackerName + ' vs ' + battle.defenderName + '</p></div></div>'
                : T('<p>进攻「', '<p>Attacking "') + battle.cityName + T('」 · ', '" · ') + battle.attackerName + ' vs ' + battle.defenderName + '</p></div></div>') +
            '<div class="cn-tac-head-tag">' + (battle.stage === "result" ? T("战斗结算", "Battle Result") : battle.stage === "deploy" ? T(def ? "战前部署" : "战前部署", "Deployment") : T("回合 ", "Round ") + Math.min(battle.maxRounds, battle.round + 1) + " / " + battle.maxRounds) + '</div>' +
            '</div>' +
            '<div class="cn-tac-body">' + bodyHtml + '</div></div>';
    }

    function renderModal() {
        var battle = ui.active;
        if (!battle) return;
        if (!ui.mask) {
            ui.mask = document.createElement("div");
            ui.mask.className = "cn-tac-mask";
            ui.mask.setAttribute("data-cn-no-translate", "1");
            document.body.appendChild(ui.mask);
        }
        if (ui.activeSession) ui.activeSession.fresh = false;
        storeActiveSession();
        battle.stage = ui.stage;
        battle.uiFormation = ui.formation;
        battle.uiTactic = ui.tactic;
        battle.uiFocus = ui.focus;
        var body = "";
        if (ui.stage === "deploy") body = renderDeploy(battle);
        else if (ui.stage === "result") body = resultSummary(battle).html;
        else body = renderBattle(battle);
        ui.mask.innerHTML = modalShell(battle, body);
        bindModalEvents();
        var logBody = ui.mask.querySelector(".cn-tac-log-body");
        if (logBody) {
            var scrollWrap = logBody.closest(".cn-tac-log");
            if (scrollWrap) scrollWrap.scrollTop = scrollWrap.scrollHeight;
            logBody.scrollTop = logBody.scrollHeight;
        }
    }

    function bindModalEvents() {
        if (!ui.mask) return;
        var tabBtns = ui.mask.querySelectorAll("[data-tac-tab]");
        for (var tb = 0; tb < tabBtns.length; tb++) {
            tabBtns[tb].addEventListener("click", function () {
                switchSession(parseInt(this.getAttribute("data-tac-tab"), 10));
            });
        }
        var forms = ui.mask.querySelectorAll("[data-tac-form]");
        for (var i = 0; i < forms.length; i++) {
            forms[i].addEventListener("click", function () {
                var b = ui.active;
                if (!b) return;
                ui.formation = this.getAttribute("data-tac-form");
                b.uiFormation = ui.formation;
                setFormation(b, playerSide(b), ui.formation);
                renderModal();
            });
        }
        var tactics = ui.mask.querySelectorAll("[data-tac-tactic]");
        for (var j = 0; j < tactics.length; j++) {
            tactics[j].addEventListener("click", function () {
                var b = ui.active;
                if (!b || this.disabled) return;
                ui.tactic = this.getAttribute("data-tac-tactic");
                b.uiTactic = ui.tactic;
                renderModal();
            });
        }
        var focuses = ui.mask.querySelectorAll("[data-tac-focus]");
        for (var k = 0; k < focuses.length; k++) {
            focuses[k].addEventListener("click", function () {
                var b = ui.active;
                if (!b) return;
                ui.focus = this.getAttribute("data-tac-focus");
                b.uiFocus = ui.focus;
                renderModal();
            });
        }
        var acts = ui.mask.querySelectorAll("[data-tac-act]");
        for (var n = 0; n < acts.length; n++) {
            acts[n].addEventListener("click", function () {
                onAction(this.getAttribute("data-tac-act"));
            });
        }
    }

    function startBattleClick() {
        var b = ui.active;
        if (!b) return;
        setFormation(b, playerSide(b), ui.formation || "line");
        b.started = true;
        ui.stage = "battle";
        prepareRoundSelections(b, true);
        renderModal();
    }

    function prepareRoundSelections(b, forceRecommend) {
        var mine = playerSide(b);
        var rec = chooseAutoOrders(b, mine);
        if (forceRecommend || !ui.tactic || !tacticAvailable(ui.tactic, mine, b)) {
            ui.tactic = rec.tactic;
        }
        if (forceRecommend || !ui.focus) {
            ui.focus = rec.focus;
        }
        b.uiTactic = ui.tactic;
        b.uiFocus = ui.focus;
    }

    function executeRoundClick() {
        var b = ui.active;
        if (!b || b.finished) return;
        var mine = playerSide(b), enemy = enemySide(b);
        if (!tacticAvailable(ui.tactic, mine, b)) ui.tactic = "assault";
        mine.tactic = ui.tactic;
        mine.focus = ui.focus;
        var eOrd = chooseAutoOrders(b, enemy);
        enemy.tactic = eOrd.tactic;
        enemy.focus = eOrd.focus;
        resolveRound(b);
        if (b.finished) {
            ui.stage = "result";
        } else {
            prepareRoundSelections(b, false);
        }
        renderModal();
    }

    function autoBattleClick() {
        var b = ui.active;
        if (!b) return;
        if (!b.started) {
            setFormation(b, playerSide(b), ui.formation || "line");
            b.started = true;
        }
        var guard = 0;
        while (!b.finished && guard < 20) {
            var aOrd = chooseAutoOrders(b, b.atk);
            var dOrd = chooseAutoOrders(b, b.def);
            b.atk.tactic = aOrd.tactic;
            b.atk.focus = aOrd.focus;
            b.def.tactic = dOrd.tactic;
            b.def.focus = dOrd.focus;
            resolveRound(b);
            guard++;
        }
        if (!b.finished) finishBattle(b, false, "timeout");
        ui.stage = "result";
        renderModal();
    }

    function retreatBattleClick() {
        var b = ui.active;
        if (!b) return;
        if (b.isDefense) return;
        var item = b.item;
        if (!item) { closeActive(); return; }
        var e = item.e;
        // preserve current surviving attackers
        var atkPreserve = totalCombat(b.atk) > 0.3;
        e.troops = atkPreserve ? roundArmy(b.atk, true) : {};
        e.returning = true;
        e.progress = e.dist;
        e.cn3Held = false;
        delete e.cn3TacticalResult;
        try {
            if (item.ds && item.ds.toastService) {
                item.ds.toastService.info(T("我军从 ", "Withdrawing our army from ") + b.cityName + T(" 撤退", ""), "", "/game/attacks");
            }
        } catch (err) { /* ignore */ }
        closeActive();
    }

    function finishResultClick() {
        var b = ui.active;
        if (!b) return;
        var res = finalizeBattle(b);
        var item = b.item;
        if (item) {
            var e = item.e;
            e.cn3TacticalResult = res;
            e.cn3Held = false;
            e.progress = e.dist;
        }
        closeActive();
    }

    function onAction(act) {
        if (act === "start") startBattleClick();
        else if (act === "execute") executeRoundClick();
        else if (act === "auto") autoBattleClick();
        else if (act === "retreat") retreatBattleClick();
        else if (act === "done") finishResultClick();
    }

    function closeMask() {
        if (ui.mask && ui.mask.parentNode) ui.mask.parentNode.removeChild(ui.mask);
        ui.mask = null;
    }

    function closeActive() {
        storeActiveSession();
        var s = ui.activeSession;
        if (s) {
            var idx = ui.sessions.indexOf(s);
            if (idx !== -1) ui.sessions.splice(idx, 1);
        }
        ui.active = null;
        ui.activeSession = null;
        ui.stage = "deploy";
        if (ui.sessions.length) openSessionOrNext(ui.sessions[0]);
        else finishAllClosed();
    }

    /* ---------- 拦截入口（进攻战 + 守卫战均可进入战术指挥） ---------- */
    function shouldIntercept(e, fromCity, targetCity, ds) {
        if (!e || !targetCity) return false;
        if (getMode() !== "manual") return false;
        var playerAttacking = e.ownerid === 0 && targetCity.ownerid !== 0;
        var playerDefending = e.ownerid !== 0 && targetCity.ownerid === 0;
        if (!playerAttacking && !playerDefending) return false;
        if (e.cn3TacticalResult) return false;
        if (e.returning) return false;
        var holder = ds || (window.__cv3 && window.__cv3.ds);
        if (!holder || !holder.conf) return false;
        try {
            var conf = holder.conf;
            var atkArmy = buildArmy(e.troops, playerOf(holder, e.ownerid), conf);
            if (totalCombat(atkArmy) <= 0.3) return false;
            var defArmy = buildArmy(targetCity.troops || {}, playerOf(holder, targetCity.ownerid), conf);
            if (totalCombat(defArmy) <= 0.3) return false;
        } catch (err) { /* fall through */ }
        return true;
    }

    function releaseStaleHeld() {
        var g = window.__cv3;
        var attacks = g && g.data && g.data.attacks;
        if (!attacks || !attacks.length) return;
        var active = [];
        for (var qi = 0; qi < ui.sessions.length; qi++) {
            if (ui.sessions[qi] && ui.sessions[qi].item && ui.sessions[qi].item.e) active.push(ui.sessions[qi].item.e);
        }
        for (var i = 0; i < attacks.length; i++) {
            var e = attacks[i];
            if (!e || !e.cn3Held) continue;
            if (active.indexOf(e) !== -1) continue;
            if (e.cn3CapturePending) continue;
            e.cn3Held = false;
            if (e.dist !== undefined) e.progress = e.dist;
        }
    }

    function begin(e, fromCity, targetCity, ds) {
        if (!e || e.cn3Held) return;
        if (!ui.sessions.length) {
            var g0 = window.__cv3;
            ui.savedPause = !!(g0 && g0.data && g0.data.pause);
        }
        e.cn3Held = true;
        e.progress = e.dist;
        var holder = ds || (window.__cv3 && window.__cv3.ds);
        var isDefense = e.ownerid !== 0 && targetCity && targetCity.ownerid === 0;
        var session = {
            id: ++sessionSeq,
            item: { e: e, from: fromCity, city: targetCity, ds: holder },
            isDefense: !!isDefense,
            battle: null,
            stage: "deploy",
            formation: "line",
            tactic: "assault",
            focus: "balanced",
            fresh: true
        };
        ui.sessions.push(session);
        if (window.__cv3 && window.__cv3.data) window.__cv3.data.pause = true;
        var hadActive = !!ui.active;
        if (!ui.active) {
            openSessionOrNext(session);
        } else {
            storeActiveSession();
            session.fresh = true;
            renderModal();
        }
        var cityName = tr((targetCity && targetCity.name) || "");
        if (isDefense) {
            notifyNewBattle(holder, T("守卫战！敌军正在进攻", "Defense battle! Enemy is attacking ") + cityName, "/game/city/" + (targetCity && targetCity.id !== undefined ? targetCity.id : ""));
        } else if (hadActive || ui.sessions.length > 1) {
            notifyNewBattle(holder, T("新部队到来！", "New troops have arrived! ") + cityName, "/game/attacks");
        }
    }

    /* ---------- 攻占城市：选择留守驻军 ---------- */
    var captureCtx = null;

    function capTroopName(id, ds) {
        var td = ds && ds.conf && ds.conf.troops ? ds.conf.troops[id] : null;
        var player = playerOf(ds, 0);
        var name = id;
        try {
            if (td && typeof td.name === "function") name = td.name(player);
            else if (td && td.name) name = td.name;
        } catch (e) { name = id; }
        return tr(name);
    }

    function capTotal(obj) {
        var t = 0;
        for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) t += Number(obj[k]) || 0;
        return t;
    }

    function openCapturePopup(e, city, fromCity, ds, data, report) {
        if (captureCtx) return;
        var available = {}, order = [];
        var troops = e.troops || {};
        Object.keys(troops).forEach(function (id) {
            if (id === "governor" && Number(troops[id]) <= 0) return;
            var n = Math.floor(Number(troops[id]) || 0);
            if (n > 0) { available[id] = n; order.push(id); }
        });
        if (!order.length) return;

        var savedPause = !!(data && data.pause);
        e.cn3Held = true;
        e.cn3CapturePending = true;
        if (data) data.pause = true;

        captureCtx = {
            e: e, city: city, fromCity: fromCity, ds: ds, data: data, report: report,
            available: available, order: order, savedPause: savedPause, keep: {}
        };
        order.forEach(function (id) { captureCtx.keep[id] = available[id]; });

        var cityName = tr((city && city.name) || "");
        var fromName = tr((fromCity && fromCity.name) || "");
        var sp = T("", " ");
        var subText = fromName
            ? T("留守部队将驻扎在", "Troops kept will garrison") + sp + cityName + T("；未留守的部队将返回", "; the rest will return to") + sp + fromName + T("。", ".")
            : T("选择留守", "Choose how many troops to keep in") + sp + cityName + T("的部队数量。", ".");

        var rowsHtml = "";
        order.forEach(function (id) {
            var n = available[id];
            var nm = capTroopName(id, ds);
            rowsHtml +=
                '<div class="cn-cap-row" data-cap-unit="' + escapeHtml(id) + '" data-cap-max="' + n + '">' +
                '<span class="cn-cap-name">' + escapeHtml(nm) + '</span>' +
                '<span class="cn-cap-avail">×' + n + '</span>' +
                '<div class="cn-cap-step">' +
                '<button type="button" class="cn-cap-step-btn" data-cap-step="-1" aria-label="' + T("减少", "Decrease") + '">−</button>' +
                '<input type="number" class="cn-cap-input" min="0" max="' + n + '" step="1" value="' + n + '" inputmode="numeric" aria-label="' + escapeHtml(nm) + '">' +
                '<button type="button" class="cn-cap-step-btn" data-cap-step="1" aria-label="' + T("增加", "Increase") + '">+</button>' +
                '</div></div>';
        });

        var mask = document.createElement("div");
        mask.className = "cn-cap-mask";
        mask.setAttribute("data-cn-no-translate", "1");
        mask.innerHTML =
            '<div class="cn-cap-card" role="dialog" aria-modal="true" aria-label="' + T("分配驻军", "Assign Garrison") + '">' +
            '<div class="cn-cap-head"><i class="fas fa-flag" aria-hidden="true"></i><div>' +
            '<h3>' + T("分配驻军", "Assign Garrison") + ' <span>GARRISON</span></h3>' +
            '<p>' + escapeHtml(subText) + '</p></div></div>' +
            '<div class="cn-cap-body">' +
            '<div class="cn-cap-list">' + rowsHtml + '</div>' +
            '<div class="cn-cap-summary">' +
            '<span>' + T("留守 ", "Keep ") + '<b data-cap-keep="1">' + capTotal(captureCtx.keep) + '</b> ' + T("支", "units") + '</span>' +
            '<span>' + T("返回 ", "Return ") + '<b data-cap-return="1">0</b> ' + T("支", "units") + '</span>' +
            '</div>' +
            '<div class="cn-cap-actions">' +
            '<button type="button" class="btn btn-sm btn-outline-secondary" data-cap-act="none">' + T("全部返回", "Return All") + '</button>' +
            '<button type="button" class="btn btn-sm btn-outline-secondary" data-cap-act="all">' + T("全部留守", "Keep All") + '</button>' +
            '<span class="cn-cap-spacer"></span>' +
            '<button type="button" class="btn btn-sm btn-primary" data-cap-act="confirm"><i class="fas fa-check" aria-hidden="true"></i> ' + T("确认驻军", "Confirm Garrison") + '</button>' +
            '</div></div></div>';
        document.body.appendChild(mask);

        function readRows() {
            var keep = {}, rows = mask.querySelectorAll(".cn-cap-row");
            for (var i = 0; i < rows.length; i++) {
                var row = rows[i];
                var id = row.getAttribute("data-cap-unit");
                var max = parseInt(row.getAttribute("data-cap-max"), 10) || 0;
                var input = row.querySelector(".cn-cap-input");
                var v = parseInt(input && input.value, 10);
                if (!isFinite(v) || v < 0) v = 0;
                if (v > max) v = max;
                keep[id] = v;
            }
            captureCtx.keep = keep;
            return keep;
        }
        function refreshSummary() {
            var keep = readRows();
            var keepTotal = capTotal(keep);
            var availTotal = capTotal(captureCtx.available);
            var kEl = mask.querySelector("[data-cap-keep]");
            var rEl = mask.querySelector("[data-cap-return]");
            if (kEl) kEl.textContent = String(keepTotal);
            if (rEl) rEl.textContent = String(Math.max(0, availTotal - keepTotal));
        }
        function setAll(valueFn) {
            var rows = mask.querySelectorAll(".cn-cap-row");
            for (var i = 0; i < rows.length; i++) {
                var max = parseInt(rows[i].getAttribute("data-cap-max"), 10) || 0;
                var input = rows[i].querySelector(".cn-cap-input");
                if (input) input.value = String(valueFn(max));
            }
            refreshSummary();
        }

        mask.addEventListener("input", function (ev) {
            if (ev.target && ev.target.classList && ev.target.classList.contains("cn-cap-input")) {
                var row = ev.target.closest ? ev.target.closest(".cn-cap-row") : null;
                if (row) {
                    var max = parseInt(row.getAttribute("data-cap-max"), 10) || 0;
                    var v = parseInt(ev.target.value, 10);
                    if (!isFinite(v) || v < 0) v = 0;
                    if (v > max) { v = max; ev.target.value = String(v); }
                }
                refreshSummary();
            }
        });
        mask.addEventListener("click", function (ev) {
            var t = ev.target;
            if (!t || !t.closest) return;
            var stepBtn = t.closest("[data-cap-step]");
            if (stepBtn) {
                var row = stepBtn.closest(".cn-cap-row");
                if (!row) return;
                var input = row.querySelector(".cn-cap-input");
                var max = parseInt(row.getAttribute("data-cap-max"), 10) || 0;
                var v = parseInt(input && input.value, 10);
                if (!isFinite(v)) v = 0;
                v += parseInt(stepBtn.getAttribute("data-cap-step"), 10) || 0;
                v = Math.max(0, Math.min(max, v));
                if (input) input.value = String(v);
                refreshSummary();
                return;
            }
            var actBtn = t.closest("[data-cap-act]");
            if (!actBtn) return;
            var act = actBtn.getAttribute("data-cap-act");
            if (act === "all") setAll(function (max) { return max; });
            else if (act === "none") setAll(function () { return 0; });
            else if (act === "confirm") confirmCapturePopup(mask);
        });
        mask.addEventListener("keydown", function (ev) {
            if (ev.key === "Enter" && ev.target && ev.target.classList && ev.target.classList.contains("cn-cap-input")) {
                ev.preventDefault();
                confirmCapturePopup(mask);
            }
        });
        captureCtx.mask = mask;
        refreshSummary();
        setTimeout(function () {
            var first = mask.querySelector(".cn-cap-input");
            if (first) { try { first.focus(); first.select(); } catch (e) { /* ignore */ } }
        }, 30);
    }

    function confirmCapturePopup(mask) {
        var c = captureCtx;
        if (!c) return;
        var keep = c.keep || {};
        var rows = mask ? mask.querySelectorAll(".cn-cap-row") : [];
        for (var i = 0; i < rows.length; i++) {
            var row = rows[i];
            var id = row.getAttribute("data-cap-unit");
            var max = parseInt(row.getAttribute("data-cap-max"), 10) || 0;
            var input = row.querySelector(".cn-cap-input");
            var v = parseInt(input && input.value, 10);
            if (!isFinite(v) || v < 0) v = 0;
            if (v > max) v = max;
            keep[id] = v;
        }
        var e = c.e, city = c.city, ds = c.ds, data = c.data;
        Object.keys(c.available).forEach(function (id) {
            var max = c.available[id];
            var k = Math.max(0, Math.min(max, Number(keep[id]) || 0));
            var rem = max - k;
            if (k > 0) {
                city.troops = city.troops || {};
                city.troops[id] = (Number(city.troops[id]) || 0) + k;
            }
            if (rem > 0) e.troops[id] = rem;
            else delete e.troops[id];
        });
        var hasReturn = false;
        Object.keys(e.troops || {}).forEach(function (id) {
            if ((Number(e.troops[id]) || 0) > 0) hasReturn = true;
        });
        if (hasReturn) {
            e.returning = true;
            e.progress = Math.max(Number(e.progress) || 0, Number(e.dist) || 0);
            e.cn3Held = false;
            delete e.cn3CapturePending;
        } else {
            if (Number(e.gold) > 0 && c.fromCity && c.fromCity.ownerid === 0) {
                c.fromCity.gold = (Number(c.fromCity.gold) || 0) + Number(e.gold);
            }
            if (data && data.attacks) {
                var idx = data.attacks.indexOf(e);
                if (idx !== -1) data.attacks.splice(idx, 1);
            }
            e.cn3Held = false;
            delete e.cn3CapturePending;
        }
        if (mask && mask.parentNode) mask.parentNode.removeChild(mask);
        captureCtx = null;
        if (data) data.pause = c.savedPause;
        try {
            if (data && data.attacks && ds && ds.updateStats) ds.updateStats();
        } catch (err) { /* ignore */ }
        /* 触发一次窗口事件，便于界面层刷新城市面板 */
        try { window.dispatchEvent(new CustomEvent("cn3:capture-confirmed")); } catch (err) { /* ignore */ }
    }

    function onCityCaptured(e, city, fromCity, ds, data, report) {
        if (!e || e.ownerid !== 0 || !city || city.ownerid !== 0) return;
        if (e.cn3CapturePending || e.cn3CaptureDone) return;
        e.cn3CaptureDone = true;
        openCapturePopup(e, city, fromCity, ds, data, report);
    }

    // expose engine + integration
    window.__cn3_tactical = {
        autoResolve: autoResolve,
        shouldIntercept: shouldIntercept,
        begin: begin,
        onCityCaptured: onCityCaptured,
        getMode: getMode,
        setMode: setMode,
        getActiveBattle: function () { return ui.active; },
        _debug: {
            createBattle: createBattle,
            setFormation: setFormation,
            resolveRound: resolveRound,
            chooseAutoOrders: chooseAutoOrders,
            formationFor: formationFor,
            finalizeBattle: finalizeBattle,
            totalCombat: totalCombat,
            roleCount: roleCount,
            FORMATIONS: FORMATIONS,
            TACTICS: TACTICS,
            FOCUS: FOCUS
        }
    };

    // Node/测试环境无 document 时只暴露引擎
    if (typeof document === "undefined") return;

    var sweep = function () {
        try { releaseStaleHeld(); } catch (e) { /* ignore */ }
    };
    setTimeout(sweep, 1200);
    setInterval(sweep, 2500);
    window.addEventListener("load", function () { setTimeout(sweep, 600); });
})();
