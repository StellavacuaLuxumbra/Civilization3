/* ============================================================
   文明III · 无垠世界与开拓探索系统（v3.0.1）
   - 稀疏探索记录（支持 5000×5000 世界且旧存档兼容）
   - 程序化大地图（保留旧存档原有地图区域）
   - 动态多样性文明、探索队、奇遇地点、图鉴与前期留存循环
   ============================================================ */
(function () {
    "use strict";

    /* ---------- 1. 稀疏集合（替代 25M 长度的数组） ---------- */
    function Cn3SparseSet(source) {
        this._m = new Map();
        this._max = -1;
        this._isCn3SparseSet = true;
        if (source) {
            if (source._isCn3SparseSet) {
                source.forEach(function (v, k) { if (v) this.add(k); }, this);
            } else if (Array.isArray(source)) {
                for (var i = 0; i < source.length; i++) if (source[i]) this.add(i);
            } else if (typeof source === "object") {
                if (Array.isArray(source.r)) {
                    for (var j = 0; j < source.r.length; j++) {
                        var run = source.r[j];
                        if (run && run.length >= 2) this.addRange(run[0] || 0, run[1] || 0);
                    }
                } else {
                    for (var k in source) if (source[k]) this.add(+k);
                }
            }
        }
        var self = this;
        return new Proxy(this, {
            get: function (target, prop, receiver) {
                if (prop === "length") return target._max + 1;
                if (prop === "size") return target._m.size;
                if (prop === "forEach") {
                    return function (cb, thisArg) {
                        var keys = Array.from(target._m.keys());
                        for (var i = 0; i < keys.length; i++) {
                            var k = keys[i];
                            cb.call(thisArg, 1, k, receiver);
                        }
                    };
                }
                if (prop === "some") {
                    return function (cb, thisArg) {
                        var keys = Array.from(target._m.keys());
                        for (var i = 0; i < keys.length; i++) {
                            if (cb.call(thisArg, 1, keys[i], receiver)) return true;
                        }
                        return false;
                    };
                }
                if (prop === "toRuns") {
                    return function () { return target._toRuns(); };
                }
                if (prop === "addRange") {
                    return function (start, count) { target._addRange(start, count); };
                }
                if (prop === "toJSON") {
                    return function () { return target._toRuns(); };
                }
                if (typeof prop === "string" && prop !== "") {
                    var idx = +prop;
                    if (idx >= 0 && Number.isInteger(idx) && String(idx) === prop) {
                        return target._m.has(idx) ? 1 : 0;
                    }
                }
                var val = target[prop];
                return typeof val === "function" ? val.bind(target) : val;
            },
            set: function (target, prop, value) {
                if (typeof prop === "string" && prop !== "") {
                    var idx = +prop;
                    if (idx >= 0 && Number.isInteger(idx) && String(idx) === prop) {
                        if (value) {
                            target._m.set(idx, 1);
                            if (idx > target._max) target._max = idx;
                        } else {
                            target._m.delete(idx);
                        }
                        return true;
                    }
                }
                target[prop] = value;
                return true;
            },
            has: function (target, prop) {
                if (typeof prop === "string" && prop !== "") {
                    var idx = +prop;
                    if (idx >= 0 && Number.isInteger(idx) && String(idx) === prop) return target._m.has(idx);
                }
                return prop in target;
            },
            ownKeys: function (target) {
                return Array.from(target._m.keys()).map(String);
            },
            getOwnPropertyDescriptor: function (target, prop) {
                if (typeof prop === "string" && prop !== "") {
                    var idx = +prop;
                    if (idx >= 0 && Number.isInteger(idx) && String(idx) === prop && target._m.has(idx)) {
                        return { enumerable: true, configurable: true, value: 1, writable: true };
                    }
                }
                return Object.getOwnPropertyDescriptor(target, prop);
            }
        });
    }
    Cn3SparseSet.prototype.add = function (idx) {
        idx = Number(idx) | 0;
        if (idx < 0) return;
        this._m.set(idx, 1);
        if (idx > this._max) this._max = idx;
    };
    Cn3SparseSet.prototype._addRange = function (start, count) {
        start = Number(start) | 0;
        count = Number(count) | 0;
        if (start < 0) { count += start; start = 0; }
        var end = start + count;
        for (var i = start; i < end; i++) this._m.set(i, 1);
        if (end - 1 > this._max) this._max = end - 1;
    };
    Cn3SparseSet.prototype._toRuns = function () {
        var keys = Array.from(this._m.keys()).sort(function (a, b) { return a - b; });
        var runs = [];
        var start = -1, prev = -1;
        for (var i = 0; i < keys.length; i++) {
            var k = keys[i];
            if (start < 0) { start = k; prev = k; }
            else if (k === prev + 1) { prev = k; }
            else { runs.push([start, prev - start + 1]); start = k; prev = k; }
        }
        if (start >= 0) runs.push([start, prev - start + 1]);
        return { r: runs, l: this._max + 1 };
    };
    window.Cn3SparseSet = Cn3SparseSet;

    /* ---------- 2. 存档克隆（保持稀疏结构紧凑） ---------- */
    function cloneForSave(v) {
        if (v === null || typeof v !== "object") return v;
        if (v._isCn3SparseSet) return v.toRuns();
        if (v instanceof Date) return new Date(v.getTime());
        if (Array.isArray(v)) {
            if (v.length > 200000) {
                var tmp = new Cn3SparseSet(v);
                return tmp.toRuns();
            }
            var arr = new Array(v.length);
            for (var i = 0; i < v.length; i++) {
                if (i in v) arr[i] = cloneForSave(v[i]);
            }
            return arr;
        }
        var out = {};
        for (var k in v) {
            if (Object.prototype.hasOwnProperty.call(v, k)) {
                var val = v[k];
                if (typeof val === "function") continue;
                out[k] = cloneForSave(val);
            }
        }
        return out;
    }
    window.__cn3CloneForSave = cloneForSave;

    /* ---------- 3. 程序化无垠地形与旧地图迁移 ---------- */
    var WORLD_SIZE = 2500; // 坐标 ±2500 → 5001×5001（约 5000×5000）
    var WORLD_DIM = 5001;

    function hash2(x, y, seed) {
        var h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ (seed | 0);
        h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
        h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
        return (h ^ (h >>> 16)) >>> 0;
    }

    window.__cn3LazyTerrain = function (conf, world, x, y) {
        if (!world || !world.lazy) return 0;
        var leg = world.legacy;
        if (leg && x >= -leg.s && x <= leg.s && y >= -leg.s && y <= leg.s) {
            var idx = x + leg.s + 1 + (y + leg.s + 1) * leg.w;
            if (idx >= 0 && idx < leg.m.length) {
                var ch = leg.m.charCodeAt(idx);
                if (ch >= 48 && ch <= 57) return ch - 48;
            }
        }
        var biomeSize = (conf && conf.biome_size) || 5;
        var bx = Math.floor(x / biomeSize);
        var by = Math.floor(y / biomeSize);
        var biomes = (conf && conf.biomes) || [{ terrains: [1, 3, 4, 5] }];
        var seed = (world.seed || 1) >>> 0;
        var biome = biomes[hash2(bx, by, seed) % biomes.length];
        var terrains = (biome && biome.terrains) || [1];
        var t = terrains[hash2(x, y, (seed ^ 0x9e3779b9) >>> 0) % terrains.length];
        return t | 0;
    };

    window.__cn3InitLazyWorld = function (data, conf) {
        var seed = (Math.random() * 0x7fffffff) | 0;
        data.map_size = WORLD_SIZE;
        data.map = [];
        data.improvements = {};
        data.roads = {};
        data.cn3_world = { lazy: 1, size: WORLD_SIZE, seed: seed, legacy: null };
        var ruins = [];
        var seen = {};
        var confRuins = (conf && conf.ruins) || 330;
        var near = Math.min(140, confRuins);
        for (var i = 0; i < near; i++) {
            var ang = Math.random() * Math.PI * 2;
            var r = 12 + Math.random() * 112;
            var x = Math.round(Math.cos(ang) * r);
            var y = Math.round(Math.sin(ang) * r);
            var key = x + "," + y;
            if (Math.abs(x) <= WORLD_SIZE && Math.abs(y) <= WORLD_SIZE && !seen[key]) {
                seen[key] = 1;
                ruins.push({ x: x, y: y });
            }
        }
        var total = Math.max(confRuins, 330);
        for (var j = ruins.length; j < total; j++) {
            var rx = Math.floor(Math.random() * WORLD_DIM) - WORLD_SIZE;
            var ry = Math.floor(Math.random() * WORLD_DIM) - WORLD_SIZE;
            var k2 = rx + "," + ry;
            if (!seen[k2]) { seen[k2] = 1; ruins.push({ x: rx, y: ry }); }
        }
        data.ruins = ruins;
        return data.cn3_world;
    };

    window.__cn3MigrateWorld = function (data, conf) {
        if (!data || typeof data !== "object") return null;
        var newS = WORLD_SIZE;
        if (data.cn3_world && data.cn3_world.lazy && data.map_size === newS) {
            if (!data.improvements || Array.isArray(data.improvements)) data.improvements = convertOwn(data.improvements);
            if (!data.roads || Array.isArray(data.roads)) data.roads = convertOwn(data.roads);
            if (Array.isArray(data.players)) {
                data.players.forEach(function (p) {
                    if (!p) return;
                    if (!p.discovered || !p.discovered._isCn3SparseSet) p.discovered = new Cn3SparseSet(p.discovered);
                });
            }
            return data.cn3_world;
        }
        var oldS = Number(data.map_size) || (conf && conf.init && conf.init.legacy_map_size) || 30;
        if (oldS > newS) oldS = newS;
        var oldW = 2 * oldS + 3;
        var oldMap = Array.isArray(data.map) ? data.map : [];
        var legacy = null;
        if (oldS < newS && oldMap.length) {
            var lim = oldW * oldW;
            var chars = new Array(lim);
            for (var i = 0; i < lim; i++) {
                var v = oldMap[i];
                chars[i] = String.fromCharCode(48 + ((Number(v) | 0) & 15));
            }
            legacy = { s: oldS, w: oldW, m: chars.join("") };
        }
        var newW = 2 * newS + 3;
        var newIdx = function (x, y) { return x + newS + 1 + (y + newS + 1) * newW; };
        var oldCoords = function (idx) {
            return [(idx % oldW) - (oldS + 1), Math.floor(idx / oldW) - (oldS + 1)];
        };
        var migrateStore = function (src) {
            var out = {};
            if (!src) return out;
            var keys = [];
            if (src._isCn3SparseSet) src.forEach(function (v, idx) { if (v) keys.push(idx); });
            else if (Array.isArray(src)) {
                for (var q = 0; q < src.length; q++) if (src[q]) keys.push(q);
            } else {
                Object.keys(src).forEach(function (k) { if (src[k]) keys.push(+k); });
            }
            for (var m = 0; m < keys.length; m++) {
                var idx = keys[m];
                var val = src[idx];
                if (!val) continue;
                if (oldS < newS) {
                    var c = oldCoords(idx);
                    if (Math.abs(c[0]) <= oldS && Math.abs(c[1]) <= oldS) out[newIdx(c[0], c[1])] = val;
                } else {
                    out[idx] = val;
                }
            }
            return out;
        };
        data.improvements = migrateStore(data.improvements);
        data.roads = migrateStore(data.roads);
        if (Array.isArray(data.players)) {
            data.players.forEach(function (p) {
                if (!p) return;
                var old = p.discovered;
                var set = new Cn3SparseSet();
                var mapIdx = function (idx) {
                    if (oldS < newS && oldW) {
                        var c = oldCoords(idx);
                        if (Math.abs(c[0]) <= oldS && Math.abs(c[1]) <= oldS) set.add(newIdx(c[0], c[1]));
                    } else {
                        set.add(idx);
                    }
                };
                if (old && old._isCn3SparseSet) {
                    old.forEach(function (val, idx) { if (val) mapIdx(idx); });
                } else if (Array.isArray(old)) {
                    var step = old.length > 200000 ? 1 : 1;
                    // 旧存档为小地图稠密数组；若已是巨大稀疏数组则通过键遍历
                    if (old.length > 200000) {
                        Object.keys(old).forEach(function (k) { if (old[k]) mapIdx(+k); });
                    } else {
                        for (var q = 0; q < old.length; q += step) if (old[q]) mapIdx(q);
                    }
                } else if (old && typeof old === "object") {
                    Object.keys(old).forEach(function (k) { if (old[k]) mapIdx(+k); });
                }
                p.discovered = set;
            });
        }
        data.map = [];
        data.map_size = newS;
        data.cn3_world = {
            lazy: 1,
            size: newS,
            seed: (Math.random() * 0x7fffffff) | 0,
            legacy: legacy
        };
        data.connections = {};
        return data.cn3_world;
    };

    function convertOwn(src) {
        var out = {};
        if (!src) return out;
        if (Array.isArray(src)) {
            for (var i = 0; i < src.length; i++) if (src[i]) out[i] = src[i];
        } else if (typeof src === "object") {
            Object.keys(src).forEach(function (k) { if (src[k]) out[k] = src[k]; });
        }
        return out;
    }

    /* ---------- 4. 动态文明与探索内容定义 ---------- */
    var ARCHETYPES = [
        { key: "conquest", zh: "征服者", en: "Conquerors", descZh: "尚武好战，军队攻击更强；扩张欲旺盛", descEn: "Warlike; stronger armies and relentless expansion", template: "mongols", suffixes: [{ en: "Horde", zh: "汗国" }, { en: "Empire", zh: "帝国" }] },
        { key: "merchant", zh: "商业共和国", en: "Merchant Republics", descZh: "重商逐利，金币与贸易繁荣", descEn: "Wealthy traders; gold and commerce flourish", template: "portuguese", suffixes: [{ en: "Republic", zh: "共和国" }, { en: "Trade League", zh: "商盟" }] },
        { key: "scholar", zh: "学者议会", en: "Scholar Councils", descZh: "尊崇知识，科研与文化发达", descEn: "Devoted to science, learning and culture", template: "greeks", suffixes: [{ en: "Academy", zh: "学院" }, { en: "Scholars' Council", zh: "学者议会" }] },
        { key: "theocracy", zh: "神权国度", en: "Theocracies", descZh: "信仰虔诚，神权与秩序至上", descEn: "Devout realms ruled by faith and sacred law", template: "egyptians", suffixes: [{ en: "Theocracy", zh: "神权国" }, { en: "Holy Order", zh: "圣教团" }] },
        { key: "maritime", zh: "海洋同盟", en: "Maritime Leagues", descZh: "逐浪而生，航海与贸易见长", descEn: "Seafaring leagues skilled in navigation and trade", template: "indonesians", suffixes: [{ en: "Sea League", zh: "海洋同盟" }, { en: "Maritime Union", zh: "海盟" }] },
        { key: "nomad", zh: "游牧部族", en: "Nomad Clans", descZh: "逐水草而居，来去如风", descEn: "Swift riders of the open steppe", template: "zulus", suffixes: [{ en: "Clans", zh: "部族" }, { en: "Wandering Horde", zh: "游牧汗国" }] },
        { key: "industrial", zh: "机械公国", en: "Industrial Principalities", descZh: "精于工造，产能与建设卓越", descEn: "Master engineers with formidable production", template: "germans", suffixes: [{ en: "Principality", zh: "公国" }, { en: "Iron Union", zh: "钢铁联邦" }] },
        { key: "agrarian", zh: "丰饶王国", en: "Agrarian Kingdoms", descZh: "沃野千里，人口与粮食丰足", descEn: "Fertile lands with abundant food and people", template: "incans", suffixes: [{ en: "Kingdom", zh: "王国" }, { en: "Commonwealth", zh: "共同体" }] },
        { key: "imperial", zh: "正统帝国", en: "Imperial Dynasties", descZh: "承天受命，城防与礼制森严", descEn: "Ancient dynasties with proud defenses and rites", template: "romans", suffixes: [{ en: "Empire", zh: "帝国" }, { en: "Dynasty", zh: "王朝" }] },
        { key: "forest", zh: "秘境守护者", en: "Forest Wardens", descZh: "隐于密林，坚韧而排斥外人", descEn: "Secretive guardians of ancient woodlands", template: "aztecs", suffixes: [{ en: "Tribe", zh: "部族" }, { en: "Covenant", zh: "盟约" }] },
        { key: "star", zh: "星辰教团", en: "Astral Orders", descZh: "观星测命，信仰与奥秘交织", descEn: "Star-gazers blending faith and arcane study", template: "persians", suffixes: [{ en: "Star Court", zh: "星庭" }, { en: "Astral Order", zh: "星辰教团" }] },
        { key: "civic", zh: "城邦联盟", en: "Civic Leagues", descZh: "众城共治，均衡而富有凝聚力", descEn: "Confederacies of cities, balanced and resilient", template: "french", suffixes: [{ en: "City-State", zh: "城邦" }, { en: "Civic League", zh: "城邦联盟" }] },
        { key: "desert", zh: "沙海苏丹国", en: "Desert Sultanates", descZh: "丝路驼铃，黄金与商旅不绝", descEn: "Caravan realms rich in gold and distant trade", template: "arabians", suffixes: [{ en: "Sultanate", zh: "苏丹国" }, { en: "Emirate", zh: "酋长国" }] },
        { key: "northern", zh: "北境王国", en: "Northern Kingdoms", descZh: "凛冬锻造，攻守兼备的北国", descEn: "Hardy northern realms strong in attack and defense", template: "russians", suffixes: [{ en: "Tsardom", zh: "沙皇国" }, { en: "Kingdom", zh: "王国" }] },
        { key: "sun", zh: "烈日王朝", en: "Sun Dynasties", descZh: "烈阳崇拜，勇士与艺术家辈出", descEn: "Sun-worshipping dynasties of warriors and artists", template: "japanese", suffixes: [{ en: "Sun Empire", zh: "太阳帝国" }, { en: "Shogunate", zh: "幕府" }] },
        { key: "mystic", zh: "隐秘氏族", en: "Mystic Clans", descZh: "迷雾笼罩，行踪难测的古老氏族", descEn: "Enigmatic clans veiled in mist and legend", template: "australians", suffixes: [{ en: "Mystic Order", zh: "秘境教团" }, { en: "Secret Clan", zh: "隐秘氏族" }] }
    ];
    var PREFIXES = [
        { en: "Crimson", zh: "赤焰" }, { en: "Azure", zh: "苍蓝" }, { en: "Emerald", zh: "翡翠" },
        { en: "Obsidian", zh: "黑曜" }, { en: "Golden", zh: "黄金" }, { en: "Silver", zh: "白银" },
        { en: "Iron", zh: "钢铁" }, { en: "Jade", zh: "青玉" }, { en: "Amber", zh: "琥珀" },
        { en: "Violet", zh: "紫晶" }, { en: "Storm", zh: "风暴" }, { en: "Frost", zh: "霜雪" },
        { en: "Solar", zh: "烈日" }, { en: "Lunar", zh: "明月" }, { en: "Astral", zh: "星辰" },
        { en: "Dune", zh: "沙海" }, { en: "Tidal", zh: "潮汐" }, { en: "Ember", zh: "余烬" },
        { en: "Thunder", zh: "雷霆" }, { en: "Mist", zh: "迷雾" }, { en: "Bronze", zh: "青铜" },
        { en: "Ivory", zh: "象牙" }, { en: "Ruby", zh: "红宝石" }, { en: "Onyx", zh: "玄石" },
        { en: "Dawn", zh: "晨曦" }, { en: "Dusk", zh: "暮色" }, { en: "Verdant", zh: "翠绿" },
        { en: "Cobalt", zh: "钴蓝" }, { en: "Saffron", zh: "藏红" }, { en: "Pearl", zh: "珍珠" },
        { en: "Blood", zh: "血月" }, { en: "Cloud", zh: "云隐" }
    ];
    var CITY_SUFFIXES = [
        { en: "Citadel", zh: "王城" }, { en: "Harbor", zh: "海港" }, { en: "Highlands", zh: "高地" },
        { en: "Vale", zh: "山谷" }, { en: "Spire", zh: "尖塔" }, { en: "Bastion", zh: "要塞" },
        { en: "Crossroads", zh: "通衢" }, { en: "Oasis", zh: "绿洲" }, { en: "Bridge", zh: "桥城" },
        { en: "Watch", zh: "哨所" }, { en: "Gardens", zh: "花庭" }, { en: "Forge", zh: "熔炉城" },
        { en: "Library", zh: "书城" }, { en: "Market", zh: "集市" }, { en: "Temple", zh: "圣城" },
        { en: "Gate", zh: "关隘" }, { en: "Cove", zh: "海湾" }, { en: "Summit", zh: "云顶" },
        { en: "Meadow", zh: "草原城" }, { en: "Quarry", zh: "采石城" }
    ];
    var COLORS = [
        ["#ff6b6b", "#3b0d0d"], ["#4ecdc4", "#0b2f2c"], ["#ffe66d", "#3d3310"],
        ["#a78bfa", "#241448"], ["#60a5fa", "#0b2247"], ["#f472b6", "#3b0f26"],
        ["#34d399", "#0b3324"], ["#fb923c", "#3d1e08"], ["#c084fc", "#2b123f"],
        ["#22d3ee", "#0a2c34"], ["#e879f9", "#34103b"], ["#facc15", "#3a2e04"],
        ["#84cc16", "#1d3006"], ["#f87171", "#3b1111"], ["#38bdf8", "#0b2740"],
        ["#fbbf24", "#3b2a05"], ["#c4b5fd", "#241a4a"], ["#5eead4", "#08332e"],
        ["#fda4af", "#3b151c"], ["#93c5fd", "#0f2447"]
    ];
    var SITE_TYPES = [
        { key: "ruins", zh: "远古遗迹", en: "Ancient Ruins", icon: "fas fa-monument", reward: "gold_culture" },
        { key: "cache", zh: "遗落宝库", en: "Lost Cache", icon: "fas fa-coins", reward: "gold" },
        { key: "archive", zh: "星象书库", en: "Astral Archive", icon: "fas fa-book-open", reward: "science" },
        { key: "spring", zh: "灵泉", en: "Spirit Spring", icon: "fas fa-tint", reward: "faith_token" },
        { key: "vein", zh: "星陨矿脉", en: "Starfall Vein", icon: "fas fa-gem", reward: "gold_science" },
        { key: "shrine", zh: "神秘祭坛", en: "Mystic Shrine", icon: "fas fa-place-of-worship", reward: "culture_token" }
    ];
    var EARLY_QUESTS = [
        { id: "tiles5", zh: "探索 5 格未知区域", en: "Explore 5 unknown tiles", metric: "tiles", target: 5, reward: { gold: 60 } },
        { id: "tiles30", zh: "探索 30 格未知区域", en: "Explore 30 unknown tiles", metric: "tiles", target: 30, reward: { gold: 80, token: 1 } },
        { id: "site1", zh: "发现 1 处探索地点", en: "Discover 1 exploration site", metric: "sites", target: 1, reward: { gold: 100 } },
        { id: "civ1", zh: "发现 1 个新文明", en: "Discover 1 new civilization", metric: "civs", target: 1, reward: { gold: 160, token: 1 } },
        { id: "dispatches2", zh: "派出 2 支探索队", en: "Dispatch 2 survey parties", metric: "dispatches", target: 2, reward: { gold: 120 } },
        { id: "types2", zh: "收录 2 种文明类型", en: "Record 2 civilization types", metric: "types", target: 2, reward: { gold: 200, token: 1 } },
        { id: "tiles150", zh: "探索 150 格未知区域", en: "Explore 150 unknown tiles", metric: "tiles", target: 150, reward: { gold: 240 } },
        { id: "civ3", zh: "发现 3 个新文明", en: "Discover 3 new civilizations", metric: "civs", target: 3, reward: { gold: 300, token: 1 } }
    ];
    var MILESTONES = [10, 25, 60, 120, 250, 500, 1000, 2000, 4000, 8000, 15000, 25000, 40000, 60000, 100000];
    var DAILY_TASKS = [
        { id: "explore", zh: "今日探索 25 格", en: "Explore 25 tiles today", metric: "tiles", target: 25, reward: { gold: 60 } },
        { id: "site", zh: "今日发现 1 处地点", en: "Discover 1 site today", metric: "sites", target: 1, reward: { token: 1 } },
        { id: "dispatch", zh: "今日派出 2 支探索队", en: "Dispatch 2 parties today", metric: "dispatches", target: 2, reward: { gold: 100 } },
        { id: "civ", zh: "今日发现 1 个文明", en: "Discover 1 civilization today", metric: "civs", target: 1, reward: { gold: 120, token: 1 } }
    ];
    var INITIAL_RINGS = [60, 88, 122, 165, 220, 290, 375];
    var MAX_FRONTIER = 48;
    var TOKEN_BASE_MAX = 3;
    var TOKEN_REGEN_MS = 75000;
    var PARTY_STEP_MS = 180;
    var REVEAL_RADIUS = 1;

    function T(zh, en) {
        try { return window.cn3T ? window.cn3T(zh, en) : zh; } catch (e) { return zh; }
    }
    function isEn() {
        try { return !!(window.cn3IsEn && window.cn3IsEn()); } catch (e) { return false; }
    }
    function dateStr(d) {
        d = d || new Date();
        var y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
        return y + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
    }
    function yesterdayStr() {
        var d = new Date();
        d.setDate(d.getDate() - 1);
        return dateStr(d);
    }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function fmt(n) {
        n = Math.floor(Number(n) || 0);
        var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        return (n < 0 ? "-" : "") + s;
    }
    function regTranslation(en, zh) {
        if (!en || !zh) return;
        try {
            if (window.cnItems && typeof window.cnItems === "object") {
                if (window.cnItems[en] !== zh) {
                    window.cnItems[en] = zh;
                    window.cnItems._IDX_ = null;
                    window.cnItems._TAGGED_ = null;
                    if (window.cnItem && window.cnItem._CACHE) window.cnItem._CACHE.clear();
                }
            }
        } catch (e) { /* ignore */ }
    }
    function syncTranslations(data) {
        if (!data || !Array.isArray(data.players)) return;
        for (var i = 0; i < data.players.length; i++) {
            var p = data.players[i];
            if (!p) continue;
            if (p.cn3_nameZh && p.name) regTranslation(p.name, p.cn3_nameZh);
            if (p.cities) {
                for (var j = 0; j < p.cities.length; j++) {
                    var c = p.cities[j];
                    if (c && c.cn3_nameZh && c.name) regTranslation(c.name, c.cn3_nameZh);
                }
            }
        }
    }
    function displayCivName(p) {
        if (!p) return "";
        if (isEn()) return p.cn3_nameEn || p.name || "";
        return p.cn3_nameZh || (window.cnItem ? window.cnItem(p.name) : p.name) || "";
    }
    function displayCityName(c) {
        if (!c) return "";
        if (isEn()) return c.cn3_nameEn || c.name || "";
        return c.cn3_nameZh || (window.cnItem ? window.cnItem(c.name) : c.name) || "";
    }
    function siteDef(key) {
        for (var i = 0; i < SITE_TYPES.length; i++) if (SITE_TYPES[i].key === key) return SITE_TYPES[i];
        return SITE_TYPES[0];
    }
    function archetypeDef(key) {
        for (var i = 0; i < ARCHETYPES.length; i++) if (ARCHETYPES[i].key === key) return ARCHETYPES[i];
        return null;
    }

    /* ---------- 5. 状态与元数据 ---------- */
    var state = {
        dataRef: null,
        meta: null,
        lastTick: 0,
        lastScan: 0,
        lastUiTick: 0,
        offlineSim: false,
        offlineSummary: null,
        initializing: false,
        resumed: false,
        translationsSynced: false,
        translationsData: null,
        lastActiveWrite: 0
    };

    function defaultMeta(data) {
        var seed = (Math.random() * 0x7fffffff) | 0;
        return {
            v: 1,
            seed: seed,
            initialized: false,
            tokens: TOKEN_BASE_MAX,
            tokenMax: TOKEN_BASE_MAX,
            tokenProgress: 0,
            tokenAt: Date.now(),
            parties: [],
            nextPartyId: 1,
            autoExplore: false,
            pendingAutoAt: 0,
            stats: { tiles: 0, sites: 0, civs: 0, nativeCivs: 0, types: 0, dispatches: 0, maxDist: 0 },
            sites: [],
            siteSeen: {},
            civs: [],
            civSeen: {},
            typeCounts: {},
            typeSeen: {},
            typeList: [],
            questsDone: {},
            milestoneIdx: 0,
            milestonesDone: {},
            reserveGold: 0,
            daily: { date: dateStr(), counters: { tiles: 0, sites: 0, civs: 0, dispatches: 0 }, tasks: {} },
            streak: { last: "", count: 0 },
            usedNames: {},
            usedCityNames: {},
            spawnCount: 0,
            nextRing: 430,
            lastExploreAngle: 0,
            autoSeq: 0,
            recent: [],
            offlineEvents: [],
            introShown: false,
            lastActive: Date.now()
        };
    }

    function normalizeMeta(meta) {
        if (!meta || typeof meta !== "object") return false;
        if (!meta.stats) meta.stats = { tiles: 0, sites: 0, civs: 0, nativeCivs: 0, types: 0, dispatches: 0, maxDist: 0 };
        ["tiles", "sites", "civs", "nativeCivs", "types", "dispatches"].forEach(function (k) {
            if (typeof meta.stats[k] !== "number") meta.stats[k] = 0;
        });
        if (typeof meta.stats.maxDist !== "number") meta.stats.maxDist = 0;
        if (!Array.isArray(meta.parties)) meta.parties = [];
        if (!Array.isArray(meta.sites)) meta.sites = [];
        if (!Array.isArray(meta.civs)) meta.civs = [];
        if (!meta.siteSeen) meta.siteSeen = {};
        if (!meta.civSeen) meta.civSeen = {};
        if (!meta.typeCounts) meta.typeCounts = {};
        if (!meta.typeSeen) meta.typeSeen = {};
        if (!Array.isArray(meta.typeList)) meta.typeList = [];
        if (!meta.questsDone) meta.questsDone = {};
        if (!meta.milestonesDone) meta.milestonesDone = {};
        if (typeof meta.milestoneIdx !== "number") meta.milestoneIdx = 0;
        if (typeof meta.reserveGold !== "number") meta.reserveGold = 0;
        if (typeof meta.tokens !== "number") meta.tokens = TOKEN_BASE_MAX;
        if (typeof meta.tokenMax !== "number") meta.tokenMax = TOKEN_BASE_MAX;
        if (typeof meta.tokenProgress !== "number") meta.tokenProgress = 0;
        if (!meta.tokenAt) meta.tokenAt = Date.now();
        if (typeof meta.nextPartyId !== "number") meta.nextPartyId = 1;
        if (!meta.daily) meta.daily = { date: dateStr(), counters: { tiles: 0, sites: 0, civs: 0, dispatches: 0 }, tasks: {} };
        if (!meta.daily.counters) meta.daily.counters = { tiles: 0, sites: 0, civs: 0, dispatches: 0 };
        if (!meta.daily.tasks) meta.daily.tasks = {};
        if (!meta.streak) meta.streak = { last: "", count: 0 };
        if (!meta.usedNames) meta.usedNames = {};
        if (!meta.usedCityNames) meta.usedCityNames = {};
        if (typeof meta.spawnCount !== "number") meta.spawnCount = 0;
        if (typeof meta.nextRing !== "number") meta.nextRing = 430;
        if (!Array.isArray(meta.recent)) meta.recent = [];
        if (!Array.isArray(meta.offlineEvents)) meta.offlineEvents = [];
        if (!meta.lastActive) meta.lastActive = Date.now();
        return true;
    }

    function getGame() {
        return window.__cv3 || null;
    }
    function getDs(g) {
        if (!g) return null;
        return g.ds || (g.dataService ? g.dataService : null);
    }
    function getData(g, ds) {
        return (ds && ds.data) || (g && g.data) || null;
    }

    function ensureMeta(g) {
        var ds = getDs(g);
        var data = getData(g, ds);
        if (!ds || !data || !Array.isArray(data.players) || !data.players[0] || !data.players[0].cities || !data.players[0].cities.length) return null;
        if (state.dataRef !== data) {
            state.dataRef = data;
            state.meta = null;
            state.offlineSummary = null;
            state.resumed = false;
            state.lastTick = 0;
            state.lastScan = 0;
            state.lastUiTick = 0;
            if (window.__cn3FrontierUI && window.__cn3FrontierUI.onNewData) {
                try { window.__cn3FrontierUI.onNewData(); } catch (e) { /* ignore */ }
            }
        }
        var created = false;
        if (!data.cn3_frontier || typeof data.cn3_frontier !== "object") {
            data.cn3_frontier = defaultMeta(data);
            created = true;
            state.resumed = false;
            state.translationsSynced = false;
            state.translationsData = null;
            state.offlineSummary = null;
            state.lastTick = 0;
            state.lastScan = 0;
            if (window.__cn3FrontierUI && window.__cn3FrontierUI.onNewData) {
                try { window.__cn3FrontierUI.onNewData(); } catch (e) { /* ignore */ }
            }
        }
        var meta = data.cn3_frontier;
        normalizeMeta(meta);
        state.meta = meta;
        if (!meta.initialized) {
            state.initializing = true;
            try {
                initFrontierCivs(g, ds, data, meta);
                meta.initialized = true;
                meta.lastActive = Date.now();
            } finally {
                state.initializing = false;
            }
        } else if (!state.resumed) {
            state.resumed = true;
            try { resumeOffline(g, ds, data, meta); } catch (e) { /* ignore */ }
        }
        if (!state.translationsSynced || state.translationsData !== data) {
            state.translationsData = data;
            state.translationsSynced = true;
            syncTranslations(data);
        }
        ensureDaily(meta);
        updateTokenMax(meta);
        if (!meta.introShown) {
            meta.introShown = true;
            try {
                setTimeout(function () {
                    try {
                        if (ds && ds.toastService && ds.toastService.info) {
                            ds.toastService.info(
                                T("无垠世界已展开！点击城市页「开拓」派出探索队：前期任务与每日签到好礼相送，离线也会继续探索。",
                                    "The boundless world awaits! Tap Frontier on the city page to send a survey party — early quests and daily gifts await, and exploration continues offline."),
                                "fas fa-compass", ""
                            );
                        }
                    } catch (e) { /* ignore */ }
                }, 900);
            } catch (e2) { /* ignore */ }
        }
        return meta;
    }

    function updateTokenMax(meta) {
        var m = meta.milestonesDone ? Object.keys(meta.milestonesDone).length : 0;
        var max = TOKEN_BASE_MAX;
        if (m >= 3) max += 1;
        if (m >= 6) max += 1;
        if (m >= 10) max += 1;
        if (meta.tokenMax !== max) meta.tokenMax = max;
        if (meta.tokens > max) meta.tokens = max;
    }

    function getSpeedMult(meta) {
        var m = meta && meta.milestonesDone ? Object.keys(meta.milestonesDone).length : 0;
        return 1 + Math.min(1.5, m * 0.1);
    }

    /* ---------- 6. 奖励/事件工具 ---------- */
    function getCapital(ds) {
        try {
            var cap = ds.capital(0);
            if (cap) return cap;
        } catch (e) { /* ignore */ }
        var p = null;
        try { p = ds.player(0); } catch (e2) { p = null; }
        return p && p.cities && p.cities.length ? p.cities[0] : null;
    }

    function grantGold(g, ds, amount, summary) {
        amount = Math.floor(Number(amount) || 0);
        if (amount <= 0) return 0;
        var p = ds.player(0);
        var cities = (p && p.cities) || [];
        var given = 0;
        for (var i = 0; i < cities.length && amount > 0; i++) {
            var c = cities[i];
            var max = 10000000000;
            try { max = Number(ds.maxGold(c)) || 100; } catch (e) { max = 100; }
            var cur = Math.max(0, Number(c.gold) || 0);
            var room = Math.max(0, max - cur);
            if (room <= 0) continue;
            var add = Math.min(room, amount);
            c.gold = cur + add;
            amount -= add;
            given += add;
        }
        var banked = 0;
        if (amount > 0) {
            var meta = state.meta && state.dataRef === (ds && ds.data) ? state.meta : null;
            if (meta) {
                meta.reserveGold = (Number(meta.reserveGold) || 0) + amount;
                banked = amount;
                amount = 0;
            }
        }
        var totalCredited = given + banked;
        if (totalCredited > 0 && summary) summary.gold = (summary.gold || 0) + totalCredited;
        return totalCredited;
    }

    /* 开拓金库：当城市金库有空间时自动补入 */
    function autoUseReserve(g, ds, meta) {
        var reserve = Number(meta.reserveGold) || 0;
        if (reserve <= 0) return 0;
        var p = ds.player(0);
        var cities = (p && p.cities) || [];
        var moved = 0;
        for (var i = 0; i < cities.length && reserve > 0; i++) {
            var c = cities[i];
            var max = 100;
            try { max = Number(ds.maxGold(c)) || 100; } catch (e) { max = 100; }
            var cur = Math.max(0, Number(c.gold) || 0);
            var room = Math.max(0, max - cur);
            if (room <= 0) continue;
            var add = Math.min(room, reserve, 50);
            c.gold = cur + add;
            reserve -= add;
            moved += add;
        }
        if (moved > 0) meta.reserveGold = reserve;
        return moved;
    }

    function grantScience(g, ds, amount, summary) {
        amount = Math.floor(Number(amount) || 0);
        if (amount <= 0) return 0;
        var p = ds.player(0);
        if (!p) return 0;
        var sq = p.science_queue || (p.science_queue = []);
        var sid = sq[0];
        if (!sid || !p.sciences || !p.sciences[sid]) {
            // 尝试选择一个可用科技
            try {
                if (typeof ds.isScienceAvailable === "function") {
                    var avail = Object.keys(ds.conf.sciences).find(function (id) {
                        return !p.sciences[id] && ds.isScienceAvailable(id, p);
                    });
                    if (avail) {
                        p.sciences[avail] = { done: false, progress: 0 };
                        p.science_queue = [avail];
                        sid = avail;
                    }
                }
            } catch (e) { /* ignore */ }
        }
        if (!sid || !p.sciences || !p.sciences[sid]) {
            try { p.culture = (Number(p.culture) || 0) + amount; } catch (e2) { /* ignore */ }
            if (summary) summary.culture = (summary.culture || 0) + amount;
            return amount;
        }
        var sc = ds.conf.sciences[sid];
        var cost = 100;
        try { cost = Number(ds.scienceCost(sc, p.id)) || 100; } catch (e3) { cost = 100; }
        var ent = p.sciences[sid];
        var cap = Math.max(1, cost - 1);
        var cur = Number(ent.progress) || 0;
        var add = Math.min(amount, Math.max(0, cap - cur));
        ent.progress = cur + add;
        if (ent.progress >= cost - 0.0001 && typeof ds.discoverScience === "function") {
            try { ds.discoverScience(p.id); } catch (e4) { /* ignore */ }
        }
        if (summary) summary.science = (summary.science || 0) + add;
        return add;
    }

    function grantCulture(g, ds, amount, summary) {
        amount = Math.floor(Number(amount) || 0);
        if (amount <= 0) return 0;
        var p = ds.player(0);
        if (!p) return 0;
        p.culture = (Number(p.culture) || 0) + amount;
        if (summary) summary.culture = (summary.culture || 0) + amount;
        return amount;
    }

    function grantFaith(g, ds, amount, summary) {
        amount = Math.floor(Number(amount) || 0);
        if (amount <= 0) return 0;
        var p = ds.player(0);
        if (!p) return 0;
        p.faith = (Number(p.faith) || 0) + amount;
        if (summary) summary.faith = (summary.faith || 0) + amount;
        return amount;
    }

    function grantToken(g, ds, meta, count, summary) {
        count = Math.max(0, Math.floor(Number(count) || 0));
        if (!count) return 0;
        updateTokenMax(meta);
        var room = Math.max(0, meta.tokenMax - meta.tokens);
        var add = Math.min(room, count);
        meta.tokens += add;
        if (summary) summary.token = (summary.token || 0) + add;
        return add;
    }

    function toast(g, ds, msg, icon, link, level) {
        if (state.offlineSim) return;
        try {
            if (ds && ds.toastService) {
                var fn = ds.toastService[level || "info"] || ds.toastService.info;
                if (fn) fn.call(ds.toastService, msg, icon || "fas fa-compass", link || "");
            }
        } catch (e) { /* ignore */ }
    }

    function addRecent(meta, evt) {
        evt.at = Date.now();
        meta.recent.unshift(evt);
        if (meta.recent.length > 12) meta.recent.length = 12;
        if (state.offlineSim) meta.offlineEvents.push(evt);
    }

    function toastLinkToWorld(x, y) {
        return "/game/world?x=" + x + "&y=" + y;
    }

    /* ---------- 7. 探索地点 ---------- */
    function getSiteAt(ds, x, y) {
        var seed = (ds.data && ds.data.cn3_world && ds.data.cn3_world.seed) || 1;
        var cell = 11;
        var cx = Math.floor(x / cell);
        var cy = Math.floor(y / cell);
        var h = hash2(cx, cy, (seed ^ 0x51ed270b) >>> 0);
        if ((h % 100) >= 38) return null;
        var ox = (hash2(cx, cy, (seed ^ 0x1f2a3b4c) >>> 0)) % cell;
        var oy = (hash2(cx, cy, (seed ^ 0x7e5d4c3b) >>> 0)) % cell;
        var sx = cx * cell + ox;
        var sy = cy * cell + oy;
        if (sx !== x || sy !== y) return null;
        var type = SITE_TYPES[(h >>> 8) % SITE_TYPES.length];
        return { key: "s" + cx + "_" + cy, x: sx, y: sy, type: type };
    }

    function handleSiteDiscovery(g, ds, meta, site, opts) {
        if (!site || meta.siteSeen[site.key]) return;
        meta.siteSeen[site.key] = 1;
        meta.stats.sites += 1;
        if (meta.daily && meta.daily.counters) meta.daily.counters.sites += 1;
        var dist = Math.abs(site.x) + Math.abs(site.y);
        var tier = clamp(Math.floor(dist / 240), 0, 20);
        var td = siteDef(site.type.key);
        var gold = 25 + tier * 9;
        var sci = 8 + tier * 3;
        var cult = 4 + tier;
        var faith = 4 + tier;
        var summary = {};
        var rewardKind = td.reward;
        if (rewardKind === "gold") gold += 35;
        if (rewardKind === "gold_culture") { gold += 10; cult += 10; }
        if (rewardKind === "science") sci += 18;
        if (rewardKind === "faith_token") { faith += 12; grantToken(g, ds, meta, 1, summary); }
        if (rewardKind === "gold_science") { gold += 15; sci += 10; }
        if (rewardKind === "culture_token") { cult += 14; grantToken(g, ds, meta, 1, summary); }
        grantGold(g, ds, gold, summary);
        grantScience(g, ds, sci, summary);
        grantCulture(g, ds, cult, summary);
        grantFaith(g, ds, faith, summary);
        var entry = { key: site.key, type: site.type.key, x: site.x, y: site.y, tier: tier, at: Date.now() };
        meta.sites.push(entry);
        if (meta.sites.length > 200) meta.sites.splice(0, meta.sites.length - 200);
        addRecent(meta, { kind: "site", key: site.key, type: site.type.key, x: site.x, y: site.y });
        var name = T(td.zh, td.en);
        var parts = [];
        if (summary.gold) parts.push(T("金币 +" + fmt(summary.gold), "+" + fmt(summary.gold) + " gold"));
        if (summary.science) parts.push(T("科研 +" + fmt(summary.science), "+" + fmt(summary.science) + " science"));
        if (summary.culture) parts.push(T("文化 +" + fmt(summary.culture), "+" + fmt(summary.culture) + " culture"));
        if (summary.faith) parts.push(T("信仰 +" + fmt(summary.faith), "+" + fmt(summary.faith) + " faith"));
        if (summary.token) parts.push(T("探索令 +" + summary.token, "+" + summary.token + " survey token"));
        var msg = T("发现「" + name + "」(" + site.x + ", " + site.y + ")", "Discovered " + name + " at (" + site.x + ", " + site.y + ")");
        if (parts.length) msg += " · " + parts.join(" · ");
        if (!opts || !opts.silent) toast(g, ds, msg, td.icon, toastLinkToWorld(site.x, site.y), "success");
        if (state.offlineSim) toastLinkToWorld(site.x, site.y);
    }

    /* ---------- 8. 地块揭示钩子（由主程序 setTile 调用） ---------- */
    window.__cn3OnTileRevealed = function (ds, x, y) {
        try {
            if (state.initializing || !state.meta || state.dataRef !== (ds && ds.data)) return;
            var g = getGame();
            if (!g) return;
            var meta = state.meta;
            if (!meta || !meta.initialized) return;
            meta.stats.tiles += 1;
            if (meta.daily && meta.daily.counters) meta.daily.counters.tiles += 1;
            var dist = Math.sqrt(x * x + y * y);
            if (dist > meta.stats.maxDist) meta.stats.maxDist = dist;
            if (dist > 6) meta.lastExploreAngle = Math.atan2(y, x);
            var site = getSiteAt(ds, x, y);
            if (site && !meta.siteSeen[site.key]) {
                handleSiteDiscovery(g, ds, meta, site, { silent: state.offlineSim });
            }
        } catch (e) { /* ignore */ }
    };

    /* ---------- 9. 动态文明生成 ---------- */
    function allCities(ds) {
        try { return ds.allCities() || []; } catch (e) { return []; }
    }
    function tooCloseToCity(ds, x, y, minDist) {
        var arr = allCities(ds);
        for (var i = 0; i < arr.length; i++) {
            var c = arr[i];
            if (!c) continue;
            var dx = c.x - x, dy = c.y - y;
            if (dx * dx + dy * dy < minDist * minDist) return true;
        }
        return false;
    }
    function pickSpot(ds, dist, angle, minDist) {
        for (var attempt = 0; attempt < 24; attempt++) {
            var ang = angle + (attempt % 6) * (attempt % 2 ? -1 : 1) * 0.37;
            var dd = dist * (1 + (Math.floor(attempt / 6) * 0.07 * (attempt % 2 ? 1 : -1)));
            dd = clamp(dd, 30, WORLD_SIZE - 4);
            var x = Math.round(Math.cos(ang) * dd);
            var y = Math.round(Math.sin(ang) * dd);
            if (Math.abs(x) > WORLD_SIZE - 3 || Math.abs(y) > WORLD_SIZE - 3) continue;
            if (!tooCloseToCity(ds, x, y, minDist || 12)) return { x: x, y: y, dist: dd, angle: ang };
        }
        return null;
    }
    function uniqueCivName(meta, archetype, index, seed) {
        var pIdx = Math.abs((index + (seed % PREFIXES.length))) % PREFIXES.length;
        for (var a = 0; a < PREFIXES.length; a++) {
            var pref = PREFIXES[(pIdx + a) % PREFIXES.length];
            for (var b = 0; b < archetype.suffixes.length; b++) {
                var suf = archetype.suffixes[b];
                var en = pref.en + " " + suf.en;
                if (!meta.usedNames[en]) {
                    meta.usedNames[en] = 1;
                    return { en: en, zh: pref.zh + suf.zh, prefix: pref, suffix: suf };
                }
            }
        }
        var fallbackEn = "Frontier Realm " + (index + 1);
        var fallbackZh = "边疆王国" + (index + 1);
        meta.usedNames[fallbackEn] = 1;
        return { en: fallbackEn, zh: fallbackZh, prefix: PREFIXES[0], suffix: archetype.suffixes[0] };
    }
    function uniqueCityName(meta, nameInfo, cityIndex) {
        var pref = nameInfo.prefix;
        for (var a = 0; a < CITY_SUFFIXES.length; a++) {
            var suf = CITY_SUFFIXES[(cityIndex * 3 + a) % CITY_SUFFIXES.length];
            var en = pref.en + " " + suf.en;
            var zh = pref.zh + suf.zh;
            if (!meta.usedCityNames[en]) {
                meta.usedCityNames[en] = 1;
                return { en: en, zh: zh };
            }
        }
        var en2 = pref.en + " City " + cityIndex;
        var zh2 = pref.zh + "城" + cityIndex;
        meta.usedCityNames[en2] = 1;
        return { en: en2, zh: zh2 };
    }
    function makeFrontierPlayer(ds, data, meta, nameInfo, archetype, tier, colors) {
        var template = ds.conf.civilizations[archetype.template] || ds.conf.civilizations.greeks || Object.values(ds.conf.civilizations)[0];
        var pid = data.lastids.player++;
        var p = {
            id: pid,
            name: nameInfo.en,
            cn3_nameEn: nameInfo.en,
            cn3_nameZh: nameInfo.zh,
            civ_id: archetype.template,
            color: colors[0],
            color2: colors[1],
            cn3_frontier: 1,
            cn3_archetype: archetype.key,
            cn3_tier: tier,
            culture: 0,
            faith: 0,
            progress: 0,
            orientation: -75,
            sciences: {},
            science_queue: [],
            policies: { groups: [], policies: [] },
            powers: {},
            deity: "",
            appreciation: {},
            influence: {},
            promotion_cooldown: {},
            discovered: new Cn3SparseSet(),
            cities: [],
            civ_cities: 0
        };
        try {
            var startRel = template && typeof template.starting_relations === "number" ? template.starting_relations : 50;
            p.appreciation[0] = startRel;
            p.influence[0] = 0;
        } catch (e) { /* ignore */ }
        var sciKeys = Object.keys(ds.conf.sciences || {});
        for (var i = 0; i < sciKeys.length; i++) {
            var sc = ds.conf.sciences[sciKeys[i]];
            if (!sc) continue;
            if (sc.rank <= tier && sciKeys[i] !== "singularity") p.sciences[sciKeys[i]] = { done: true, progress: 0 };
        }
        return p;
    }
    function addFrontierCity(ds, data, meta, player, nameInfo, x, y, tier, isCapital) {
        var cid = data.lastids.city++;
        var cname = uniqueCityName(meta, nameInfo, isCapital ? 0 : player.cities.length);
        regTranslation(cname.en, cname.zh);
        var city = {
            id: cid,
            name: cname.en,
            cn3_nameEn: cname.en,
            cn3_nameZh: cname.zh,
            x: x,
            y: y,
            food: 0,
            gold: 0,
            bonus: "",
            ownerid: player.id,
            rightful_ownerid: player.id,
            capital: !!isCapital,
            citizens: { idle: 1, farmers: 0, builders: 0, merchants: 0, scientists: 0, artists: 0, priests: 0 },
            autoassign: true,
            autoassign_options: { priority: ["farmers", "builders", "scientists", "merchants", "artists"] },
            buildings: {},
            building_queue: [],
            troops: {},
            troops_progress: {},
            troop_queue: [],
            cn3_frontier: 1
        };
        try {
            if (typeof ds.applyNodeCity === "function") ds.applyNodeCity(player, city, tier, true);
        } catch (e) { /* ignore */ }
        city.capital = !!isCapital;
        city.ownerid = player.id;
        city.rightful_ownerid = player.id;
        if (!city.troops || !Object.keys(city.troops).length) {
            city.troops = { warrior: 10 + tier * 5 };
        }
        if (tier < 4 && city.troops.governor) delete city.troops.governor;
        player.cities.push(city);
        player.civ_cities = player.cities.length;
        return city;
    }
    function spawnFrontierCivAt(g, ds, data, meta, distance, angle, opts) {
        if (meta.spawnCount >= MAX_FRONTIER) return null;
        opts = opts || {};
        var spot = pickSpot(ds, distance, angle, 12);
        if (!spot) return null;
        var idx = meta.spawnCount;
        var archetype = ARCHETYPES[(idx + (meta.seed % ARCHETYPES.length)) % ARCHETYPES.length];
        var seed = meta.seed || 1;
        var nameInfo = uniqueCivName(meta, archetype, idx, seed);
        regTranslation(nameInfo.en, nameInfo.zh);
        var tier = opts.tier != null ? opts.tier : clamp(Math.floor((distance - 40) / 80), 0, 20);
        var colors = COLORS[(idx + (seed % COLORS.length)) % COLORS.length];
        var p = makeFrontierPlayer(ds, data, meta, nameInfo, archetype, tier, colors);
        data.players.push(p);
        var cap = addFrontierCity(ds, data, meta, p, nameInfo, spot.x, spot.y, tier, true);
        var extra = 0;
        if (tier >= 4) extra++;
        if (tier >= 9) extra++;
        if (tier >= 15) extra++;
        for (var e = 0; e < extra; e++) {
            var ex = null, ey = null;
            for (var t = 0; t < 12; t++) {
                var a = Math.random() * Math.PI * 2;
                var r = 7 + Math.random() * 12;
                var nx = Math.round(spot.x + Math.cos(a) * r);
                var ny = Math.round(spot.y + Math.sin(a) * r);
                if (Math.abs(nx) > WORLD_SIZE - 2 || Math.abs(ny) > WORLD_SIZE - 2) continue;
                if (!tooCloseToCity(ds, nx, ny, 7)) { ex = nx; ey = ny; break; }
            }
            if (ex !== null) addFrontierCity(ds, data, meta, p, nameInfo, ex, ey, tier, false);
        }
        meta.spawnCount += 1;
        if (typeof opts.onSpawn === "function") opts.onSpawn(p, cap, archetype, tier);
        return { player: p, capital: cap, archetype: archetype, tier: tier, spot: spot, nameInfo: nameInfo };
    }
    function initFrontierCivs(g, ds, data, meta) {
        // 已有动态文明（例如旧版本的半初始化）时只补足初始数量
        var existingFrontier = (data.players || []).filter(function (p) { return p && p.cn3_frontier; }).length;
        var already = Math.min(existingFrontier, INITIAL_RINGS.length);
        for (var i = already; i < INITIAL_RINGS.length; i++) {
            var angle = ((i * 137.508 + (meta.seed % 360)) % 360) * Math.PI / 180;
            var res = spawnFrontierCivAt(g, ds, data, meta, INITIAL_RINGS[i], angle, {
                onSpawn: function (p, cap, arch, tier) {
                    // 初始邻近文明已在中心附近生成
                }
            });
            if (!res) {
                // 碰撞时尝试另一角度
                for (var k = 0; k < 6 && !res; k++) {
                    res = spawnFrontierCivAt(g, ds, data, meta, INITIAL_RINGS[i], angle + (k + 1) * 0.7, {});
                }
            }
        }
        meta.spawnCount = Math.max(meta.spawnCount, INITIAL_RINGS.length);
        meta.nextRing = 435;
        try { ds.cityCache(); } catch (e) { /* ignore */ }
    }

    function maybeSpawnFrontierCivs(g, ds, data, meta) {
        if (!meta || !meta.initialized) return;
        if (meta.spawnCount >= MAX_FRONTIER) return;
        var guard = 0;
        while (meta.spawnCount < MAX_FRONTIER && meta.stats.maxDist >= meta.nextRing && guard < 2) {
            guard++;
            var dist = Math.min(WORLD_SIZE - 12, meta.nextRing);
            var baseAng = meta.lastExploreAngle;
            if (!isFinite(baseAng)) baseAng = Math.random() * Math.PI * 2;
            var jitter = (Math.random() * 1.6 - 0.8);
            var res = spawnFrontierCivAt(g, ds, data, meta, dist, baseAng + jitter, {});
            if (!res) res = spawnFrontierCivAt(g, ds, data, meta, dist, baseAng + jitter + 1.2, {});
            meta.nextRing += 42 + (meta.spawnCount % 4) * 7;
            if (meta.nextRing > WORLD_SIZE - 5) meta.nextRing = WORLD_SIZE - 5;
        }
    }

    /* ---------- 10. 文明发现、任务、里程碑、每日 ---------- */
    function ensureDaily(meta) {
        var today = dateStr();
        if (!meta.daily || meta.daily.date !== today) {
            meta.daily = { date: today, counters: { tiles: 0, sites: 0, civs: 0, dispatches: 0 }, tasks: {} };
        }
        if (!meta.daily.counters) meta.daily.counters = { tiles: 0, sites: 0, civs: 0, dispatches: 0 };
        if (!meta.daily.tasks) meta.daily.tasks = {};
    }

    function checkCivilizationDiscoveries(g, ds, meta, opts) {
        opts = opts || {};
        var players = (ds.data && ds.data.players) || [];
        var p0 = ds.player(0);
        for (var i = 0; i < players.length; i++) {
            var p = players[i];
            if (!p || p.id === 0 || p.id === 1 || !p.cities || !p.cities.length) continue;
            if (meta.civSeen[p.id]) continue;
            var cityHit = null;
            for (var j = 0; j < p.cities.length; j++) {
                var c = p.cities[j];
                if (c && ds.isDiscovered(0, c.x, c.y)) { cityHit = c; break; }
            }
            if (!cityHit) continue;
            meta.civSeen[p.id] = 1;
            var entry = {
                id: p.id,
                nameEn: p.cn3_nameEn || p.name || "",
                nameZh: p.cn3_nameZh || (window.cnItem ? window.cnItem(p.name) : p.name) || "",
                archetype: p.cn3_archetype || "",
                tier: p.cn3_tier || 0,
                frontier: !!p.cn3_frontier,
                x: cityHit.x,
                y: cityHit.y,
                at: Date.now()
            };
            meta.civs.push(entry);
            meta.stats.civs += 1;
            if (!entry.frontier) meta.stats.nativeCivs += 1;
            if (meta.daily && meta.daily.counters) meta.daily.counters.civs += 1;
            var summary = {};
            var dist = Math.abs(cityHit.x) + Math.abs(cityHit.y);
            var tier = clamp(Math.floor(dist / 240), 0, 20);
            grantGold(g, ds, 70 + tier * 10, summary);
            grantScience(g, ds, 12 + tier * 4, summary);
            var firstType = false;
            if (entry.archetype) {
                meta.typeCounts[entry.archetype] = (Number(meta.typeCounts[entry.archetype]) || 0) + 1;
                if (!meta.typeSeen[entry.archetype]) {
                    meta.typeSeen[entry.archetype] = 1;
                    meta.typeList.push(entry.archetype);
                    meta.stats.types += 1;
                    firstType = true;
                    grantToken(g, ds, meta, 1, summary);
                    grantGold(g, ds, 60, summary);
                }
            }
            try {
                if (p.id > 1 && typeof ds.haveRelation === "function" && !ds.haveRelation(0, p.id) && typeof ds.checkNewCiv === "function") {
                    ds.checkNewCiv(p0, [cityHit.x, cityHit.y]);
                }
            } catch (e) { /* ignore */ }
            if (state.offlineSim) {
                var msgOff = T("发现文明：" + entry.nameZh, "Civilization discovered: " + entry.nameEn);
                toastLinkToWorld(cityHit.x, cityHit.y);
                (meta._offlineMessages || (meta._offlineMessages = [])).push(msgOff);
            } else {
                var label = isEn() ? entry.nameEn : (entry.nameZh || (window.cnItem ? window.cnItem(entry.nameEn) : entry.nameEn));
                var msg = T("首次发现文明「" + label + "」", "First contact: " + label);
                if (entry.archetype) {
                    var arch = archetypeDef(entry.archetype);
                    if (arch) msg += " · " + T(arch.zh, arch.en);
                }
                if (firstType) msg += T(" · 新类型收录！", " · New type recorded!");
                var parts = [];
                if (summary.gold) parts.push(T("金币 +" + fmt(summary.gold), "+" + fmt(summary.gold) + " gold"));
                if (summary.science) parts.push(T("科研 +" + fmt(summary.science), "+" + fmt(summary.science) + " science"));
                if (summary.token) parts.push(T("探索令 +" + summary.token, "+" + summary.token + " survey token"));
                if (parts.length) msg += " · " + parts.join(" · ");
                toast(g, ds, msg, "fas fa-flag", toastLinkToWorld(cityHit.x, cityHit.y), "success");
            }
            addRecent(meta, { kind: "civ", id: p.id, nameEn: entry.nameEn, nameZh: entry.nameZh, archetype: entry.archetype, x: cityHit.x, y: cityHit.y });
        }
    }

    function applyReward(g, ds, meta, reward, summary) {
        if (!reward) return;
        if (reward.gold) grantGold(g, ds, reward.gold, summary);
        if (reward.token) grantToken(g, ds, meta, reward.token, summary);
        if (reward.science) grantScience(g, ds, reward.science, summary);
        if (reward.culture) grantCulture(g, ds, reward.culture, summary);
        if (reward.faith) grantFaith(g, ds, reward.faith, summary);
    }
    function rewardText(reward) {
        var parts = [];
        if (!reward) return "";
        if (reward.gold) parts.push(T("金币 +" + fmt(reward.gold), "+" + fmt(reward.gold) + " gold"));
        if (reward.token) parts.push(T("探索令 +" + reward.token, "+" + reward.token + " survey token"));
        if (reward.science) parts.push(T("科研 +" + reward.science, "+" + reward.science + " science"));
        if (reward.culture) parts.push(T("文化 +" + reward.culture, "+" + reward.culture + " culture"));
        if (reward.faith) parts.push(T("信仰 +" + reward.faith, "+" + reward.faith + " faith"));
        return parts.join(" · ");
    }

    function checkQuestsAndMilestones(g, ds, meta) {
        var stats = meta.stats;
        // 前期任务（自动发放，鼓励早期探索）
        for (var i = 0; i < EARLY_QUESTS.length; i++) {
            var q = EARLY_QUESTS[i];
            if (meta.questsDone[q.id]) continue;
            var val = Number(stats[q.metric]) || 0;
            if (val >= q.target) {
                meta.questsDone[q.id] = 1;
                var summary = {};
                applyReward(g, ds, meta, q.reward, summary);
                addRecent(meta, { kind: "quest", id: q.id, reward: q.reward });
                if (!state.offlineSim) {
                    toast(g, ds, T("开拓任务完成：" + q.zh + " → " + rewardText(q.reward), "Frontier quest complete: " + q.en + " → " + rewardText(q.reward)), "fas fa-check-circle", "", "success");
                } else if (meta._offlineMessages) {
                    meta._offlineMessages.push(T("任务完成：" + q.zh, "Quest complete: " + q.en));
                }
            }
        }
        // 里程碑
        var guard = 0;
        while (meta.milestoneIdx < MILESTONES.length && guard < MILESTONES.length) {
            guard++;
            var threshold = MILESTONES[meta.milestoneIdx];
            if (stats.tiles < threshold) break;
            var midx = meta.milestoneIdx;
            meta.milestonesDone[midx] = 1;
            var reward = { gold: 60 + midx * 35 };
            if (midx % 2 === 1) reward.token = 1;
            if (midx % 3 === 2) reward.science = 20 + midx * 5;
            var sum2 = {};
            applyReward(g, ds, meta, reward, sum2);
            meta.milestoneIdx += 1;
            updateTokenMax(meta);
            addRecent(meta, { kind: "milestone", idx: midx, threshold: threshold, reward: reward });
            if (!state.offlineSim) {
                var bonus = T("探索里程碑 " + fmt(threshold) + " 格达成！", "Exploration milestone " + fmt(threshold) + " tiles reached!");
                toast(g, ds, bonus + " → " + rewardText(reward), "fas fa-award", "", "success");
            } else if (meta._offlineMessages) {
                meta._offlineMessages.push(T("里程碑 " + fmt(threshold) + " 格达成", "Milestone " + fmt(threshold) + " tiles reached"));
            }
        }
        // 每日任务
        ensureDaily(meta);
        for (var d = 0; d < DAILY_TASKS.length; d++) {
            var task = DAILY_TASKS[d];
            if (meta.daily.tasks[task.id]) continue;
            var cur = Number(meta.daily.counters[task.metric]) || 0;
            if (cur >= task.target) {
                meta.daily.tasks[task.id] = 1;
                var sum3 = {};
                applyReward(g, ds, meta, task.reward, sum3);
                addRecent(meta, { kind: "daily", id: task.id, reward: task.reward });
                if (!state.offlineSim) {
                    toast(g, ds, T("每日任务完成：" + task.zh + " → " + rewardText(task.reward), "Daily task complete: " + task.en + " → " + rewardText(task.reward)), "fas fa-calendar-check", "", "success");
                } else if (meta._offlineMessages) {
                    meta._offlineMessages.push(T("每日任务完成：" + task.zh, "Daily task complete: " + task.en));
                }
            }
        }
    }

    /* ---------- 11. 探索令与探索队 ---------- */
    function updateTokens(meta, now, summary) {
        updateTokenMax(meta);
        if (!meta.tokenAt) meta.tokenAt = now;
        if (meta.tokens >= meta.tokenMax) {
            meta.tokens = meta.tokenMax;
            meta.tokenProgress = 0;
            meta.tokenAt = now;
            return;
        }
        var elapsed = Math.max(0, now - meta.tokenAt);
        var total = (Number(meta.tokenProgress) || 0) + elapsed;
        if (total >= TOKEN_REGEN_MS) {
            var gain = Math.floor(total / TOKEN_REGEN_MS);
            var before = meta.tokens;
            meta.tokens = Math.min(meta.tokenMax, meta.tokens + gain);
            total = meta.tokens >= meta.tokenMax ? 0 : total % TOKEN_REGEN_MS;
            if (summary && meta.tokens > before) summary.token = (summary.token || 0) + (meta.tokens - before);
        }
        meta.tokenProgress = total;
        meta.tokenAt = now;
    }

    var DIRS = [
        [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]
    ];

    function setPartyLine(party, tx, ty) {
        var x = party.x, y = party.y;
        party.targetX = tx;
        party.targetY = ty;
        var dx = Math.abs(tx - x);
        var dy = -Math.abs(ty - y);
        party._sx = x < tx ? 1 : -1;
        party._sy = y < ty ? 1 : -1;
        party._dx = dx;
        party._dy = dy;
        party._err = dx + dy;
        party.totalSteps = Math.max(Math.abs(tx - x), Math.abs(ty - y));
    }

    function pickAutoTarget(ds, meta, originX, originY) {
        meta.autoSeq = (Number(meta.autoSeq) || 0) + 1;
        // 黄金角分布，保证自动探索逐步覆盖各个方向
        var angle = ((meta.autoSeq * 137.508 + (meta.seed % 360)) % 360) * Math.PI / 180;
        var dx = Math.cos(angle), dy = Math.sin(angle);
        var lim = WORLD_SIZE - 2;
        var tx = 1e9, ty = 1e9;
        if (dx > 0.0001) tx = (lim - originX) / dx;
        else if (dx < -0.0001) tx = (-lim - originX) / dx;
        if (dy > 0.0001) ty = (lim - originY) / dy;
        else if (dy < -0.0001) ty = (-lim - originY) / dy;
        var t = Math.max(1, Math.min(tx, ty));
        if (!isFinite(t)) t = 1;
        var ox = clamp(Math.round(originX + dx * t), -WORLD_SIZE + 1, WORLD_SIZE - 1);
        var oy = clamp(Math.round(originY + dy * t), -WORLD_SIZE + 1, WORLD_SIZE - 1);
        if (ox === originX && oy === originY) { ox = originX; oy = WORLD_SIZE - 1; }
        return { x: ox, y: oy };
    }

    function sendSurveyAt(g, mode, opts) {
        var ds = getDs(g);
        var data = getData(g, ds);
        var meta = ensureMeta(g);
        if (!meta) return { ok: false, message: T("尚未进入游戏", "Game not started") };
        opts = opts || {};
        var now = Date.now();
        updateTokens(meta, now);
        if (meta.tokens < 1) {
            var remain = Math.max(0, TOKEN_REGEN_MS - (meta.tokenProgress || 0));
            var sec = Math.ceil(remain / 1000);
            return { ok: false, message: T("探索令不足，下枚探索令还需 " + sec + " 秒", "No survey tokens left; next token in " + sec + "s") };
        }
        var cap = getCapital(ds);
        if (!cap) return { ok: false, message: T("没有可用城市", "No city available") };
        var ox = cap.x, oy = cap.y;
        var tx, ty;
        if (typeof mode === "number" && mode >= 0 && mode < 8) {
            var dir = DIRS[mode];
            var dx = dir[0], dy = dir[1];
            var lim = WORLD_SIZE - 2;
            var best = 1e9;
            if (dx > 0) best = Math.min(best, (lim - ox) / dx);
            else if (dx < 0) best = Math.min(best, (-lim - ox) / dx);
            if (dy > 0) best = Math.min(best, (lim - oy) / dy);
            else if (dy < 0) best = Math.min(best, (-lim - oy) / dy);
            if (!isFinite(best) || best <= 0) best = 0;
            tx = clamp(Math.round(ox + dx * best), -WORLD_SIZE + 1, WORLD_SIZE - 1);
            ty = clamp(Math.round(oy + dy * best), -WORLD_SIZE + 1, WORLD_SIZE - 1);
            if (tx === ox && ty === oy) return { ok: false, message: T("已经位于世界尽头", "Already at the world's edge") };
        } else {
            var target = pickAutoTarget(ds, meta, ox, oy);
            tx = target.x;
            ty = target.y;
        }
        meta.tokens -= 1;
        if (meta.tokens === meta.tokenMax - 1 && meta.tokenProgress <= 0) meta.tokenAt = now;
        var party = {
            id: meta.nextPartyId++,
            x: ox,
            y: oy,
            originX: ox,
            originY: oy,
            targetX: tx,
            targetY: ty,
            mode: typeof mode === "number" && mode >= 0 && mode < 8 ? mode : -1,
            steps: 0,
            revealed: 0,
            acc: 0,
            born: Date.now()
        };
        setPartyLine(party, tx, ty);
        meta.parties.push(party);
        meta.stats.dispatches += 1;
        if (meta.daily && meta.daily.counters) meta.daily.counters.dispatches += 1;
        if (!opts.autoRedeploy) {
            var dirName = (typeof mode === "number" && mode >= 0 && mode < 8)
                ? T(["北", "东北", "东", "东南", "南", "西南", "西", "西北"][mode], ["North", "Northeast", "East", "Southeast", "South", "Southwest", "West", "Northwest"][mode])
                : T("自动探索", "Auto Explore");
            addRecent(meta, { kind: "party", dir: dirName, x: tx, y: ty });
            if (!state.offlineSim) {
                toast(g, ds, T("探索队出发：" + dirName + "，目标 (" + tx + ", " + ty + ")", "Survey party dispatched: " + dirName + ", target (" + tx + ", " + ty + ")"), "fas fa-compass", toastLinkToWorld(ox, oy), "info");
            }
        }
        return { ok: true, party: party, message: T("探索队已出发", "Survey party dispatched") };
    }

    function recallSurvey(g, id) {
        var meta = ensureMeta(g);
        if (!meta) return;
        for (var i = 0; i < meta.parties.length; i++) {
            if (meta.parties[i].id === id) {
                var p = meta.parties.splice(i, 1)[0];
                addRecent(meta, { kind: "recall", x: p.x, y: p.y });
                return true;
            }
        }
        return false;
    }

    function finishParty(g, ds, meta, party) {
        var idx = meta.parties.indexOf(party);
        if (idx >= 0) meta.parties.splice(idx, 1);
        addRecent(meta, { kind: "arrive", x: party.x, y: party.y });
        var bonus = { gold: 15 + Math.floor(Math.min(150, Math.hypot(party.targetX - party.originX, party.targetY - party.originY) / 12)) };
        applyReward(g, ds, meta, bonus, null);
        if (!state.offlineSim) {
            toast(g, ds, T("探索队抵达 (" + party.x + ", " + party.y + ")，完成本次探索！", "Survey party reached (" + party.x + ", " + party.y + ") and completed its expedition!"), "fas fa-map-marked-alt", toastLinkToWorld(party.x, party.y), "success");
        } else if (meta._offlineMessages) {
            meta._offlineMessages.push(T("探索队抵达 (" + party.x + ", " + party.y + ")", "Survey party reached (" + party.x + ", " + party.y + ")"));
        }
        if (meta.autoExplore && meta.tokens > 0) meta.pendingAutoAt = Date.now() + 600;
    }

    function stepParty(g, ds, meta, party) {
        if (!party) return;
        if (party.x === party.targetX && party.y === party.targetY) {
            finishParty(g, ds, meta, party);
            return;
        }
        var e2 = 2 * (party._err || 0);
        var moved = false;
        if (e2 >= party._dy) {
            if (party.x !== party.targetX) { party._err += party._dy; party.x += party._sx; moved = true; }
        }
        if (e2 <= party._dx) {
            if (party.y !== party.targetY) { party._err += party._dx; party.y += party._sy; moved = true; }
        }
        if (!moved) {
            // 容错：向目标移动
            if (party.x !== party.targetX) party.x += party.x < party.targetX ? 1 : -1;
            else if (party.y !== party.targetY) party.y += party.y < party.targetY ? 1 : -1;
        }
        party.x = clamp(party.x, -WORLD_SIZE, WORLD_SIZE);
        party.y = clamp(party.y, -WORLD_SIZE, WORLD_SIZE);
        party.steps = (party.steps || 0) + 1;
        var p0 = ds.player(0);
        if (p0) {
            var before = (p0.discovered && p0.discovered.size) || 0;
            for (var ox = -REVEAL_RADIUS; ox <= REVEAL_RADIUS; ox++) {
                for (var oy = -REVEAL_RADIUS; oy <= REVEAL_RADIUS; oy++) {
                    var rx = party.x + ox;
                    var ry = party.y + oy;
                    if (rx < -WORLD_SIZE || rx > WORLD_SIZE || ry < -WORLD_SIZE || ry > WORLD_SIZE) continue;
                    if (!ds.isDiscovered(0, rx, ry)) ds.setTile(p0, rx, ry, true);
                }
            }
            var after = (p0.discovered && p0.discovered.size) || 0;
            party.revealed = (party.revealed || 0) + Math.max(0, after - before);
        }
        if (party.x === party.targetX && party.y === party.targetY) finishParty(g, ds, meta, party);
    }

    function resumeOffline(g, ds, data, meta) {
        var now = Date.now();
        var last = Number(meta.lastActive) || now;
        var elapsed = Math.max(0, now - last);
        if (elapsed < 3000) { meta.lastActive = now; return; }
        elapsed = Math.min(elapsed, 6 * 3600 * 1000);
        var summary = { gold: 0, science: 0, culture: 0, faith: 0, token: 0, tiles: 0, sites: 0, civs: 0 };
        var beforeTiles = meta.stats.tiles || 0;
        state.offlineSim = true;
        meta.offlineEvents = [];
        meta._offlineMessages = [];
        try {
            updateTokens(meta, now, summary);
            if (meta.parties.length) {
                var speed = getSpeedMult(meta);
                var stepMs = PARTY_STEP_MS / Math.max(0.5, speed);
                var maxSteps = Math.min(500, Math.floor(elapsed / stepMs));
                var totalLeft = maxSteps;
                for (var i = 0; i < meta.parties.slice().length && totalLeft > 0; i++) {
                    var party = meta.parties[i];
                    if (!party) continue;
                    var left = Math.min(totalLeft, 320);
                    while (left > 0 && meta.parties.indexOf(party) !== -1) {
                        stepParty(g, ds, meta, party);
                        left--;
                        totalLeft--;
                    }
                }
            }
            checkCivilizationDiscoveries(g, ds, meta, { offline: true });
            checkQuestsAndMilestones(g, ds, meta);
            meta.stats.tiles = meta.stats.tiles || 0;
            summary.tiles = Math.max(0, (meta.stats.tiles || 0) - beforeTiles);
            summary.sites = (meta.offlineEvents || []).filter(function (e) { return e.kind === "site"; }).length;
            summary.civs = (meta.offlineEvents || []).filter(function (e) { return e.kind === "civ"; }).length;
        } finally {
            state.offlineSim = false;
        }
        meta.lastActive = now;
        var messages = meta._offlineMessages || [];
        meta._offlineMessages = [];
        meta.offlineEvents = [];
        var gainedAny = summary.tiles > 0 || summary.gold > 0 || summary.science > 0 || summary.token > 0 || messages.length > 0;
        if (gainedAny) {
            var secs = Math.floor(elapsed / 1000);
            var h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60);
            var timeTxt = T((h ? h + " 小时 " : "") + m + " 分钟", (h ? h + "h " : "") + m + "m");
            var parts = [];
            if (summary.tiles) parts.push(T("探索 " + fmt(summary.tiles) + " 格", fmt(summary.tiles) + " tiles"));
            if (summary.sites) parts.push(T("地点 " + summary.sites, summary.sites + " sites"));
            if (summary.civs) parts.push(T("文明 " + summary.civs, summary.civs + " civilizations"));
            if (summary.gold) parts.push(T("金币 +" + fmt(summary.gold), "+" + fmt(summary.gold) + " gold"));
            if (summary.science) parts.push(T("科研 +" + fmt(summary.science), "+" + fmt(summary.science) + " science"));
            if (summary.token) parts.push(T("探索令 +" + summary.token, "+" + summary.token + " survey tokens"));
            var msg = T("离线开拓 " + timeTxt + "：", "Offline exploration for " + timeTxt + ": ") + (parts.length ? parts.join(" · ") : T("探索队继续前进中", "survey parties kept moving"));
            setTimeout(function () {
                try { if (ds.toastService && ds.toastService.info) ds.toastService.info(msg, "fas fa-clock", ""); } catch (e) { /* ignore */ }
            }, 900);
        }
    }

    /* ---------- 12. 主循环与对外接口 ---------- */
    function tick() {
        var g = getGame();
        if (!g) return;
        var ds = getDs(g);
        var data = getData(g, ds);
        if (!ds || !data) return;
        var meta = ensureMeta(g);
        if (!meta) return;
        var now = Date.now();
        updateTokens(meta, now);
        ensureDaily(meta);
        autoUseReserve(g, ds, meta);
        maybeSpawnFrontierCivs(g, ds, data, meta);
        if (!data.pause) {
            if (!state.lastTick) state.lastTick = now;
            var dt = Math.min(2000, Math.max(0, now - state.lastTick));
            state.lastTick = now;
            var speed = getSpeedMult(meta);
            var stepMs = PARTY_STEP_MS / Math.max(0.5, speed);
            var list = meta.parties.slice();
            for (var i = 0; i < list.length; i++) {
                var party = list[i];
                if (meta.parties.indexOf(party) === -1) continue;
                party.acc = (party.acc || 0) + dt;
                var guard = 0;
                while (party.acc >= stepMs && guard < 3) {
                    party.acc -= stepMs;
                    guard++;
                    if (meta.parties.indexOf(party) === -1) break;
                    stepParty(g, ds, meta, party);
                }
            }
            if (meta.autoExplore && meta.parties.length === 0 && meta.tokens > 0 && now >= (meta.pendingAutoAt || 0)) {
                meta.pendingAutoAt = now + 900;
                sendSurveyAt(g, -1, { autoRedeploy: true });
            }
        } else {
            state.lastTick = now;
        }
        if (now - (state.lastScan || 0) > 350) {
            state.lastScan = now;
            checkCivilizationDiscoveries(g, ds, meta, {});
            checkQuestsAndMilestones(g, ds, meta);
        }
        if (now - (state.lastActiveWrite || 0) > 1000) {
            state.lastActiveWrite = now;
            meta.lastActive = now;
        }
    }

    function setAutoExplore(on) {
        var g = getGame();
        var meta = g ? ensureMeta(g) : null;
        if (!meta) return false;
        meta.autoExplore = !!on;
        if (meta.autoExplore && meta.tokens > 0 && meta.parties.length === 0) {
            meta.pendingAutoAt = 0;
        }
        return meta.autoExplore;
    }

    function claimDaily(g) {
        var ds = getDs(g);
        var meta = ensureMeta(g);
        if (!meta || !ds) return { ok: false };
        var today = dateStr();
        var s = meta.streak || (meta.streak = { last: "", count: 0 });
        if (s.last === today) return { ok: false, message: T("今日已领取", "Already claimed today") };
        var count = s.last === yesterdayStr() ? (Number(s.count) || 0) + 1 : 1;
        s.last = today;
        s.count = count;
        var p = ds.player(0);
        var rank = 0;
        try { rank = Number(ds.currentScienceRank(0)) || 0; } catch (e) { rank = 0; }
        var cities = (p && p.cities) ? p.cities.length : 1;
        var reward = {
            gold: 60 + Math.min(240, rank * 12 + cities * 8 + Math.min(80, count * 8)),
            token: 1
        };
        var summary = {};
        applyReward(g, ds, meta, reward, summary);
        addRecent(meta, { kind: "dailyClaim", count: count, reward: reward });
        toast(g, ds, T("每日开拓礼已领取（连续 " + count + " 天）：" + rewardText(reward), "Daily frontier gift claimed (streak " + count + " days): " + rewardText(reward)), "fas fa-gift", "", "success");
        return { ok: true, count: count, reward: reward, summary: summary };
    }

    function getProgressView(g) {
        var ds = getDs(g);
        var meta = g ? ensureMeta(g) : null;
        if (!meta) return null;
        var now = Date.now();
        updateTokens(meta, now);
        var nextIdx = meta.milestoneIdx;
        var next = nextIdx < MILESTONES.length ? MILESTONES[nextIdx] : null;
        var tiles = meta.stats.tiles || 0;
        var progress = next ? clamp(tiles / next, 0, 1) : 1;
        var remaining = next ? Math.max(0, next - tiles) : 0;
        var nextReward = next != null ? { gold: 60 + nextIdx * 35, token: nextIdx % 2 === 1 ? 1 : 0, science: nextIdx % 3 === 2 ? 20 + nextIdx * 5 : 0 } : null;
        return {
            meta: meta,
            tokens: meta.tokens,
            tokenMax: meta.tokenMax,
            tokenMsLeft: meta.tokens >= meta.tokenMax ? 0 : Math.max(0, TOKEN_REGEN_MS - (meta.tokenProgress || 0)),
            speedMult: getSpeedMult(meta),
            nextMilestone: next,
            progress: progress,
            remaining: remaining,
            nextReward: nextReward,
            milestoneIdx: nextIdx
        };
    }

    window.__cn3_frontier = {
        sparseSet: Cn3SparseSet,
        ensure: function () { var g = getGame(); return g ? ensureMeta(g) : null; },
        tick: tick,
        sendSurvey: function (mode) {
            var g = getGame();
            return g ? sendSurveyAt(g, typeof mode === "number" ? mode : -1, {}) : { ok: false };
        },
        recall: function (id) { var g = getGame(); return g ? recallSurvey(g, id) : false; },
        setAuto: setAutoExplore,
        claimDaily: function () { var g = getGame(); return g ? claimDaily(g) : { ok: false }; },
        progress: function () { var g = getGame(); return g ? getProgressView(g) : null; },
        spawnFrontierAt: function (distance, angle) {
            var g = getGame();
            var ds = g && getDs(g);
            var data = g && getData(g, ds);
            var meta = g ? ensureMeta(g) : null;
            if (!ds || !data || !meta) return null;
            return spawnFrontierCivAt(g, ds, data, meta, distance, angle, {});
        },
        sites: SITE_TYPES,
        archetypes: ARCHETYPES,
        quests: EARLY_QUESTS,
        dailyTasks: DAILY_TASKS,
        milestones: MILESTONES,
        constants: { WORLD_SIZE: WORLD_SIZE, TOKEN_REGEN_MS: TOKEN_REGEN_MS, PARTY_STEP_MS: PARTY_STEP_MS, MAX_FRONTIER: MAX_FRONTIER },
        displayCivName: displayCivName,
        displayCityName: displayCityName,
        siteDef: siteDef,
        archetypeDef: archetypeDef,
        rewardText: rewardText,
        state: state
    };

    setInterval(function () {
        try { tick(); } catch (e) { /* ignore */ }
    }, 220);
})();
