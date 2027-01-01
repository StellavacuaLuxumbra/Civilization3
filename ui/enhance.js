/* ============================================================
   文明III · UI 增强层
   1) 品牌徽记、侧栏语义图标（中英双语）
   2) 页面标题 / 标签页 / 首页副标题与亮点标签的中英双语展示
   3) 不修改 Angular 编译产物，路由切换 / 侧栏折叠后自动恢复
   ============================================================ */
(function () {
    "use strict";
    if (window.__cn3_ui_enhanced) return;
    window.__cn3_ui_enhanced = true;

    var EMBLEM_SRC = "assets/img/emblem.svg";
    var THEME_KEY = "cn3_theme";

    /* ---------- 亮色 / 暗色主题切换 ---------- */
    function getTheme() {
        var attr = document.documentElement.getAttribute("data-cn-theme");
        if (attr === "light") return "light";
        if (attr === "dark") return "dark";
        try {
            return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
        } catch (e) {
            return "dark";
        }
    }

    function setBtnState(el, state, html, title) {
        if (el.getAttribute("data-cn-theme-state") !== state) {
            el.innerHTML = html;
            el.setAttribute("data-cn-theme-state", state);
        }
        if (title && el.title !== title) el.title = title;
        if (title && el.getAttribute("aria-label") !== title) el.setAttribute("aria-label", title);
    }

    function updateThemeUI() {
        var light = getTheme() === "light";
        var icon = light ? "fa-moon" : "fa-sun";
        var tip = light ? "切换为暗色主题" : "切换为亮色主题";

        var topBtns = document.querySelectorAll("app-topbar .cn-theme-toggle");
        for (var i = 0; i < topBtns.length; i++) {
            setBtnState(topBtns[i], light ? "light" : "dark",
                '<i class="fas ' + icon + '"></i>', tip);
        }

        var homeBtns = document.querySelectorAll("app-home .cn-theme-home");
        for (var h = 0; h < homeBtns.length; h++) {
            setBtnState(homeBtns[h], light ? "light" : "dark",
                '<i class="fas ' + icon + '"></i><span>' + (light ? "暗色模式" : "亮色模式") + '</span>', tip);
        }

        var choices = document.querySelectorAll(".cn-theme-choice");
        for (var c = 0; c < choices.length; c++) {
            var isActive = choices[c].getAttribute("data-cn-theme-set") === (light ? "light" : "dark");
            if (choices[c].classList.contains("active") !== isActive) {
                choices[c].classList.toggle("active", isActive);
            }
            choices[c].setAttribute("aria-pressed", isActive ? "true" : "false");
        }

        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
            var color = light ? "#f6f0e4" : "#0b1324";
            if (meta.getAttribute("content") !== color) meta.setAttribute("content", color);
        }
    }

    function applyTheme(theme, persist) {
        theme = theme === "light" ? "light" : "dark";
        document.documentElement.setAttribute("data-cn-theme", theme);
        if (persist) {
            try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignore */ }
        }
        updateThemeUI();
    }

    function toggleTheme() {
        applyTheme(getTheme() === "light" ? "dark" : "light", true);
    }

    function makeThemeButton(extraClass) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "cn-theme-toggle" + (extraClass ? " " + extraClass : "");
        b.setAttribute("data-cn-no-translate", "1");
        b.addEventListener("click", toggleTheme);
        return b;
    }

    /* 初始化时同步 <html> 上的主题属性（index.html 的内联脚本会提前设置，避免闪烁） */
    document.documentElement.setAttribute("data-cn-theme", getTheme());
    window.addEventListener("storage", function (e) {
        if (e.key === THEME_KEY) applyTheme(e.newValue === "light" ? "light" : "dark", false);
    });
    window.__cn3_theme = {
        get: getTheme,
        set: function (t) { applyTheme(t, true); },
        toggle: toggleTheme
    };

    /* 侧栏菜单图标 + 英文名：按翻译后的中文标签匹配 */
    var NAV_RULES = [
        [/帝国/, "fa-crown", "Empire"],
        [/^城市$/, "fa-city", "City"],
        [/^科学$/, "fa-flask", "Science"],
        [/社会政策|政策/, "fa-scroll", "Social Policies"],
        [/^世界$/, "fa-globe-asia", "World"],
        [/进攻/, "fa-bolt", "Attacks & Transfers"],
        [/战斗报告|报告/, "fa-file-alt", "Battle Reports"],
        [/模拟器/, "fa-calculator", "Battle Simulator"],
        [/^通知$/, "fa-bell", "Notifications"],
        [/^外交$/, "fa-handshake", "Diplomacy"],
        [/^(力量|神力)$/, "fa-magic", "Powers"],
        [/每日/, "fa-gift", "Daily Bonus"],
        [/^神祇$/, "fa-ankh", "Deities"],
        [/^帮助$/, "fa-question-circle", "Help"],
        [/^选项$/, "fa-sliders-h", "Options"],
        [/赞助|鸣谢/, "fa-heart", "About & Credits"],
        [/最小化/, "fa-angle-double-left", "Minimize"]
    ];

    function navRuleFor(label) {
        for (var i = 0; i < NAV_RULES.length; i++) {
            if (NAV_RULES[i][0].test(label)) return NAV_RULES[i];
        }
        return null;
    }

    function iconForLabel(label) {
        var rule = navRuleFor(label);
        return rule ? rule[1] : "fa-circle";
    }

    function enForLabel(label) {
        var rule = navRuleFor(label);
        return rule ? rule[2] : "";
    }

    /* 折叠侧栏的英文 title → [中文提示, 图标]（与展开态保持一致） */
    var MIN_NAV = {
        "empire": ["帝国", "fa-crown"],
        "city": ["城市", "fa-city"],
        "science": ["科学", "fa-flask"],
        "policies": ["社会政策", "fa-scroll"],
        "social policies": ["社会政策", "fa-scroll"],
        "world": ["世界", "fa-globe-asia"],
        "attacks": ["进攻与运输", "fa-bolt"],
        "attacks & transfers": ["进攻与运输", "fa-bolt"],
        "reports": ["战斗报告", "fa-file-alt"],
        "battle reports": ["战斗报告", "fa-file-alt"],
        "simulator": ["战斗模拟器", "fa-calculator"],
        "battle simulator": ["战斗模拟器", "fa-calculator"],
        "notifications": ["通知", "fa-bell"],
        "diplomacy": ["外交", "fa-handshake"],
        "powers": ["神力", "fa-magic"],
        "daily": ["每日奖励", "fa-gift"],
        "deity": ["神祇", "fa-ankh"],
        "help": ["帮助", "fa-question-circle"],
        "options": ["选项", "fa-sliders-h"],
        "support": ["关于与鸣谢", "fa-heart"],
        "support & credits": ["关于与鸣谢", "fa-heart"],
        "expand": ["展开侧栏", "fa-angle-double-right"]
    };

    /* 标签页中文 → 英文（未列出的尝试用反向词典匹配） */
    var TAB_EN = {
        "外交": "Diplomacy",
        "全球外交": "Global Diplomacy",
        "影响力": "Influence",
        "贸易路线": "Trade Routes",
        "奇迹": "Wonders",
        "殖民地": "Colonies",
        "国家": "Countries",
        "统计": "Stats",
        "城市": "Cities",
        "军队": "Military",
        "命令": "Orders",
        "方针": "Orientation",
        "游戏选项": "Game Options",
        "界面选项": "UI Options",
        "神力": "Powers",
        "力量": "Powers"
    };

    function isAlertIcon(el) {
        return el.classList.contains("fa-exclamation-circle") || el.classList.contains("fa-exclamation-triangle") ||
            el.classList.contains("fa-info-circle") || el.classList.contains("fa-ban");
    }

    /* 标注为不参与机翻的英文原文 / 双语注释 */
    function markNoTranslate(el) {
        el.setAttribute("data-cn-no-translate", "1");
        return el;
    }

    /* 反向词典：core.js 在缓存译文时记录了 中文 -> 英文原文 */
    function revEn(zh) {
        try {
            if (typeof cnItem === "undefined" || !cnItem._REV) return "";
            var en = cnItem._REV.get(zh);
            if (!en || en === zh) return "";
            if (en.length > 72 || /[<>$\\]/.test(en) || /\n/.test(en)) return "";
            return en;
        } catch (e) {
            return "";
        }
    }

    /* ---------- 顶栏品牌徽记 ---------- */
    function enhanceTopbar() {
        var nav = document.querySelector("app-topbar nav");
        if (!nav) return;
        if (!nav.querySelector(".cn-brand")) {
            var brand = document.createElement("a");
            brand.className = "cn-brand";
            brand.href = "#game/city";
            brand.title = "文明III · 返回城市";
            brand.setAttribute("aria-label", "文明III 首页");
            brand.innerHTML = '<img src="' + EMBLEM_SRC + '" alt=""><span class="cn-brand-name">文明<span>III</span></span>';
            nav.insertBefore(brand, nav.firstChild);
        }
        if (!nav.querySelector(".cn-theme-toggle")) {
            var ml = nav.querySelector(":scope > .ml-auto");
            if (ml) {
                var btn = makeThemeButton("");
                var saveGroup = ml.querySelector(".btn-group");
                if (saveGroup) ml.insertBefore(btn, saveGroup);
                else ml.insertBefore(btn, ml.firstChild);
            }
        }
        updateThemeUI();
    }

    /* ---------- 首页：徽记 / 中英副标题 / 标语 / 双语亮点标签 ---------- */
    function enhanceHome() {
        var home = document.querySelector("app-home .homepage");
        if (!home) return;
        if (!home.querySelector(":scope > .cn-theme-home")) {
            home.appendChild(makeThemeButton("cn-theme-home"));
        }
        updateThemeUI();
        var host = home.querySelector(":scope > div:not(.position-absolute)") || home.firstElementChild;
        if (!host) return;

        if (!host.querySelector(".cn-home-brand")) {
            var brand = document.createElement("div");
            brand.className = "cn-home-brand";
            brand.innerHTML =
                '<img src="' + EMBLEM_SRC + '" alt="文明III 徽记">' +
                '<div class="cn-home-brand-sub"><span class="cn-home-rule"></span><span class="cn-home-brand-en" data-cn-no-translate="1">CIVIDLIZATION III</span><span class="cn-home-rule"></span></div>';
            host.insertBefore(brand, host.firstChild);
        }

        var h1 = host.querySelector("h1");
        if (!h1) return;

        /* 副标题下方补充英文原名：奇点远征更新 / Singularity Odyssey Update */
        var sub = h1.querySelector(":scope > div");
        if (sub) {
            var subEn = sub.querySelector(".cn-home-sub-en");
            if (!subEn) {
                subEn = markNoTranslate(document.createElement("span"));
                subEn.className = "cn-home-sub-en";
                subEn.setAttribute("data-cn-no-translate", "1");
                subEn.textContent = "Singularity Odyssey Update";
                sub.appendChild(subEn);
            } else if (!subEn.hasAttribute("data-cn-no-translate")) {
                subEn.setAttribute("data-cn-no-translate", "1");
                subEn.textContent = "Singularity Odyssey Update";
            }
        }

        var tagline = host.querySelector(".cn-home-tagline");
        if (!tagline) {
            tagline = document.createElement("p");
            tagline.className = "cn-home-tagline";
            tagline.textContent = "跨越文明兴衰，迎战虚空彼岸的异星据点";
            h1.insertAdjacentElement("afterend", tagline);
        }

        if (!host.querySelector(".cn-home-tags")) {
            var tags = document.createElement("div");
            tags.className = "cn-home-tags";
            var items = [
                ["v3.7.0", "", "cn-home-tag cn-home-tag-ver"],
                ["战术指挥", "Tactical Command", "cn-home-tag"],
                ["军校", "Officer Academy", "cn-home-tag"],
                ["无尽轮回", "Endless", "cn-home-tag"],
                ["轮回节点", "Rebirth Node", "cn-home-tag"],
                ["明暗主题", "Light & Dark", "cn-home-tag"],
                ["帝国成就", "Achievements", "cn-home-tag"],
                ["奇遇宝珠", "Encounter Orb", "cn-home-tag"],
                ["91×91 大地图", "Expanded Map", "cn-home-tag"]
            ];
            for (var i = 0; i < items.length; i++) {
                var chip = document.createElement("span");
                chip.className = items[i][2];
                chip.appendChild(document.createTextNode(items[i][0]));
                if (items[i][1]) {
                    var small = markNoTranslate(document.createElement("small"));
                    small.textContent = items[i][1];
                    chip.appendChild(small);
                }
                tags.appendChild(chip);
            }
            tagline.insertAdjacentElement("afterend", tags);
        }

        /* 选择文明界面：标题补充英文 */
        var titles = host.querySelectorAll("b, h2, h3, h4");
        for (var ti = 0; ti < titles.length; ti++) {
            var tel = titles[ti];
            if (tel.closest(".cn-home-tags, .cn-home-brand")) continue;
            var tzh = tel.textContent.replace(/Choose Your Civilization/g, "").trim();
            if (tzh === "选择你的文明" && !tel.querySelector(".cn-bi-en")) {
                var ten = markNoTranslate(document.createElement("span"));
                ten.className = "cn-bi-en cn-bi-en-home";
                ten.textContent = "Choose Your Civilization";
                tel.appendChild(ten);
            }
        }
    }

    /* ---------- 侧栏导航图标 + 中英双语标签 ---------- */
    function ensureNavLabel(li) {
        if (li.closest(".list-group-min")) return;
        var wrap = li.querySelector(".cn-nav-text");
        if (wrap) return;
        var zhParts = [];
        var textNodes = [];
        for (var n = 0; n < li.childNodes.length; n++) {
            var node = li.childNodes[n];
            if (node.nodeType === 3 && node.textContent.trim()) {
                zhParts.push(node.textContent.trim());
                textNodes.push(node);
            }
        }
        var zh = zhParts.join(" ").replace(/\s+/g, " ").trim();
        if (!zh || /[A-Za-z]/.test(zh) || !/[\u4e00-\u9fff]/.test(zh)) return; /* 仍是英文时先等汉化完成 */
        var en = enForLabel(zh);
        if (!en) return;

        wrap = document.createElement("span");
        wrap.className = "cn-nav-text";
        var zhEl = document.createElement("span");
        zhEl.className = "cn-nav-zh";
        zhEl.textContent = zh;
        wrap.appendChild(zhEl);
        var enEl = markNoTranslate(document.createElement("span"));
        enEl.className = "cn-nav-en";
        enEl.textContent = en;
        wrap.appendChild(enEl);
        li.insertBefore(wrap, textNodes[0]);
        for (var t = 0; t < textNodes.length; t++) {
            if (textNodes[t].parentNode) textNodes[t].parentNode.removeChild(textNodes[t]);
        }
        li.title = zh + " · " + en;
    }

    function enhanceSidebar() {
        var items = document.querySelectorAll("app-leftmenu li.list-group-item");
        for (var i = 0; i < items.length; i++) {
            var li = items[i];
            if (li.classList.contains("cn-nav-ach") || li.classList.contains("cn-nav-ach-mini")) continue;
            var minimized = !!li.closest(".list-group-min");

            if (minimized) {
                if (li.dataset.cnIcon) continue;
                var key = (li.title || "").trim().toLowerCase();
                var meta = MIN_NAV[key];
                if (!meta) continue;
                li.dataset.cnIcon = "1";
                var enMini = enForLabel(meta[0]);
                li.title = meta[0] + (enMini ? " · " + enMini : "");
                li.setAttribute("aria-label", li.title);
                var icons = li.querySelectorAll("i.fas");
                var primary = null;
                for (var k = 0; k < icons.length; k++) {
                    if (isAlertIcon(icons[k])) {
                        icons[k].classList.add("cn-nav-alert-mini");
                    } else {
                        primary = icons[k];
                    }
                }
                if (primary) primary.className = "fas " + meta[1];
                else if (!li.querySelector("i.fas")) {
                    var miniIco = document.createElement("i");
                    miniIco.className = "fas " + meta[1];
                    miniIco.setAttribute("aria-hidden", "true");
                    li.appendChild(miniIco);
                }
                continue;
            }

            if (li.dataset.cnIcon) {
                /* 首次渲染时若还是英文标签，图标会落到兜底圆点；翻译后自动纠正 */
                var fallback = li.querySelector(".cn-nav-ico.fa-circle");
                if (fallback) {
                    var translated = (li.textContent || "").replace(/\s+/g, " ").trim();
                    var realIcon = iconForLabel(translated);
                    if (realIcon !== "fa-circle") {
                        fallback.className = "cn-nav-ico fas " + realIcon;
                        li.dataset.cnLabel = translated;
                    }
                }
                ensureNavLabel(li);
                continue;
            }

            var label = (li.textContent || "").replace(/\s+/g, " ").trim();
            if (!label) continue;
            li.dataset.cnIcon = "1";
            li.dataset.cnLabel = label;
            li.title = label;

            /* 处理模板自带的图标：提醒类移到右侧，导航类直接复用 */
            var hasNavIcon = false;
            var existing = li.querySelectorAll("i.fas:not(.cn-nav-ico)");
            for (var j = 0; j < existing.length; j++) {
                var ic = existing[j];
                if (isAlertIcon(ic)) {
                    ic.classList.add("cn-nav-extra");
                    li.appendChild(ic);
                } else {
                    ic.classList.add("cn-nav-ico");
                    ic.setAttribute("aria-hidden", "true");
                    hasNavIcon = true;
                }
            }
            if (!hasNavIcon && !li.querySelector(".cn-nav-ico")) {
                var ico = document.createElement("i");
                ico.className = "cn-nav-ico fas " + iconForLabel(label);
                ico.setAttribute("aria-hidden", "true");
                li.insertBefore(ico, li.firstChild);
            }
            ensureNavLabel(li);
        }
    }

    /* ---------- 页面标题双语：中文标题下方显示英文原名 ---------- */
    function cleanHeadingText(h) {
        var clone = h.cloneNode(true);
        var ours = clone.querySelectorAll(".cn-bi-en");
        for (var i = 0; i < ours.length; i++) ours[i].remove();
        return (clone.textContent || "").replace(/\s+/g, " ").trim();
    }

    function enhanceBilingualHeadings() {
        var roots = document.querySelectorAll(
            "app-empire, app-policies, app-reports, app-attacks, app-simulator, app-diplomacy, app-powers, " +
            "app-deity, app-daily, app-notifications, app-help, app-support, app-options, app-citycontainer, .modal-content"
        );
        for (var r = 0; r < roots.length; r++) {
            var headings = roots[r].querySelectorAll("h1, h2, h3, h4, h5");
            for (var i = 0; i < headings.length; i++) {
                var h = headings[i];
                if (h.closest("table, .popover, .toast, ngb-toast, .dropdown-menu, .nav-tabs")) continue;
                if (h.querySelector("button, select, input, textarea, a")) continue;
                var zh = cleanHeadingText(h);
                if (!zh || zh.length > 26 || /[A-Za-z]{2,}/.test(zh) || !/[\u4e00-\u9fff]/.test(zh)) continue;
                var en = revEn(zh);
                if (!en || en === zh) continue;
                var span = null;
                for (var c = 0; c < h.children.length; c++) {
                    if (h.children[c].classList && h.children[c].classList.contains("cn-bi-en")) { span = h.children[c]; break; }
                }
                if (!span) {
                    span = markNoTranslate(document.createElement("span"));
                    span.className = "cn-bi-en";
                    span.setAttribute("aria-hidden", "true");
                    span.setAttribute("data-cn-no-translate", "1");
                    h.appendChild(span);
                }
                if (span.textContent !== en) span.textContent = en;
            }
        }
    }

    /* ---------- 标签页双语：中文 + 小号英文 ---------- */
    function enhanceTabs() {
        var links = document.querySelectorAll(".nav-tabs .nav-link, .nav-pills .nav-link");
        for (var i = 0; i < links.length; i++) {
            var a = links[i];
            if (a.querySelector(".cn-tab-en")) continue;
            if (a.closest(".popover, .toast, .dropdown-menu")) continue;
            var zh = "";
            for (var c = 0; c < a.childNodes.length; c++) {
                if (a.childNodes[c].nodeType === 3) zh += a.childNodes[c].textContent;
            }
            zh = zh.replace(/\s+/g, " ").trim();
            if (!zh || !/[\u4e00-\u9fff]/.test(zh)) continue;
            var en = TAB_EN[zh] || revEn(zh);
            if (!en) continue;
            var span = markNoTranslate(document.createElement("span"));
            span.className = "cn-tab-en";
            span.textContent = en;
            a.appendChild(span);
        }
    }

    /* ---------- 表单占位符中文化 ---------- */
    function enhanceInputs() {
        var inputs = document.querySelectorAll('input[placeholder="Name"]');
        for (var i = 0; i < inputs.length; i++) {
            inputs[i].placeholder = "请输入名称（Name）";
        }
    }

    /* ---------- 移除失效 / 无用功能 ---------- */
    function cleanupDeadOptions() {
        var cb = document.querySelector("app-options input#darktheme");
        if (!cb) return;
        var grp = cb.closest(".form-group.form-check") || cb.closest(".form-group") || cb.parentElement;
        var prev = grp ? grp.previousElementSibling : null;
        while (prev && !/^H[1-6]$/.test(prev.tagName) && !prev.textContent.trim()) prev = prev.previousElementSibling;
        if (grp) grp.remove();
        /* 同时移除已空的“主题 / Theme”小标题 */
        if (prev && /主题|Theme/i.test(prev.textContent || "") && prev.textContent.replace(/Theme/ig, "").replace(/主题/g, "").trim() === "") {
            prev.remove();
        }
    }

    function openLocalChangelog() {
        if (document.querySelector(".cn-changelog-mask")) return;
        var mask = markNoTranslate(document.createElement("div"));
        mask.className = "cn-changelog-mask";
        mask.setAttribute("data-cn-no-translate", "1");
        mask.innerHTML =
            '<div class="cn-changelog-card" role="dialog" aria-modal="true" aria-label="更新日志">' +
            '<div class="cn-changelog-head"><div><h3>更新日志 <span>Changelog</span></h3><p>文明III 本地增强版</p></div>' +
            '<button type="button" class="cn-changelog-close" aria-label="关闭">×</button></div>' +
            '<div class="cn-changelog-body">' +
            '<h4>v3.7.0 <small>新建筑「军校」 · 军官团加成</small></h4><ul>' +
            '<li><b>新增建筑「军校 / Officer Academy」：</b>由「战术学」解锁，需要市政厅、兵营与训练中心。招募速度 +25%，本城城防 +25%；AI 会正常建造，轮回节点达到 8 级时也会随时代自动建成。</li>' +
            '<li><b>战术战斗加成：</b>拥有任意军校的一方，在战术战斗中初始士气 +8，且敌方【斩首指挥】需要额外 1 回合才能击杀己方总督（3 回合，仍会被【固守】击退进度）。手动指挥与自动结算均生效，战前部署与战斗界面会显示军校加持标记；与现有「军事学院」的招募加成可叠加。</li>' +
            '</ul>' +
            '<h4>v3.6.0 <small>战术指挥 · 回合制战斗重做</small></h4><ul>' +
            '<li><b>手动指挥回合制战斗：</b>选项页新增「战斗指挥」开关（默认手动指挥）。手动模式下，你主动进攻敌城的部队抵达时会暂停游戏并进入战术指挥界面：战前选择阵型、查看敌我兵力与工事，随后每回合选择战术指令与优先目标，并可随时自动委任或撤退；防御战、AI 混战与战斗模拟器仍由同一战术引擎自动结算。</li>' +
            '<li><b>策略与克制：</b>三种阵型（方圆 / 锋矢 / 雁行）× 六种战术（猛攻 / 固守 / 齐射 / 包抄 / 攻城 / 预备队）× 四种优先目标（均衡 / 压制远程 / 反制骑兵 / 斩首指挥）。新增士气系统与崩溃溃退、逐层攻城与城防减伤、兵种分工（步兵 / 骑兵 / 远程 / 攻城）与克制、多兵种协同 +8%、预备队每战一次强化。</li>' +
            '<li><b>总督与情报：</b>总督提供士气与指挥加成；连续两回合【斩首指挥】（且敌方未【固守】）可击杀总督，进攻方总督阵亡将无法占领城市，【固守】可阻挠斩首进度。战斗界面显示敌军动向推测与军师建议，战报记录回合数、双方损失、摧毁工事与总督结果。</li>' +
            '</ul>' +
            '<h4>v3.5.0 <small>无尽轮回 · 动态转生节点 · 存档瘦身</small></h4><ul>' +
            '<li><b>无尽轮回难度：</b>新增第五档难度「无尽轮回 / Endless」——AI 与蛮族持续进攻、无视时代限制，AI 产能与招募大幅提升，敌方强度随轮回节点与转生次数持续增长，外星据点更多更强，亡国概率大幅提升。</li>' +
            '<li><b>动态转生节点：</b>转生不再回到史前时代——根据历史最高科技、进度与转生次数计算动态节点；下一世你与所有文明一起从该节点开局，同步继承对应科技、建筑、人口、金币与军队，并点亮更大范围地图。选项页新增「轮回节点」信息卡，转生选文明弹窗显示下一世节点。</li>' +
            '<li><b>存档瘦身：</b>重写存档结构——探索地块使用区间压缩，地图 / 遗迹 / 建筑 / 城市 / 玩家默认字段紧凑编码，新存档采用 gzip + Base64 格式（cn3z1），避免旧 AES 加密导致的体积膨胀；旧版存档仍可无缝读取，导出 / 导入同样兼容。</li>' +
            '</ul>' +
            '<h4>v3.4.0 <small>亮暗双主题 · 世界地图修复</small></h4><ul>' +
            '<li><b>亮色 / 暗色主题：</b>新增“晨曦羊皮纸”亮色主题与“帝国金辉”暗色主题；首页右上角、顶栏及「选项」页均可一键切换，主题偏好保存在本机并在下次打开时自动恢复（首屏加载壳同步适配，无闪屏）。</li>' +
            '<li><b>世界地图修复：</b>修复新开局或未探索存档打开世界地图时只显示空白的问题——自动点亮首都周边 5×5 区域，首次打开自动居中到首都；带坐标的地图跳转定位更精确。</li>' +
            '<li><b>界面适配：</b>顶栏、侧栏、首页、城市、科技树、世界地图、政策、模拟器、成就 / 更新日志弹窗、提示与表单全面适配亮色主题。</li>' +
            '</ul>' +
            '<h4>v3.3.0 <small>帝国成就 · 稀有宝珠 · 窄屏城市页</small></h4><ul>' +
            '<li><b>帝国成就系统：</b>新增 26 项成就，涵盖发展、科技、文明、军事、探索与奇遇；侧栏新增「成就」入口与解锁进度，游戏过程中自动检测并弹出勋章提示，成就面板支持分类筛选与进度条。</li>' +
            '<li><b>奇遇宝珠升级：</b>除普通奇点宝珠外，新增 <b>黄金宝珠</b>（双倍奖励）与 <b>深空宝珠</b>（三倍奖励），拥有独立配色、标签与倒计时；收集宝珠可解锁对应成就。</li>' +
            '<li><b>城市页窄屏优化：</b>缩窄窗口时部队 / 建筑面板更高、更易滚动，列表可见条目更多。</li>' +
            '</ul>' +
            '<h4>v3.2.2 <small>悬浮详情修复 · 世界全图缩放</small></h4><ul>' +
            '<li><b>详情浮窗修复：</b>部队 / 建筑等悬浮详情改为挂载到 body，不再被面板的滚动与裁剪区域挡住；其余弹窗类提示同步修复。</li>' +
            '<li><b>世界地图全图浏览：</b>最小缩放由 4× 降至 0.5×，缩小时自动切换为势力色圆点总览并高亮首都，可一屏看完全部 91×91 地图。</li>' +
            '</ul>' +
            '<h4>v3.2.1 <small>中文母语化 · 战斗改进 · 失效功能清理</small></h4><ul>' +
            '<li><b>中文母语化：</b>重写旧版机翻文本，统一“蛮族 / 金币 / 产能 / 神力 / 地块改良”等术语；界面标题、侧栏导航、标签页与首页标签均改为中英双语标注。</li>' +
            '<li><b>战斗系统：</b>修复攻城阶段全军误判与远程伤亡重复结算问题；攻城器械按火力逐层摧毁城墙 → 城堡 → 要塞并即时削弱城防；新增长矛克骑兵、骑兵突袭远程/攻城、多兵种协同加成；战斗模拟器新增一键填兵、交换、清空、实时汇总与克制说明。</li>' +
            '<li><b>移除失效功能：</b>移除无法使用的 Kreds 赞助按钮、过期的外部更新日志链接、无效的深色主题开关与未加载的 Kongregate 脚本。</li>' +
            '</ul>' +
            '<h4>v3.2.0 <small>UI 重设计 · 地图扩展 · 外星据点</small></h4><ul>' +
            '<li>“帝国金辉”主题与文明III 徽记，重做首页、顶栏、侧栏、城市、科技树、世界地图与弹窗。</li>' +
            '<li>地图 61×61 → 91×91，旧存档自动扩展；蛮族村落 260、遗迹 330。</li>' +
            '<li>全图无敌国城市后，外星据点随机出现（最多 3 座，可攻占、可循环刷新）。</li>' +
            '<li>奇遇系统独立模块化，奇点宝珠改用 SVG 图标并加入倒计时环。</li>' +
            '</ul>' +
            '</div></div>';
        document.body.appendChild(mask);
        var close = function () {
            mask.remove();
            document.removeEventListener("keydown", onKey);
        };
        var onKey = function (e) { if (e.key === "Escape") close(); };
        mask.addEventListener("click", function (e) { if (e.target === mask) close(); });
        var btn = mask.querySelector(".cn-changelog-close");
        if (btn) btn.addEventListener("click", close);
        document.addEventListener("keydown", onKey);
    }

    function cleanupSupportPage() {
        var app = document.querySelector("app-support");
        if (!app) return;
        /* 1) Kreds 赞助按钮（Kongregate 支付已失效，本地不可用） */
        var btns = app.querySelectorAll("button");
        for (var i = 0; i < btns.length; i++) {
            if (/Kreds|kreds/.test(btns[i].textContent || "")) btns[i].remove();
        }
        var hs = app.querySelectorAll("h5");
        for (var h = 0; h < hs.length; h++) {
            if (/useless items|小东西/i.test(hs[h].textContent || "")) hs[h].remove();
        }
        if (!app.querySelector(".cn-support-cleaned")) {
            /* 清理“赞助开发”说明，只保留免费 / 无广告 / 可离线说明 */
            var ps = app.querySelectorAll("p");
            for (var p = 0; p < ps.length; p++) {
                var txt = ps[p].textContent || "";
                if (ps[p].children.length <= 4 && /completly free|完全免费|without ads|不含任何广告/.test(txt)) {
                    ps[p].textContent = "本游戏完全免费，不含任何广告，可完全离线游玩。";
                    ps[p].classList.add("cn-support-cleaned");
                    break;
                }
            }
        }
        /* 2) 失效的外部更新日志链接 → 本地更新日志弹窗 */
        var links = app.querySelectorAll("a");
        for (var a = 0; a < links.length; a++) {
            var link = links[a];
            if (link.dataset.cnLocalLog) continue;
            var href = link.getAttribute("href") || "";
            if (/netlify|changelog/i.test(href) || /完整.*更新日志|Complete Changelog/i.test(link.textContent || "")) {
                link.dataset.cnLocalLog = "1";
                link.removeAttribute("href");
                link.removeAttribute("target");
                link.textContent = "查看本地更新日志";
                link.classList.add("cn-local-changelog-link");
                link.addEventListener("click", function (ev) { ev.preventDefault(); openLocalChangelog(); });
            }
        }
    }

    /* ---------- 战斗模拟器增强：快捷操作 + 实时汇总 + 克制说明 ---------- */
    function simInputs(app, side) {
        return app.querySelectorAll('input[id^="' + side + '-troop-"]');
    }

    function setSimValue(inp, value) {
        var v = String(Math.max(0, Math.floor(Number(value) || 0)));
        if (inp.value !== v) {
            inp.value = v;
            inp.dispatchEvent(new Event("input", { bubbles: true }));
        }
    }

    function refreshSimSummary(app, simDone) {
        var root = app.querySelector(":scope > div") || app.firstElementChild;
        var panel = root && root.querySelector(".cn-sim-panel");
        if (!panel) return;
        if (simDone) root.dataset.cnSimDone = "1";
        if (simDone === false && root.dataset.cnSimDirty === "1") {
            root.dataset.cnSimDone = "0";
            root.dataset.cnSimDirty = "0";
        }
        var sum = function (list) {
            var t = 0;
            for (var i = 0; i < list.length; i++) {
                var val = parseInt(list[i].value, 10);
                if (val > 0) t += val;
            }
            return t;
        };
        var atkTotal = sum(simInputs(app, "a"));
        var defTotal = sum(simInputs(app, "d"));
        var tables = app.querySelectorAll("table");
        var remain = function (tb) {
            var t = 0;
            if (!tb) return 0;
            var cells = tb.querySelectorAll("tbody td.text-danger");
            for (var i = 0; i < cells.length; i++) {
                var v = parseInt((cells[i].textContent || "").replace(/[^\d-]/g, ""), 10);
                if (v > 0) t += v;
            }
            return t;
        };
        var atkRemain = remain(tables[0]);
        var defRemain = remain(tables[1]);
        var done = root.dataset.cnSimDone === "1";

        var setText = function (sel, text) {
            var el = panel.querySelector(sel);
            if (el && el.textContent !== text) el.textContent = text;
        };
        setText(".cn-sim-totals",
            "进攻兵力 " + atkTotal + (done ? "（剩余 " + atkRemain + "）" : "") +
            " ｜ 防守兵力 " + defTotal + (done ? "（剩余 " + defRemain + "）" : ""));

        /* 防御工事状态 */
        var fortParts = [];
        var structs = [["walls", "城墙"], ["castle", "城堡"], ["fortress", "要塞"]];
        for (var s = 0; s < structs.length; s++) {
            var has = panel.querySelector('input.cn-sim-mirror[data-cn-mirror="' + structs[s][0] + '"]');
            var res = app.querySelector("#" + structs[s][0] + "_result");
            if (has && has.checked) fortParts.push(structs[s][1] + (done ? (res && res.checked ? "（已摧毁）" : "（完好）") : ""));
        }
        setText(".cn-sim-forts", "防御工事：" + (fortParts.length ? fortParts.join("、") : "无"));

        var outcome, state = "idle";
        if (!done) {
            outcome = (atkTotal + defTotal === 0) ? "填写双方兵力后点击「开始模拟」" : "点击「开始模拟」查看推演结果";
        } else if (defRemain <= 0 && atkRemain > 0) {
            outcome = "进攻方获胜：守军已被全歼（需携带总督方能占领城市）"; state = "win";
        } else if (atkRemain <= 0 && defRemain > 0) {
            outcome = "进攻方全军覆没，防守方获胜"; state = "lose";
        } else if (atkRemain <= 0 && defRemain <= 0) {
            outcome = "两败俱伤：双方全军覆没"; state = "draw";
        } else {
            outcome = "守军仍有残余，进攻方未能破城"; state = "lose";
        }
        var outEl = panel.querySelector(".cn-sim-outcome");
        if (outEl) {
            if (outEl.textContent !== outcome) outEl.textContent = outcome;
            outEl.dataset.state = state;
        }
    }

    function enhanceSimulator() {
        var app = document.querySelector("app-simulator");
        if (!app) return;
        var root = app.querySelector(":scope > div") || app.firstElementChild;
        if (!root) return;

        if (!root.querySelector(".cn-sim-panel")) {
            var panel = document.createElement("div");
            panel.className = "cn-sim-panel";
            panel.innerHTML =
                '<div class="cn-sim-toolbar">' +
                '<button type="button" class="btn btn-sm btn-primary cn-sim-btn" data-cn-act="fill">填入我军驻军</button>' +
                '<button type="button" class="btn btn-sm btn-secondary cn-sim-btn" data-cn-act="swap">交换攻守</button>' +
                '<button type="button" class="btn btn-sm btn-danger cn-sim-btn" data-cn-act="clear">清空双方</button>' +
                '</div>' +
                '<div class="cn-sim-stats"><span class="cn-sim-totals"></span><span class="cn-sim-forts"></span></div>' +
                '<div class="cn-sim-outcome" data-state="idle"></div>' +
                '<div class="cn-sim-rules">兵种克制：长矛兵结阵反击骑兵；骑兵包抄优先突袭远程 / 攻城；步 / 骑 / 远程或攻城混编时攻防 +8%；攻城器械按火力逐层摧毁城墙 → 城堡 → 要塞并即时降低城防。模拟沿用实战的战术引擎（阵型、士气、战术、斩首指挥）自动结算；手动模式下进攻敌城可进入回合制战术指挥。</div>';
            root.insertBefore(panel, root.firstChild);
        }

        /* 镜像防御工事复选框的勾选状态，便于汇总 */
        var mirror = function () {
            var keys = ["walls", "castle", "fortress"];
            for (var i = 0; i < keys.length; i++) {
                var src = app.querySelector("#" + keys[i]);
                var dst = panel.querySelector('input.cn-sim-mirror[data-cn-mirror="' + keys[i] + '"]');
                if (src && !dst) {
                    dst = markNoTranslate(document.createElement("input"));
                    dst.type = "checkbox";
                    dst.className = "cn-sim-mirror";
                    dst.style.display = "none";
                    dst.tabIndex = -1;
                    dst.setAttribute("aria-hidden", "true");
                    dst.setAttribute("data-cn-mirror", keys[i]);
                    panel.appendChild(dst);
                }
                if (src && dst && dst.checked !== src.checked) dst.checked = src.checked;
            }
        };

        if (!root.dataset.cnSimBound) {
            root.dataset.cnSimBound = "1";
            root.addEventListener("input", function (e) {
                if (!e.target || e.target.closest && e.target.closest(".cn-sim-panel")) return;
                if (/^[ad]-troop-/.test(e.target.id || "")) {
                    root.dataset.cnSimDirty = "1";
                    refreshSimSummary(app, false);
                }
            });
            root.addEventListener("change", function (e) {
                if (e.target && e.target.closest && e.target.closest(".cn-sim-panel")) return;
                root.dataset.cnSimDirty = "1";
                mirror();
                refreshSimSummary(app, false);
            });
            root.addEventListener("click", function (e) {
                var b = e.target.closest && e.target.closest(".cn-sim-btn");
                if (b) {
                    var act = b.getAttribute("data-cn-act");
                    if (act === "clear") {
                        var all = app.querySelectorAll('input[id^="a-troop-"], input[id^="d-troop-"]');
                        for (var i = 0; i < all.length; i++) setSimValue(all[i], 0);
                    } else if (act === "swap") {
                        var aIns = simInputs(app, "a");
                        for (var j = 0; j < aIns.length; j++) {
                            var troop = aIns[j].id.slice(8);
                            var dInp = app.querySelector('input#d-troop-' + troop);
                            if (!dInp) continue;
                            var av = aIns[j].value, dv = dInp.value;
                            setSimValue(aIns[j], dv);
                            setSimValue(dInp, av);
                        }
                    } else if (act === "fill") {
                        var g = window.__cv3;
                        if (g && g.ds) {
                            var totals = {};
                            var cities = g.ds.player(0).cities || [];
                            for (var c = 0; c < cities.length; c++) {
                                var tr = cities[c].troops || {};
                                for (var id in tr) {
                                    if (Object.prototype.hasOwnProperty.call(tr, id)) totals[id] = (totals[id] || 0) + (tr[id] || 0);
                                }
                            }
                            var atk = simInputs(app, "a");
                            for (var k = 0; k < atk.length; k++) {
                                var tid = atk[k].id.slice(8);
                                setSimValue(atk[k], totals[tid] || 0);
                            }
                        }
                    }
                    root.dataset.cnSimDirty = "1";
                    mirror();
                    refreshSimSummary(app, false);
                    return;
                }
                var simBtn = e.target.closest && e.target.closest("button");
                if (simBtn && !(simBtn.closest && simBtn.closest(".cn-sim-panel")) && /模拟|Simulate/i.test(simBtn.textContent || "")) {
                    var curApp = app;
                    setTimeout(function () { mirror(); refreshSimSummary(curApp, true); }, 50);
                }
            });
        }
        mirror();
        refreshSimSummary(app, false);
    }

    /* ---------- 选项页：外观主题卡片 ---------- */
    function enhanceThemeOptions() {
        var app = document.querySelector("app-options");
        if (!app) return;
        if (!app.querySelector(".cn-theme-card")) {
            var card = markNoTranslate(document.createElement("div"));
            card.className = "cn-theme-card";
            card.innerHTML =
                '<div class="cn-theme-card-head">' +
                '<i class="fas fa-palette" aria-hidden="true"></i>' +
                '<div><b>外观主题<small>Appearance</small></b><p>选择暗色或亮色界面配色，设置会自动保存在本机。</p></div>' +
                '</div>' +
                '<div class="cn-theme-choices" role="group" aria-label="外观主题">' +
                '<button type="button" class="cn-theme-choice" data-cn-theme-set="dark" aria-pressed="false">' +
                '<i class="fas fa-moon" aria-hidden="true"></i><span>暗色<small>Dark</small></span></button>' +
                '<button type="button" class="cn-theme-choice" data-cn-theme-set="light" aria-pressed="false">' +
                '<i class="fas fa-sun" aria-hidden="true"></i><span>亮色<small>Light</small></span></button>' +
                '</div>';
            app.insertBefore(card, app.firstChild);
            var btns = card.querySelectorAll(".cn-theme-choice");
            for (var i = 0; i < btns.length; i++) {
                btns[i].addEventListener("click", function () {
                    applyTheme(this.getAttribute("data-cn-theme-set"), true);
                });
            }
        }
        updateThemeUI();
    }

    /* ---------- 战斗报告：战术复盘卡片 ---------- */
    function escapeHtml(text) {
        return String(text === null || text === undefined ? "" : text)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function pad2(n) {
        n = Number(n) || 0;
        return n < 10 ? "0" + n : String(n);
    }

    function fmtReportDate(value) {
        var d = value instanceof Date ? value : new Date(value);
        if (isNaN(d.getTime())) return "";
        return pad2(d.getDate()) + "/" + pad2(d.getMonth() + 1) + "/" + d.getFullYear() + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
    }

    function tacticalReasonLabel(meta) {
        if (!meta) return "";
        switch (meta.reason) {
            case "defender_rout": return "守军士气崩溃";
            case "attacker_rout": return "进攻方士气崩溃";
            case "defender_eliminated": return "守军全军覆没";
            case "attacker_eliminated": return "进攻方全军覆没";
            case "mutual": return "两败俱伤";
            case "timeout": return "围攻超时";
            default: return meta.winner === "attacker" ? "进攻方获胜" : "防守方获胜";
        }
    }

    function enhanceReportDetail() {
        var app = document.querySelector("app-reports");
        if (!app) return;
        var h4 = app.querySelector("h4");
        var existing = app.querySelector(".cn-tac-report");
        if (!h4) {
            if (existing) existing.remove();
            return;
        }
        var g = window.__cv3;
        if (!g || !g.ds || !g.ds.data || !g.ds.data.reports) {
            if (existing) existing.remove();
            return;
        }
        var center = app.querySelector(".d-flex.text-center");
        if (!center) {
            if (existing) existing.remove();
            return;
        }
        var dateEl = h4.querySelector("small");
        var dateText = dateEl ? (dateEl.textContent || "").trim() : "";
        var fromLink = center.querySelector(".mr-3 a[href*='game/city/']");
        var toLink = center.querySelector(".mr-3 + div a[href*='game/city/']");
        var fromId = fromLink ? parseInt((fromLink.getAttribute("href") || "").split("/").pop(), 10) : NaN;
        var toId = toLink ? parseInt((toLink.getAttribute("href") || "").split("/").pop(), 10) : NaN;
        var h4Text = h4.textContent || "";
        var reports = g.ds.data.reports;
        var report = null;
        for (var i = reports.length - 1; i >= 0; i--) {
            var r = reports[i];
            if (!r || !r.tactical) continue;
            if (dateText && fmtReportDate(r.date) !== dateText) continue;
            if (!isNaN(fromId) && r.from_id !== fromId) continue;
            if (!isNaN(toId) && r.to_id !== toId) continue;
            if (isNaN(toId) && r.name && h4Text.indexOf(r.name) === -1) continue;
            report = r;
            break;
        }
        if (!report) {
            if (existing) existing.remove();
            return;
        }
        var meta = report.tactical;
        var mineIsAtk = !!report.isAttacker;
        var atkLoss = Math.max(0, Math.round((meta.atkStart || 0) - (meta.atkEnd || 0)));
        var defLoss = Math.max(0, Math.round((meta.defStart || 0) - (meta.defEnd || 0)));
        var myLoss = mineIsAtk ? atkLoss : defLoss;
        var enemyLoss = mineIsAtk ? defLoss : atkLoss;
        var myGovLost = mineIsAtk ? !!meta.governorLost : !!meta.enemyGovernorLost;
        var enemyGovLost = mineIsAtk ? !!meta.enemyGovernorLost : !!meta.governorLost;
        var myGovStart = mineIsAtk ? meta.atkGovStart : meta.defGovStart;
        var enemyGovStart = mineIsAtk ? meta.defGovStart : meta.atkGovStart;
        var myGovAlive = mineIsAtk ? meta.atkGovAlive : meta.defGovAlive;
        var enemyGovAlive = mineIsAtk ? meta.defGovAlive : meta.atkGovAlive;
        var govText = function (lost, started, alive) {
            if (started === undefined) return lost ? "阵亡" : "—";
            if (!started) return "无";
            if (lost) return "阵亡";
            if (alive === undefined) return "幸存";
            return alive ? "幸存" : "阵亡";
        };
        var forts = (meta.fortLost && meta.fortLost.length) ? meta.fortLost.join("、") : "无";
        var logs = Array.isArray(report.tacticalLog) ? report.tacticalLog : [];
        var sig = [report.id || report.date || "", meta.rounds, meta.atkEnd, meta.defEnd, myLoss, logs.length].join("|");
        if (existing && existing.dataset.cnTacSig === sig) {
            if (existing.nextSibling !== center) center.parentNode.insertBefore(existing, center);
            return;
        }
        if (!existing) {
            existing = markNoTranslate(document.createElement("div"));
            existing.className = "cn-tac-report";
        }
        existing.dataset.cnTacSig = sig;
        var logHtml = "";
        for (var j = 0; j < logs.length; j++) {
            var item = logs[j];
            var lineText = item && typeof item === "object" ? item.text : item;
            var kind = item && typeof item === "object" && item.kind ? item.kind : "";
            logHtml += '<div class="cn-tac-report-log-line' + (kind ? ' cn-tac-log-' + kind : '') + '">' + escapeHtml(lineText) + '</div>';
        }
        existing.innerHTML =
            '<div class="cn-tac-report-head"><i class="fas fa-chess-knight" aria-hidden="true"></i><div>' +
            '<b>战术复盘<small>TACTICAL DEBRIEF</small></b>' +
            '<span>' + escapeHtml(tacticalReasonLabel(meta)) + ' · 共 ' + (meta.rounds || 0) + ' 回合</span>' +
            '</div></div>' +
            '<div class="cn-tac-report-grid">' +
            '<div><small>我军损失</small><b>' + myLoss + '</b></div>' +
            '<div><small>敌军损失</small><b>' + enemyLoss + '</b></div>' +
            '<div><small>摧毁工事</small><b>' + escapeHtml(forts) + '</b></div>' +
            '<div><small>我军总督</small><b>' + govText(myGovLost, myGovStart, myGovAlive) + '</b></div>' +
            '<div><small>敌军总督</small><b>' + govText(enemyGovLost, enemyGovStart, enemyGovAlive) + '</b></div>' +
            '<div><small>战斗结果</small><b>' + (report.victory ? "胜利" : report.defeat ? "失败" : "平局") + '</b></div>' +
            '</div>' +
            (logHtml ? '<div class="cn-tac-report-log">' + logHtml + '</div>' : '');
        center.parentNode.insertBefore(existing, center);
    }

    /* ---------- 选项页：战斗指挥模式（手动回合制 / 自动委任） ---------- */
    function getBattleMode() {
        if (window.__cn3_tactical && window.__cn3_tactical.getMode) {
            try { return window.__cn3_tactical.getMode() === "auto" ? "auto" : "manual"; } catch (e) { /* ignore */ }
        }
        try { return localStorage.getItem("cn3_battle_mode") === "auto" ? "auto" : "manual"; } catch (e) { return "manual"; }
    }

    function updateBattleUI() {
        var mode = getBattleMode();
        var choices = document.querySelectorAll(".cn-battle-choice");
        for (var i = 0; i < choices.length; i++) {
            var active = choices[i].getAttribute("data-cn-battle-set") === mode;
            if (choices[i].classList.contains("active") !== active) choices[i].classList.toggle("active", active);
            choices[i].setAttribute("aria-pressed", active ? "true" : "false");
        }
    }

    function setBattleMode(mode) {
        mode = mode === "auto" ? "auto" : "manual";
        if (window.__cn3_tactical && window.__cn3_tactical.setMode) {
            try { window.__cn3_tactical.setMode(mode); } catch (e) { /* ignore */ }
        }
        try { localStorage.setItem("cn3_battle_mode", mode); } catch (e) { /* ignore */ }
        updateBattleUI();
    }

    function enhanceBattleOptions() {
        var app = document.querySelector("app-options");
        if (!app) return;
        if (!app.querySelector(".cn-battle-card")) {
            var card = markNoTranslate(document.createElement("div"));
            card.className = "cn-node-card cn-battle-card";
            card.innerHTML =
                '<div class="cn-node-head"><i class="fas fa-chess-knight" aria-hidden="true"></i><div>' +
                '<b>战斗指挥<small>BATTLE COMMAND</small></b>' +
                '<p>手动模式下，你主动发起的攻城战将进入回合制战术指挥（可随时自动委任或撤退）；防御战、AI 混战与模拟器自动结算。</p>' +
                '</div></div>' +
                '<div class="cn-battle-choices" role="group" aria-label="战斗指挥">' +
                '<button type="button" class="cn-battle-choice" data-cn-battle-set="manual" aria-pressed="false">' +
                '<i class="fas fa-chess-knight" aria-hidden="true"></i><span>手动指挥<small>回合制战术 · 阵型 / 士气 / 斩首</small></span></button>' +
                '<button type="button" class="cn-battle-choice" data-cn-battle-set="auto" aria-pressed="false">' +
                '<i class="fas fa-forward" aria-hidden="true"></i><span>自动委任<small>同一战术引擎自动结算</small></span></button>' +
                '</div>' +
                '<div class="cn-node-foot">手动模式仅拦截你主动进攻敌城的部队，不会影响防御战与 AI 之间的战斗。</div>';
            var nodeCard = app.querySelector(".cn-node-card:not(.cn-battle-card)");
            var themeCard = app.querySelector(".cn-theme-card");
            if (nodeCard && nodeCard.parentNode === app) app.insertBefore(card, nodeCard.nextSibling);
            else if (themeCard && themeCard.parentNode === app) app.insertBefore(card, themeCard.nextSibling);
            else app.insertBefore(card, app.firstChild);
            var btns = card.querySelectorAll(".cn-battle-choice");
            for (var i = 0; i < btns.length; i++) {
                btns[i].addEventListener("click", function () {
                    setBattleMode(this.getAttribute("data-cn-battle-set"));
                });
            }
        }
        updateBattleUI();
    }

    /* ---------- 选项页：轮回节点信息卡 + 转生弹窗节点预览 ---------- */
    function setNodeField(card, key, value) {
        var el = card.querySelector('[data-cn-node="' + key + '"]');
        if (el && el.textContent !== value) el.textContent = value;
    }

    function enhanceNodeInfo() {
        var app = document.querySelector("app-options");
        if (app) {
            var g = window.__cv3;
            if (g && g.ds && g.ds.cn3PreviewNextNode) {
                var card = app.querySelector(".cn-node-card");
                if (!card) {
                    card = markNoTranslate(document.createElement("div"));
                    card.className = "cn-node-card";
                    card.innerHTML =
                        '<div class="cn-node-head"><i class="fas fa-route" aria-hidden="true"></i><div>' +
                        '<b>轮回节点<small>REBIRTH NODE</small></b>' +
                        '<p>转生不再回到史前时代：下一世你与所有文明将一起从动态节点开局，继承对应科技、建筑、人口与军队。</p>' +
                        '</div></div>' +
                        '<div class="cn-node-grid">' +
                        '<div class="cn-node-stat"><small>当前节点</small><b data-cn-node="current">—</b></div>' +
                        '<div class="cn-node-stat"><small>下一次转生</small><b data-cn-node="next">—</b></div>' +
                        '<div class="cn-node-stat"><small>历史最高科技</small><b data-cn-node="best">—</b></div>' +
                        '<div class="cn-node-stat"><small>转生次数</small><b data-cn-node="rb">—</b></div>' +
                        '<div class="cn-node-stat" data-cn-node="threat-wrap"><small>无尽威胁倍率</small><b data-cn-node="threat">—</b></div>' +
                        '</div>' +
                        '<div class="cn-node-foot">存档已自动紧凑编码并压缩；旧版存档与导出文件仍可正常读取。</div>';
                    var themeCard = app.querySelector(".cn-theme-card");
                    if (themeCard && themeCard.parentNode === app) app.insertBefore(card, themeCard.nextSibling);
                    else app.insertBefore(card, app.firstChild);
                }
                var info = g.ds.cn3PreviewNextNode();
                setNodeField(card, "current", info.currentEra + " · 科技 " + info.current);
                setNodeField(card, "next", info.nextEra + " · 科技 " + info.nextRank);
                setNodeField(card, "best", "科技 " + info.bestRank);
                setNodeField(card, "rb", info.rebirths + " 次");
                setNodeField(card, "threat", info.endless ? "×" + (Math.round(info.threat * 100) / 100).toFixed(2) : "仅无尽难度生效");
                var tw = card.querySelector('[data-cn-node="threat-wrap"]');
                if (tw) tw.classList.toggle("is-off", !info.endless);
            }
        }

        var tuto = document.querySelector(".tuto_bg");
        if (tuto) {
            var body = tuto.querySelector(".modal-body");
            var list = tuto.querySelector(".modal-body .overflow-auto.d-flex.flex-column");
            var gg = window.__cv3;
            if (body && list && gg && gg.ds && gg.ds.cn3PreviewNextNode) {
                var banner = tuto.querySelector(".cn-node-banner");
                if (!banner) {
                    banner = markNoTranslate(document.createElement("div"));
                    banner.className = "cn-node-banner";
                    banner.innerHTML =
                        '<i class="fas fa-route" aria-hidden="true"></i>' +
                        '<div><small>下一世轮回节点 · NEXT REBIRTH NODE</small><b></b><span></span></div>';
                    body.insertBefore(banner, body.firstChild);
                }
                var bi = gg.ds.cn3PreviewNextNode();
                var title = "「" + bi.nextEra + "」 · 科技等级 " + bi.nextRank;
                var sub = (bi.endless ? "无尽威胁 ×" + bi.threat.toFixed(2) + " · " : "") +
                    "历史最高科技 " + bi.bestRank + " · 已转生 " + bi.rebirths + " 次";
                var bEl = banner.querySelector("b");
                var sEl = banner.querySelector("span");
                if (bEl && bEl.textContent !== title) bEl.textContent = title;
                if (sEl && sEl.textContent !== sub) sEl.textContent = sub;
            }
        }
    }

    function run() {
        enhanceTopbar();
        enhanceHome();
        enhanceThemeOptions();
        enhanceNodeInfo();
        enhanceBattleOptions();
        enhanceSidebar();
        enhanceBilingualHeadings();
        enhanceTabs();
        enhanceInputs();
        cleanupDeadOptions();
        cleanupSupportPage();
        enhanceSimulator();
        enhanceReportDetail();
        if (window.__cn3_achievements && window.__cn3_achievements.ensureNav) {
            window.__cn3_achievements.ensureNav();
        }
    }

    var scheduled = false;
    function scheduleRun() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(function () {
            scheduled = false;
            try { run(); } catch (e) { /* 忽略增强层错误，避免影响游戏 */ }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", scheduleRun);
    } else {
        scheduleRun();
    }

    var observer = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
            var m = mutations[i];
            if (m.addedNodes && m.addedNodes.length) { scheduleRun(); return; }
            if (m.type === "characterData") { scheduleRun(); return; }
        }
    });
    if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    } else {
        document.addEventListener("DOMContentLoaded", function () {
            observer.observe(document.body, { childList: true, subtree: true, characterData: true });
            scheduleRun();
        });
    }
})();
