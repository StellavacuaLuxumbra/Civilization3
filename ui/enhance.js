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
    var T = window.cn3T || function (zh, en) { return zh; };
    var F = window.cn3Fmt || function (zh, en, p) { return zh; };
    var IS_EN = !!(window.cn3IsEn && window.cn3IsEn());

    var EMBLEM_SRC = "assets/img/emblem.svg";
    var THEME_KEY = "cn3_theme";
    var LANG_REDIRECT_KEY = "cn3_lang_redirect";
    var pendingLangRedirect = null;
    try {
        pendingLangRedirect = sessionStorage.getItem(LANG_REDIRECT_KEY);
        if (pendingLangRedirect) sessionStorage.removeItem(LANG_REDIRECT_KEY);
    } catch (e) { pendingLangRedirect = null; }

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
        var tip = light ? T("切换为暗色主题", "Switch to dark theme") : T("切换为亮色主题", "Switch to light theme");

        var topBtns = document.querySelectorAll("app-topbar .cn-theme-toggle");
        for (var i = 0; i < topBtns.length; i++) {
            setBtnState(topBtns[i], light ? "light" : "dark",
                '<i class="fas ' + icon + '"></i>', tip);
        }

        var homeBtns = document.querySelectorAll("app-home .cn-theme-home");
        for (var h = 0; h < homeBtns.length; h++) {
            setBtnState(homeBtns[h], light ? "light" : "dark",
                '<i class="fas ' + icon + '"></i><span>' + (light ? T("暗色模式", "Dark mode") : T("亮色模式", "Light mode")) + '</span>', tip);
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

    /* ---------- 界面语言切换（简体中文 / English） ---------- */
    var LANG_KEY = "cn3_lang";

    function getLang() {
        return IS_EN ? "en" : "zh";
    }

    function applyLang(lang, persist) {
        lang = lang === "en" ? "en" : "zh";
        if (!persist) {
            updateLangUI();
            return;
        }
        if (lang === getLang()) return;
        try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* ignore */ }
        try { sessionStorage.setItem(LANG_REDIRECT_KEY, location.hash || "#home"); } catch (e) { /* ignore */ }
        /* 切换语言会重新载入页面，先触发一次游戏保存，避免丢失进度 */
        try {
            var btns = document.querySelectorAll("app-topbar button");
            var saveBtn = null;
            for (var i = 0; i < btns.length; i++) {
                if (/保存|Save/i.test(btns[i].textContent || "") || /保存|Save/i.test(btns[i].title || "")) { saveBtn = btns[i]; break; }
            }
            if (saveBtn) saveBtn.click();
        } catch (e) { /* ignore */ }
        setTimeout(function () { location.reload(); }, 500);
    }

    function toggleLang() {
        applyLang(getLang() === "en" ? "zh" : "en", true);
    }

    function langButtonTitle() {
        return IS_EN ? "Switch interface language to Chinese" : "切换界面语言为英文";
    }

    function makeLangButton(extraClass) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "cn-lang-toggle" + (extraClass ? " " + extraClass : "");
        b.setAttribute("data-cn-no-translate", "1");
        b.addEventListener("click", toggleLang);
        return b;
    }

    function updateLangUI() {
        var lang = getLang();
        var tip = langButtonTitle();
        var topBtns = document.querySelectorAll("app-topbar .cn-lang-toggle");
        for (var i = 0; i < topBtns.length; i++) {
            setBtnState(topBtns[i], lang, '<span>' + (lang === "en" ? "中文" : "EN") + '</span>', tip);
        }
        var homeBtns = document.querySelectorAll("app-home .cn-lang-home");
        for (var h = 0; h < homeBtns.length; h++) {
            setBtnState(homeBtns[h], lang, '<i class="fas fa-language"></i><span>' + (lang === "en" ? "中文" : "English") + '</span>', tip);
        }
        var choices = document.querySelectorAll(".cn-lang-choice");
        for (var c = 0; c < choices.length; c++) {
            var active = choices[c].getAttribute("data-cn-lang-set") === lang;
            if (choices[c].classList.contains("active") !== active) choices[c].classList.toggle("active", active);
            choices[c].setAttribute("aria-pressed", active ? "true" : "false");
        }
    }

    window.__cn3_language = {
        get: getLang,
        set: function (lang) { applyLang(lang, true); },
        toggle: toggleLang
    };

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
        [/帝国|^Empire/, "fa-crown", "Empire"],
        [/^城市$|^City$/, "fa-city", "City"],
        [/^科学$|^Science$/, "fa-flask", "Science"],
        [/社会政策|政策|Social Policies|^Policies$/, "fa-scroll", "Social Policies"],
        [/^世界$|^World$/, "fa-globe-asia", "World"],
        [/进攻|^Attacks/, "fa-bolt", "Attacks & Transfers"],
        [/战斗报告|报告|Battle Reports|^Reports$/, "fa-file-alt", "Battle Reports"],
        [/模拟器|Simulator/, "fa-calculator", "Battle Simulator"],
        [/^通知$|^Notifications$/, "fa-bell", "Notifications"],
        [/^外交$|^Diplomacy$/, "fa-handshake", "Diplomacy"],
        [/^(力量|神力)$|^Powers$/, "fa-magic", "Powers"],
        [/每日|Daily/, "fa-gift", "Daily Bonus"],
        [/^神祇$|^Deity$|^Deities$/, "fa-ankh", "Deities"],
        [/^帮助$|^Help$/, "fa-question-circle", "Help"],
        [/^选项$|^Options$/, "fa-sliders-h", "Options"],
        [/赞助|鸣谢|About & Credits|^Support$/, "fa-heart", "About & Credits"],
        [/最小化|^Minimize$/, "fa-angle-double-left", "Minimize"]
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
        "empire": [T("帝国", "Empire"), "fa-crown"],
        "city": [T("城市", "City"), "fa-city"],
        "science": [T("科学", "Science"), "fa-flask"],
        "policies": [T("社会政策", "Social Policies"), "fa-scroll"],
        "social policies": [T("社会政策", "Social Policies"), "fa-scroll"],
        "world": [T("世界", "World"), "fa-globe-asia"],
        "attacks": [T("进攻与运输", "Attacks & Transfers"), "fa-bolt"],
        "attacks & transfers": [T("进攻与运输", "Attacks & Transfers"), "fa-bolt"],
        "reports": [T("战斗报告", "Battle Reports"), "fa-file-alt"],
        "battle reports": [T("战斗报告", "Battle Reports"), "fa-file-alt"],
        "simulator": [T("战斗模拟器", "Battle Simulator"), "fa-calculator"],
        "battle simulator": [T("战斗模拟器", "Battle Simulator"), "fa-calculator"],
        "notifications": [T("通知", "Notifications"), "fa-bell"],
        "diplomacy": [T("外交", "Diplomacy"), "fa-handshake"],
        "powers": [T("神力", "Powers"), "fa-magic"],
        "daily": [T("每日奖励", "Daily Bonus"), "fa-gift"],
        "deity": [T("神祇", "Deities"), "fa-ankh"],
        "help": [T("帮助", "Help"), "fa-question-circle"],
        "options": [T("选项", "Options"), "fa-sliders-h"],
        "support": [T("关于与鸣谢", "About & Credits"), "fa-heart"],
        "support & credits": [T("关于与鸣谢", "About & Credits"), "fa-heart"],
        "expand": [T("展开侧栏", "Expand sidebar"), "fa-angle-double-right"]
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
            brand.title = T("文明III · 返回城市", "Civilization III · Back to City");
            brand.setAttribute("aria-label", T("文明III 首页", "Civilization III Home"));
            brand.innerHTML = '<img src="' + EMBLEM_SRC + T('" alt=""><span class="cn-brand-name">文明<span>III</span></span>', "\" alt=\"\"><span class=\"cn-brand-name\">Civilization <span>III</span></span>");
            nav.insertBefore(brand, nav.firstChild);
        }
        var ml = nav.querySelector(":scope > .ml-auto");
        if (ml) {
            if (!ml.querySelector(".cn-theme-toggle")) {
                var btn = makeThemeButton("");
                var saveGroup = ml.querySelector(".btn-group");
                if (saveGroup) ml.insertBefore(btn, saveGroup);
                else ml.insertBefore(btn, ml.firstChild);
            }
            if (!ml.querySelector(".cn-lang-toggle")) {
                var langBtn = makeLangButton("");
                var themeBtn = ml.querySelector(".cn-theme-toggle");
                if (themeBtn) ml.insertBefore(langBtn, themeBtn);
                else {
                    var sg = ml.querySelector(".btn-group");
                    if (sg) ml.insertBefore(langBtn, sg);
                    else ml.insertBefore(langBtn, ml.firstChild);
                }
            }
        }
        updateThemeUI();
        updateLangUI();
    }

    /* ---------- 首页：徽记 / 中英副标题 / 标语 / 双语亮点标签 ---------- */
    function enhanceHome() {
        var home = document.querySelector("app-home .homepage");
        if (!home) return;
        if (!home.querySelector(":scope > .cn-theme-home")) {
            home.appendChild(makeThemeButton("cn-theme-home"));
        }
        if (!home.querySelector(":scope > .cn-lang-home")) {
            home.appendChild(makeLangButton("cn-lang-home"));
        }
        updateThemeUI();
        updateLangUI();
        var host = home.querySelector(":scope > div:not(.position-absolute)") || home.firstElementChild;
        if (!host) return;

        if (!host.querySelector(".cn-home-brand")) {
            var brand = document.createElement("div");
            brand.className = "cn-home-brand";
            brand.innerHTML =
                '<img src="' + EMBLEM_SRC + T('" alt="文明III 徽记">', "\" alt=\"Civilization III emblem\"") +
                '<div class="cn-home-brand-sub"><span class="cn-home-rule"></span><span class="cn-home-brand-en" data-cn-no-translate="1">' +
                T("CIVIDLIZATION III", "ENHANCED EDITION") +
                '</span><span class="cn-home-rule"></span></div>';
            host.insertBefore(brand, host.firstChild);
        }

        var h1 = host.querySelector("h1");
        if (!h1) return;

        /* 副标题下方补充英文原名：奇点远征更新 / Singularity Odyssey Update（仅中文模式） */
        var sub = h1.querySelector(":scope > div");
        if (sub) {
            var subEn = sub.querySelector(".cn-home-sub-en");
            if (IS_EN) {
                if (subEn && subEn.parentNode) subEn.parentNode.removeChild(subEn);
            } else if (!subEn) {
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
            tagline.textContent = T("跨越文明兴衰，迎战虚空彼岸的异星据点", "Cross the rise and fall of civilizations and face the alien strongholds beyond the void");
            h1.insertAdjacentElement("afterend", tagline);
        }

        if (!host.querySelector(".cn-home-tags")) {
            var tags = document.createElement("div");
            tags.className = "cn-home-tags";
            var items = [
                ["v3.0.1", "", "cn-home-tag cn-home-tag-ver"],
                [T("手机适配", "Mobile Ready"), "Mobile Ready", "cn-home-tag"],
                [T("战术指挥", "Tactical Command"), "Tactical Command", "cn-home-tag"],
                [T("军校", "Officer Academy"), "Officer Academy", "cn-home-tag"],
                [T("无尽轮回", "Endless"), "Endless", "cn-home-tag"],
                [T("轮回节点", "Rebirth Node"), "Rebirth Node", "cn-home-tag"],
                [T("明暗主题", "Light & Dark"), "Light & Dark", "cn-home-tag"],
                [T("帝国成就", "Achievements"), "Achievements", "cn-home-tag"],
                [T("奇遇宝珠", "Encounter Orb"), "Encounter Orb", "cn-home-tag"],
                [T("诸侯王", "Vassal Kings"), "Vassal Kings", "cn-home-tag"],
                [T("5000×5000 无垠世界", "5000×5000 Boundless World"), "Boundless World", "cn-home-tag"],
                [T("万国文明", "Diverse Civilizations"), "Diverse Civilizations", "cn-home-tag"],
                [T("六百里加急", "600-Li Express"), "600-Li Express", "cn-home-tag"]
            ];
            for (var i = 0; i < items.length; i++) {
                var chip = document.createElement("span");
                chip.className = items[i][2];
                chip.appendChild(document.createTextNode(items[i][0]));
                if (items[i][1] && !IS_EN) {
                    var small = markNoTranslate(document.createElement("small"));
                    small.textContent = items[i][1];
                    chip.appendChild(small);
                }
                tags.appendChild(chip);
            }
            tagline.insertAdjacentElement("afterend", tags);
        }

        /* 选择文明界面：标题补充英文（仅中文模式） */
        var titles = IS_EN ? [] : host.querySelectorAll("b, h2, h3, h4");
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
        if (IS_EN) return;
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
                var enMini = IS_EN ? "" : enForLabel(meta[0]);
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
        if (IS_EN) return;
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
        if (IS_EN) return;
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
        var inputs = document.querySelectorAll('input[placeholder="Name"], input[placeholder="名称"], input[placeholder="请输入名称（Name）"], input[placeholder="Enter a name (Name)"]');
        for (var i = 0; i < inputs.length; i++) {
            inputs[i].placeholder = T("请输入名称（Name）", "Enter a name (Name)");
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
            T('<div class="cn-changelog-card" role="dialog" aria-modal="true" aria-label="更新日志">', "<div class=\"cn-changelog-card\" role=\"dialog\" aria-modal=\"true\" aria-label=\"Changelog\">") +
            T('<div class="cn-changelog-head"><div><h3>更新日志 <span>Changelog</span></h3><p>文明III 本地增强版</p></div>', "<div class=\"cn-changelog-head\"><div><h3>Changelog <span>Changelog</span></h3><p>Civilization III Enhanced Edition</p></div>") +
            T('<button type="button" class="cn-changelog-close" aria-label="关闭">×</button></div>', "<button type=\"button\" class=\"cn-changelog-close\" aria-label=\"Close\">×</button></div>") +
            '<div class="cn-changelog-body">' +
            T('<h4>v3.0.1 <small>完整汉化 · 无垠世界 · 诸侯王 · 六百里加急 · 手机版</small></h4><ul>' +
                '<li><b>诸侯王系统：</b>总督可升级为诸侯王，经费固定为当前总督经费的 10 倍；诸侯王可派出远征探索地图、讨伐新国家并占领城市。后期（时代等级 16+）诸侯王战力自动超越所有文明，成为天下最强。</li>' +
                '<li><b>5000×5000 无垠世界与万国文明：</b>地图扩展至 ±2500（约 5000×5000），采用稀疏探索记录与程序化地形，旧存档原有地图区域完整保留；探索途中动态生成 16 种类型、各具特色与配色的新文明，并支持图鉴收录与发现奖励。</li>' +
                '<li><b>前期留存与粘性玩法：</b>城市页新增「开拓」面板：探索令自动恢复（离线也恢复）、探索队自动/定向探索、探索地点奇遇、开拓金库（超额金币自动补给城市）、每日任务与连续签到、前期开拓任务、探索里程碑加速与文明图鉴；离线期间探索队继续推进并结算收益。</li>' +
                '<li><b>世界地图调兵 / 运金与六百里加急：</b>在世界地图选中己方城市可直接点击「派兵 / 运金」前往其他城市，并在调遣弹窗勾选「六百里加急」：行军 / 运金速度提升至 200%，派兵时随机阵亡约 10% 军队。</li>' +
                '<li><b>手机版界面重构：</b>顶栏改为单行横向拖动；城市页顶部状态条横向滑动，市民 / 部队 / 建筑三张卡片改为左右滑动切换；首页亮点标签横向滑动；神祇与每日奖励快捷入口移入抽屉，移除遮挡内容的悬浮按钮；世界地图右上控制按钮横排。</li>' +
                '<li><b>完整汉化：</b>补全帮助页面（含改良设施 / 地形 / 宗教 / 战争 / 外交 / 金币等章节）、建造与科技说明、动态消息、按钮与悬浮提示等遗漏文本；新增 title / placeholder / aria-label 属性翻译，界面与提示基本不再夹杂英文。</li>' +
                '<li><b>中英文切换：</b>选项页新增「界面语言」卡片，首页右上角与游戏顶栏也提供快捷切换（默认简体中文）。支持 <b>简体中文</b> 与 <b>English</b>：英文模式保留游戏原版英文，并同步切换战术指挥、战报复盘、成就、奇遇、模拟器、选项卡片与更新日志等全部自定义界面；切换前自动保存进度，语言偏好保存在 localStorage（cn3_lang）。</li>' +
                '<li><b>手机版适配：</b>侧栏改为抽屉导航，顶栏压缩为紧凑双行；城市、科技树、世界地图、选项、帮助、模拟器、弹窗与表单全面适配触屏；世界地图支持单指拖动与双指缩放；标签页可横向滑动，新游戏难度卡片双列显示；适配刘海屏安全区与 iOS 输入不缩放。</li>' +
                '<li><b>多战场与战斗提示：</b>战斗过程中有新部队抵达时弹出「新部队到来！」提示并新增战斗标签页；同时发生多场战斗时以标签页并存，切换标签会保留各自阵型、回合与战况；敌军进攻也会弹出「守卫战」提示并进入手动守卫作战（可自动委任，守卫战不可撤退）。</li>' +
                '<li><b>攻占驻军分配：</b>攻占城市后不再自动撤回全部部队：弹出驻军分配窗口，默认全部留守，可按兵种调整留守数量；未留守部队携带战利品返回出发城市，避免占领后的城市无人驻守。</li>' +
                '<li><b>行军驿站（新建筑）：</b>由「骑术」解锁，需要市政厅与马厩；从本城出发的部队与人员行军速度 <b>+35%</b>，覆盖进攻、返回、侦察兵、工人与考古学家移动，可与道路 / 铁路倍率叠加。</li>' +
                '<li><b>道路修建调整：</b>道路与铁路按路径长度收费（道路每格 80 金币），点击道路目标后沿城市到目标的路径逐格自动铺设；工人不会被消耗，只需支付金币，完工后仍可继续下令。</li>' +
                '<li><b>城市名完整汉化：</b>补全 26 个文明共 1035 条（1026 个不重复）城市名的中文译名，世界地图、城市列表、顶栏、战报与提示同步显示中文；英文模式保留原版英文城市名。</li>' +
                '</ul>',
                '<h4>v3.0.1 <small>Boundless World · Vassal Kings · 600-Li Express · Full Localization · Mobile</small></h4><ul>' +
                '<li><b>Vassal Kings:</b> Governors can be promoted to Vassal Kings at 10× the current Governor funding. Vassal Kings lead Grand Expeditions to explore the map, fight new nations and capture cities. From the late game (era rank 16+), their power automatically eclipses every civilization.</li>' +
                '<li><b>5000×5000 Boundless World & Diverse Civilizations:</b> the world expands to ±2500 (about 5000×5000) using sparse exploration records and procedural terrain while fully preserving the original map area of old saves. 16 distinct civilization archetypes with unique names, colors and traits are generated dynamically during exploration, with a codex and discovery rewards.</li>' +
                '<li><b>Early-game retention & stickiness:</b> a new Frontier panel on the city page offers recharging survey tokens (also offline), auto/directional survey parties, exploration sites, a Frontier Reserve that auto-credits overflow gold, daily tasks and streak gifts, early quests, exploration milestones with permanent speed boosts, and a civilization codex. Active parties keep exploring offline and report gains on return.</li>' +
                '<li><b>World-map troop / gold dispatch & 600-Li Express:</b> select one of your cities on the world map to dispatch troops or send gold to another city with clear buttons. The dispatch dialog adds a "600-Li Express" checkbox: march / transport speed becomes 200%, while about 10% of dispatched troops perish at random when moving troops.</li>' +
                '<li><b>Mobile UI redesign:</b> the topbar is a single horizontally draggable row; the city top status strip scrolls sideways and the citizens / troops / buildings cards swipe horizontally; home highlight tags scroll horizontally; Deities and Daily shortcuts move into the drawer and floating overlay buttons are removed; world-map controls are laid out horizontally.</li>' +
                '<li><b>Full Chinese localization:</b> filled missing translations across Help (improvements / terrain / religion / war / diplomacy / gold sections), building and tech descriptions, dynamic messages, buttons and tooltips; added title / placeholder / aria-label attribute translation so the interface is no longer mixed with English.</li>' +
                '<li><b>Chinese / English switch:</b> Options adds an Interface Language card, with quick toggles at the home corner and in the topbar (Simplified Chinese by default). Supports <b>Chinese</b> and <b>English</b>: English mode keeps the original game text and also translates all custom UI including Tactical Command, Tactical Debrief, Achievements, Encounters, Simulator panel, Options cards and Changelog. Progress is saved before reload; preference is stored in localStorage (cn3_lang).</li>' +
                '<li><b>Mobile support:</b> the sidebar becomes an off-canvas drawer and the topbar shrinks to two compact rows; city, tech tree, world map, options, help, simulator, modals and forms are touch-friendly; the world map supports one-finger pan and pinch zoom; tabs scroll horizontally and new-game difficulty cards use two columns; notch safe areas and iOS input zoom are handled.</li>' +
                '<li><b>Multi-battle tabs & notices:</b> when new troops arrive during a battle, a "New troops have arrived!" notice appears and a new battle tab is added; simultaneous battles coexist as tabs that preserve each battle\'s formation, round and log when switched; enemy attacks trigger a "Defense battle!" notice and open manual defense (auto-resolve available; retreat disabled in defense).</li>' +
                '<li><b>Garrison assignment:</b> after capturing a city, troops no longer automatically return in full: a garrison dialog opens with all troops kept by default, allowing per-unit adjustments; unkept troops return home with plunder, so captured cities are not left undefended.</li>' +
                '<li><b>March Relay (new building):</b> unlocked by Horseriding; requires Town Hall and Stables. Troops and personnel marching from this city gain <b>+35%</b> speed, covering attacks, returns, scouts, workers and archaeologists, stacking with road / railroad multipliers.</li>' +
                '<li><b>Road construction rework:</b> roads and railroads are priced by route length (Road: 80 gold per tile); targeting a road builds every missing tile along the path from the city; workers are no longer consumed and you only pay gold.</li>' +
                '<li><b>Full city-name localization:</b> Chinese names for all 1035 (1026 unique) city names across 26 civilizations, applied to the world map, city lists, topbar, reports and notices; English mode keeps original English city names.</li>' +
                '</ul>') +
            T('<h4><small>新建筑「军校」 · 军官团加成</small></h4><ul>', "<h4><small>New Building \"Officer Academy\" · Officer Corps Bonuses</small></h4><ul>") +
            T('<li><b>新增建筑「军校 / Officer Academy」：</b>由「战术学」解锁，需要市政厅、兵营与训练中心。招募速度 +25%，本城城防 +25%；AI 会正常建造，轮回节点达到 8 级时也会随时代自动建成。</li>', "<li><b>New building \"Officer Academy\":</b> unlocked by Tactics; requires Town Hall, Barracks and Training Center. +25% recruitment speed, +25% city defense; AI builds it normally and Rebirth Node 8 grants it automatically with the era's buildings.</li>") +
            T('<li><b>战术战斗加成：</b>拥有任意军校的一方，在战术战斗中初始士气 +8，且敌方【斩首指挥】需要额外 1 回合才能击杀己方总督（3 回合，仍会被【固守】击退进度）。手动指挥与自动结算均生效，战前部署与战斗界面会显示军校加持标记；与现有「军事学院」的招募加成可叠加。</li>', "<li><b>Tactical bonuses:</b> a side that owns any Officer Academy starts tactical battles with +8 morale, and enemy Decapitation Strike needs 1 extra round to kill its governor (3 rounds; still hindered by Hold). Applies to manual and auto battles; deployment and battle screens show an Academy badge; stacks with Military Academy's recruitment bonus.</li>") +
            '</ul>' +
            T('<h4><small>战术指挥 · 回合制战斗重做</small></h4><ul>', "<h4><small>Tactical Command · Turn-Based Combat Rework</small></h4><ul>") +
            T('<li><b>手动指挥回合制战斗：</b>选项页新增「战斗指挥」开关（默认手动指挥）。手动模式下，你主动进攻敌城的部队抵达时会暂停游戏并进入战术指挥界面：战前选择阵型、查看敌我兵力与工事，随后每回合选择战术指令与优先目标，并可随时自动委任或撤退；防御战、AI 混战与战斗模拟器仍由同一战术引擎自动结算。</li>', "<li><b>Manual turn-based combat:</b> Options adds a Battle Command switch (manual by default). In manual mode, your attacks on enemy cities pause the game and open Tactical Command: choose a formation and inspect forces and fortifications, then pick tactics and priority targets each round; auto-resolve or retreat at any time. Defense, AI battles and the simulator still resolve automatically with the same tactical engine.</li>") +
            T('<li><b>策略与克制：</b>三种阵型（方圆 / 锋矢 / 雁行）× 六种战术（猛攻 / 固守 / 齐射 / 包抄 / 攻城 / 预备队）× 四种优先目标（均衡 / 压制远程 / 反制骑兵 / 斩首指挥）。新增士气系统与崩溃溃退、逐层攻城与城防减伤、兵种分工（步兵 / 骑兵 / 远程 / 攻城）与克制、多兵种协同 +8%、预备队每战一次强化。</li>', "<li><b>Strategy & counters:</b> 3 formations (Square / Arrowhead / Echelon) × 6 tactics (Assault / Hold / Volley / Flank / Siege / Reserves) × 4 priorities (Balanced / Suppress Ranged / Counter Cavalry / Decapitation Strike). Adds morale and routs, layered sieges and city damage reduction, unit roles and counters, +8% combined arms, and once-per-battle Reserves.</li>") +
            T('<li><b>总督与情报：</b>总督提供士气与指挥加成；连续两回合【斩首指挥】（且敌方未【固守】）可击杀总督，进攻方总督阵亡将无法占领城市，【固守】可阻挠斩首进度。战斗界面显示敌军动向推测与军师建议，战报记录回合数、双方损失、摧毁工事与总督结果。</li>', "<li><b>Governors & intel:</b> governors grant morale and command bonuses; two consecutive Decapitation Strike rounds (unless the enemy Holds) kill a governor, and a dead attacking governor prevents city capture; Hold hinders progress. The battle UI shows estimated enemy intent and advisor tips; reports record rounds, losses, destroyed forts and governor outcomes.</li>") +
            '</ul>' +
            T('<h4><small>无尽轮回 · 动态转生节点 · 存档瘦身</small></h4><ul>', "<h4><small>Endless · Dynamic Rebirth Nodes · Save Slimming</small></h4><ul>") +
            T('<li><b>无尽轮回难度：</b>新增第五档难度「无尽轮回 / Endless」——AI 与蛮族持续进攻、无视时代限制，AI 产能与招募大幅提升，敌方强度随轮回节点与转生次数持续增长，外星据点更多更强，亡国概率大幅提升。</li>', "<li><b>Endless difficulty:</b> new 5th difficulty \"Endless\" — AI and barbarians attack constantly, ignoring era limits; AI production and recruitment are greatly boosted; enemy strength scales with node and rebirth count; alien strongholds are more numerous and stronger, and collapse is much more likely.</li>") +
            T('<li><b>动态转生节点：</b>转生不再回到史前时代——根据历史最高科技、进度与转生次数计算动态节点；下一世你与所有文明一起从该节点开局，同步继承对应科技、建筑、人口、金币与军队，并点亮更大范围地图。选项页新增「轮回节点」信息卡，转生选文明弹窗显示下一世节点。</li>', "<li><b>Dynamic rebirth nodes:</b> rebirth no longer returns to prehistory — the next node is computed from best science, progress and rebirth count; you and every civilization start from that node, inheriting matching sciences, buildings, population, gold and troops, and revealing a larger area. Options adds a Rebirth Node card; the rebirth civilization picker previews the next node.</li>") +
            T('<li><b>存档瘦身：</b>重写存档结构——探索地块使用区间压缩，地图 / 遗迹 / 建筑 / 城市 / 玩家默认字段紧凑编码，新存档采用 gzip + Base64 格式（cn3z1），避免旧 AES 加密导致的体积膨胀；旧版存档仍可无缝读取，导出 / 导入同样兼容。</li>', "<li><b>Save slimming:</b> reworked save format — explored tiles use RLE, map/relics/buildings/cities/player defaults are compactly encoded, and new saves use gzip + Base64 (cn3z1) instead of bloated legacy AES; old saves still load seamlessly and export/import remain compatible.</li>") +
            '</ul>' +
            T('<h4><small>亮暗双主题 · 世界地图修复</small></h4><ul>', "<h4><small>Light/Dark Themes · World Map Fixes</small></h4><ul>") +
            T('<li><b>亮色 / 暗色主题：</b>新增“晨曦羊皮纸”亮色主题与“帝国金辉”暗色主题；首页右上角、顶栏及「选项」页均可一键切换，主题偏好保存在本机并在下次打开时自动恢复（首屏加载壳同步适配，无闪屏）。</li>', "<li><b>Light / Dark themes:</b> adds the \"Morning Parchment\" light theme and \"Imperial Dawn\" dark theme; switch from the home corner, topbar or Options. Preference is saved locally and restored on next visit (boot shell matches to avoid flashes).</li>") +
            T('<li><b>世界地图修复：</b>修复新开局或未探索存档打开世界地图时只显示空白的问题——自动点亮首都周边 5×5 区域，首次打开自动居中到首都；带坐标的地图跳转定位更精确。</li>', "<li><b>World map fixes:</b> fixes blank world maps on new games or saves with no exploration — reveals a 5×5 area around the capital and centers on it on first open; coordinate links are more accurate.</li>") +
            T('<li><b>界面适配：</b>顶栏、侧栏、首页、城市、科技树、世界地图、政策、模拟器、成就 / 更新日志弹窗、提示与表单全面适配亮色主题。</li>', "<li><b>UI themes:</b> topbar, sidebar, home, city, tech tree, world map, policies, simulator, achievements / changelog modals, toasts and forms fully support the light theme.</li>") +
            '</ul>' +
            T('<h4><small>帝国成就 · 稀有宝珠 · 窄屏城市页</small></h4><ul>', "<h4><small>Empire Achievements · Rare Orbs · Narrow City Page</small></h4><ul>") +
            T('<li><b>帝国成就系统：</b>新增 26 项成就，涵盖发展、科技、文明、军事、探索与奇遇；侧栏新增「成就」入口与解锁进度，游戏过程中自动检测并弹出勋章提示，成就面板支持分类筛选与进度条。</li>', "<li><b>Achievements:</b> 26 achievements across growth, science, culture, military, exploration and mystery; sidebar entry with progress, automatic detection and medal toasts; the panel supports category filters and progress bars.</li>") +
            T('<li><b>奇遇宝珠升级：</b>除普通奇点宝珠外，新增 <b>黄金宝珠</b>（双倍奖励）与 <b>深空宝珠</b>（三倍奖励），拥有独立配色、标签与倒计时；收集宝珠可解锁对应成就。</li>', "<li><b>Encounter Orb upgrade:</b> besides the common Singularity Orb, adds Golden Orb (×2 reward) and Void Orb (×3 reward) with unique colors, labels and timers; collecting orbs unlocks achievements.</li>") +
            T('<li><b>城市页窄屏优化：</b>缩窄窗口时部队 / 建筑面板更高、更易滚动，列表可见条目更多。</li>', "<li><b>City page on narrow screens:</b> troop and building panels grow taller and scroll more easily, showing more entries.</li>") +
            '</ul>' +
            T('<h4><small>悬浮详情修复 · 世界全图缩放</small></h4><ul>', "<h4><small>Popover Fixes · World Overview</small></h4><ul>") +
            T('<li><b>详情浮窗修复：</b>部队 / 建筑等悬浮详情改为挂载到 body，不再被面板的滚动与裁剪区域挡住；其余弹窗类提示同步修复。</li>', "<li><b>Popover fixes:</b> troop/building hover details mount to body so panel scrolling and clipping no longer hide them; other modal hints fixed too.</li>") +
            T('<li><b>世界地图全图浏览：</b>最小缩放由 4× 降至 0.5×，缩小时自动切换为势力色圆点总览并高亮首都，可一屏看完全部 91×91 地图。</li>', "<li><b>World map overview:</b> minimum zoom lowered from 4× to 0.5×; low zoom switches to a colored strategic dot overview with a highlighted capital, showing the entire 91×91 map at once.</li>") +
            '</ul>' +
            T('<h4><small>中文母语化 · 战斗改进 · 失效功能清理</small></h4><ul>', "<h4><small>Chinese Localization · Combat Fixes · Cleanup</small></h4><ul>") +
            T('<li><b>中文母语化：</b>重写旧版机翻文本，统一“蛮族 / 金币 / 产能 / 神力 / 地块改良”等术语；界面标题、侧栏导航、标签页与首页标签均改为中英双语标注。</li>', "<li><b>Chinese localization:</b> rewrote machine-translated text and unified terms (Barbarians / Gold / Production / Powers / Improvements); headings, sidebar, tabs and home tags show bilingual labels.</li>") +
            T('<li><b>战斗系统：</b>修复攻城阶段全军误判与远程伤亡重复结算问题；攻城器械按火力逐层摧毁城墙 → 城堡 → 要塞并即时削弱城防；新增长矛克骑兵、骑兵突袭远程/攻城、多兵种协同加成；战斗模拟器新增一键填兵、交换、清空、实时汇总与克制说明。</li>', "<li><b>Combat:</b> fixed siege-phase misjudgement and double ranged casualties; siege engines destroy Walls → Castle → Fortress layer by layer and immediately reduce city defense; added pike counters, cavalry raids on ranged/siege, combined-arms bonus; simulator adds fill/swap/clear, live totals and counter notes.</li>") +
            T('<li><b>移除失效功能：</b>移除无法使用的 Kreds 赞助按钮、过期的外部更新日志链接、无效的深色主题开关与未加载的 Kongregate 脚本。</li>', "<li><b>Dead feature removal:</b> removed the unusable Kreds button, expired external changelog link, ineffective dark theme switch and unloaded Kongregate script.</li>") +
            '</ul>' +
            T('<h4><small>UI 重设计 · 地图扩展 · 外星据点</small></h4><ul>', "<h4><small>UI Redesign · Map Expansion · Alien Strongholds</small></h4><ul>") +
            T('<li>“帝国金辉”主题与文明III 徽记，重做首页、顶栏、侧栏、城市、科技树、世界地图与弹窗。</li>', "<li>\"Imperial Dawn\" theme and Civilization III emblem; redrew home, topbar, sidebar, city, tech tree, world map and modals.</li>") +
            T('<li>地图 61×61 → 91×91，旧存档自动扩展；蛮族村落 260、遗迹 330。</li>', "<li>Map 61×61 → 91×91, old saves auto-expanded; 260 barbarian villages and 330 ruins.</li>") +
            T('<li>全图无敌国城市后，外星据点随机出现（最多 3 座，可攻占、可循环刷新）。</li>', "<li>Alien strongholds randomly appear after all rival cities are gone (up to 3; capturable and respawning).</li>") +
            T('<li>奇遇系统独立模块化，奇点宝珠改用 SVG 图标并加入倒计时环。</li>', "<li>Encounter system modularized; Singularity Orb uses an SVG icon and a countdown ring.</li>") +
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
                    ps[p].textContent = T("本游戏完全免费，不含任何广告，可完全离线游玩。", "This game is completely free, has no ads, and can be played fully offline.");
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
                link.textContent = T("查看本地更新日志", "View local changelog");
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
            T("进攻兵力 ", "Attacker troops ") + atkTotal + (done ? T("（剩余 ", " (remaining ") + atkRemain + T("）", ")") : "") +
            T(" ｜ 防守兵力 ", " | Defender troops ") + defTotal + (done ? T("（剩余 ", " (remaining ") + defRemain + T("）", ")") : ""));

        /* 防御工事状态 */
        var fortParts = [];
        var structs = [["walls", T("城墙", "Walls")], ["castle", T("城堡", "Castle")], ["fortress", T("要塞", "Fortress")]];
        for (var s = 0; s < structs.length; s++) {
            var has = panel.querySelector('input.cn-sim-mirror[data-cn-mirror="' + structs[s][0] + '"]');
            var res = app.querySelector("#" + structs[s][0] + "_result");
            if (has && has.checked) fortParts.push(structs[s][1] + (done ? (res && res.checked ? T("（已摧毁）", " (destroyed)") : T("（完好）", " (intact)")) : ""));
        }
        setText(".cn-sim-forts", T("防御工事：", "Fortifications: ") + (fortParts.length ? fortParts.join(T("、", ", ")) : T("无", "None")));

        var outcome, state = "idle";
        if (!done) {
            outcome = (atkTotal + defTotal === 0) ? T("填写双方兵力后点击「开始模拟」", "Enter both armies, then click \"Simulate\"") : T("点击「开始模拟」查看推演结果", "Click \"Simulate\" to see the forecast");
        } else if (defRemain <= 0 && atkRemain > 0) {
            outcome = T("进攻方获胜：守军已被全歼（需携带总督方能占领城市）", "Attacker wins: defenders wiped out (a governor is needed to capture the city)"); state = "win";
        } else if (atkRemain <= 0 && defRemain > 0) {
            outcome = T("进攻方全军覆没，防守方获胜", "Attacker annihilated; defender wins"); state = "lose";
        } else if (atkRemain <= 0 && defRemain <= 0) {
            outcome = T("两败俱伤：双方全军覆没", "Mutual destruction: both armies annihilated"); state = "draw";
        } else {
            outcome = T("守军仍有残余，进攻方未能破城", "Defenders remain; the attacker fails to take the city"); state = "lose";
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
                T('<button type="button" class="btn btn-sm btn-primary cn-sim-btn" data-cn-act="fill">填入我军驻军</button>', "<button type=\"button\" class=\"btn btn-sm btn-primary cn-sim-btn\" data-cn-act=\"fill\">Fill with our garrison</button>") +
                T('<button type="button" class="btn btn-sm btn-secondary cn-sim-btn" data-cn-act="swap">交换攻守</button>', "<button type=\"button\" class=\"btn btn-sm btn-secondary cn-sim-btn\" data-cn-act=\"swap\">Swap sides</button>") +
                T('<button type="button" class="btn btn-sm btn-danger cn-sim-btn" data-cn-act="clear">清空双方</button>', "<button type=\"button\" class=\"btn btn-sm btn-danger cn-sim-btn\" data-cn-act=\"clear\">Clear both</button>") +
                '</div>' +
                '<div class="cn-sim-stats"><span class="cn-sim-totals"></span><span class="cn-sim-forts"></span></div>' +
                '<div class="cn-sim-outcome" data-state="idle"></div>' +
                T('<div class="cn-sim-rules">兵种克制：长矛兵结阵反击骑兵；骑兵包抄优先突袭远程 / 攻城；步 / 骑 / 远程或攻城混编时攻防 +8%；攻城器械按火力逐层摧毁城墙 → 城堡 → 要塞并即时降低城防。模拟沿用实战的战术引擎（阵型、士气、战术、斩首指挥）自动结算；手动模式下进攻敌城可进入回合制战术指挥。</div>', "<div class=\"cn-sim-rules\">Counters: pikemen counter cavalry; cavalry flanking strikes ranged / siege first; mixed infantry/cavalry/ranged-or-siege grants +8% attack & defense; siege engines destroy Walls → Castle → Fortress layer by layer and immediately reduce city defense. Simulation resolves with the same tactical engine as battles (formations, morale, tactics, Decapitation Strike); in manual mode attacks on enemy cities open Tactical Command.</div>");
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
                T('<div><b>外观主题<small>Appearance</small></b><p>选择暗色或亮色界面配色，设置会自动保存在本机。</p></div>', "<div><b>Appearance<small>Color Scheme</small></b><p>Choose a dark or light interface color scheme. The setting is saved on this device.</p></div>") +
                '</div>' +
                T('<div class="cn-theme-choices" role="group" aria-label="外观主题">', "<div class=\"cn-theme-choices\" role=\"group\" aria-label=\"Appearance\">") +
                '<button type="button" class="cn-theme-choice" data-cn-theme-set="dark" aria-pressed="false">' +
                T('<i class="fas fa-moon" aria-hidden="true"></i><span>暗色<small>Dark</small></span></button>', "<i class=\"fas fa-moon\" aria-hidden=\"true\"></i><span>Dark<small>Imperial Dawn</small></span></button>") +
                '<button type="button" class="cn-theme-choice" data-cn-theme-set="light" aria-pressed="false">' +
                T('<i class="fas fa-sun" aria-hidden="true"></i><span>亮色<small>Light</small></span></button>', "<i class=\"fas fa-sun\" aria-hidden=\"true\"></i><span>Light<small>Morning Parchment</small></span></button>") +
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

    /* ---------- 选项页：界面语言卡片（简体中文 / English） ---------- */
    function enhanceLangOptions() {
        var app = document.querySelector("app-options");
        if (!app) return;
        if (!app.querySelector(".cn-lang-card")) {
            var card = markNoTranslate(document.createElement("div"));
            card.className = "cn-theme-card cn-lang-card";
            card.innerHTML =
                '<div class="cn-theme-card-head">' +
                '<i class="fas fa-language" aria-hidden="true"></i>' +
                '<div><b>' + T("界面语言", "Language") + '<small>' + T("Language", "Interface") + '</small></b>' +
                '<p>' + T("选择界面显示语言：简体中文或 English。切换后自动保存当前进度并重新载入页面。", "Choose the interface language: Chinese or English. Your progress is saved and the page reloads after switching.") + '</p></div></div>' +
                '<div class="cn-lang-choices" role="group" aria-label="' + T("界面语言", "Interface language") + '">' +
                '<button type="button" class="cn-lang-choice" data-cn-lang-set="zh" aria-pressed="false">' +
                '<i class="fas fa-language" aria-hidden="true"></i><span>' + T("中文", "Chinese") + '<small>' + T("简体中文", "Simplified Chinese") + '</small></span></button>' +
                '<button type="button" class="cn-lang-choice" data-cn-lang-set="en" aria-pressed="false">' +
                '<i class="fas fa-globe" aria-hidden="true"></i><span>English<small>' + T("英文", "English (US)") + '</small></span></button>' +
                '</div>' +
                '<div class="cn-node-foot">' + T("语言偏好保存在本机 localStorage（cn3_lang），并同步应用于游戏本体、自定义界面、战报与成就说明。", "The preference is stored locally (cn3_lang) and applies to the game, custom UI, reports and achievements.") + '</div>';
            var themeCard = app.querySelector(".cn-theme-card");
            if (themeCard && themeCard.parentNode === app) app.insertBefore(card, themeCard.nextSibling);
            else app.insertBefore(card, app.firstChild);
            var btns = card.querySelectorAll(".cn-lang-choice");
            for (var i = 0; i < btns.length; i++) {
                btns[i].addEventListener("click", function () {
                    applyLang(this.getAttribute("data-cn-lang-set"), true);
                });
            }
        }
        updateLangUI();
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
            case "defender_rout": return T("守军士气崩溃", "Defender morale collapsed");
            case "attacker_rout": return T("进攻方士气崩溃", "Attacker morale collapsed");
            case "defender_eliminated": return T("守军全军覆没", "Defenders annihilated");
            case "attacker_eliminated": return T("进攻方全军覆没", "Attacker annihilated");
            case "mutual": return T("两败俱伤", "Mutual destruction");
            case "timeout": return T("围攻超时", "Siege timed out");
            default: return meta.winner === "attacker" ? T("进攻方获胜", "Attacker wins") : T("防守方获胜", "Defender wins");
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
            if (started === undefined) return lost ? T("阵亡", "Killed") : "—";
            if (!started) return T("无", "None");
            if (lost) return T("阵亡", "Killed");
            if (alive === undefined) return T("幸存", "Survived");
            return alive ? T("幸存", "Survived") : T("阵亡", "Killed");
        };
        var forts = (meta.fortLost && meta.fortLost.length) ? meta.fortLost.join(T("、", ", ")) : T("无", "None");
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
            T('<b>战术复盘<small>TACTICAL DEBRIEF</small></b>', "<b>Tactical Debrief<small>TACTICAL DEBRIEF</small></b>") +
            '<span>' + escapeHtml(tacticalReasonLabel(meta)) + T(' · 共 ', " · ") + (meta.rounds || 0) + T(' 回合</span>', " rounds</span>") +
            '</div></div>' +
            '<div class="cn-tac-report-grid">' +
            T('<div><small>我军损失</small><b>', "<div><small>Our losses</small><b>") + myLoss + '</b></div>' +
            T('<div><small>敌军损失</small><b>', "<div><small>Enemy losses</small><b>") + enemyLoss + '</b></div>' +
            T('<div><small>摧毁工事</small><b>', "<div><small>Forts destroyed</small><b>") + escapeHtml(forts) + '</b></div>' +
            T('<div><small>我军总督</small><b>', "<div><small>Our governor</small><b>") + govText(myGovLost, myGovStart, myGovAlive) + '</b></div>' +
            T('<div><small>敌军总督</small><b>', "<div><small>Enemy governor</small><b>") + govText(enemyGovLost, enemyGovStart, enemyGovAlive) + '</b></div>' +
            T('<div><small>战斗结果</small><b>', "<div><small>Battle result</small><b>") + (report.victory ? T("胜利", "Victory") : report.defeat ? T("失败", "Defeat") : T("平局", "Draw")) + '</b></div>' +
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
                T('<b>战斗指挥<small>BATTLE COMMAND</small></b>', "<b>Battle Command<small>BATTLE COMMAND</small></b>") +
                T('<p>手动模式下，你主动发起的攻城战与敌军对你的进攻都会进入回合制战术指挥（可随时自动委任，进攻战可撤退；同时发生多场战斗时以标签页切换）；AI 混战与模拟器自动结算。</p>', "<p>In manual mode, attacks you launch and enemy attacks on your cities both enter turn-based Tactical Command (auto-resolve at any time, retreat from attacks; simultaneous battles switch via tabs); AI battles and the simulator resolve automatically.</p>") +
                '</div></div>' +
                T('<div class="cn-battle-choices" role="group" aria-label="战斗指挥">', "<div class=\"cn-battle-choices\" role=\"group\" aria-label=\"Battle Command\">") +
                '<button type="button" class="cn-battle-choice" data-cn-battle-set="manual" aria-pressed="false">' +
                T('<i class="fas fa-chess-knight" aria-hidden="true"></i><span>手动指挥<small>回合制战术 · 阵型 / 士气 / 斩首</small></span></button>', "<i class=\"fas fa-chess-knight\" aria-hidden=\"true\"></i><span>Manual Command<small>Turn-based tactics · formation / morale / decapitation</small></span></button>") +
                '<button type="button" class="cn-battle-choice" data-cn-battle-set="auto" aria-pressed="false">' +
                T('<i class="fas fa-forward" aria-hidden="true"></i><span>自动委任<small>同一战术引擎自动结算</small></span></button>', "<i class=\"fas fa-forward\" aria-hidden=\"true\"></i><span>Auto-Resolve<small>Same tactical engine, resolved automatically</small></span></button>") +
                '</div>' +
                T('<div class="cn-node-foot">进攻战与守卫战均会暂停并打开战术指挥；新部队抵达、其他战斗爆发时会弹出提示并新增战斗标签页。</div>', "<div class=\"cn-node-foot\">Both attacks and defense battles pause the game and open Tactical Command; new arrivals or additional battles trigger a notice and a new battle tab.</div>");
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
                        T('<b>轮回节点<small>REBIRTH NODE</small></b>', "<b>Rebirth Node<small>REBIRTH NODE</small></b>") +
                        T('<p>转生不再回到史前时代：下一世你与所有文明将一起从动态节点开局，继承对应科技、建筑、人口与军队。</p>', "<p>Rebirth no longer returns to prehistory: you and every civilization start from a dynamic node with matching sciences, buildings, population and troops.</p>") +
                        '</div></div>' +
                        '<div class="cn-node-grid">' +
                        T('<div class="cn-node-stat"><small>当前节点</small><b data-cn-node="current">—</b></div>', "<div class=\"cn-node-stat\"><small>Current node</small><b data-cn-node=\"current\">—</b></div>") +
                        T('<div class="cn-node-stat"><small>下一次转生</small><b data-cn-node="next">—</b></div>', "<div class=\"cn-node-stat\"><small>Next rebirth</small><b data-cn-node=\"next\">—</b></div>") +
                        T('<div class="cn-node-stat"><small>历史最高科技</small><b data-cn-node="best">—</b></div>', "<div class=\"cn-node-stat\"><small>Best science</small><b data-cn-node=\"best\">—</b></div>") +
                        T('<div class="cn-node-stat"><small>转生次数</small><b data-cn-node="rb">—</b></div>', "<div class=\"cn-node-stat\"><small>Rebirths</small><b data-cn-node=\"rb\">—</b></div>") +
                        T('<div class="cn-node-stat" data-cn-node="threat-wrap"><small>无尽威胁倍率</small><b data-cn-node="threat">—</b></div>', "<div class=\"cn-node-stat\" data-cn-node=\"threat-wrap\"><small>Endless threat multiplier</small><b data-cn-node=\"threat\">—</b></div>") +
                        '</div>' +
                        T('<div class="cn-node-foot">存档已自动紧凑编码并压缩；旧版存档与导出文件仍可正常读取。</div>', "<div class=\"cn-node-foot\">Saves are automatically compacted and compressed; legacy saves and export files remain fully readable.</div>");
                    var themeCard = app.querySelector(".cn-lang-card") || app.querySelector(".cn-theme-card");
                    if (themeCard && themeCard.parentNode === app) app.insertBefore(card, themeCard.nextSibling);
                    else app.insertBefore(card, app.firstChild);
                }
                var info = g.ds.cn3PreviewNextNode();
                setNodeField(card, "current", info.currentEra + T(" · 科技 ", " · Tech ") + info.current);
                setNodeField(card, "next", info.nextEra + T(" · 科技 ", " · Tech ") + info.nextRank);
                setNodeField(card, "best", T("科技 ", "Tech ") + info.bestRank);
                setNodeField(card, "rb", info.rebirths + T(" 次", " times"));
                setNodeField(card, "threat", info.endless ? "×" + (Math.round(info.threat * 100) / 100).toFixed(2) : T("仅无尽难度生效", "Endless difficulty only"));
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
                        T('<div><small>下一世轮回节点 · NEXT REBIRTH NODE</small><b></b><span></span></div>', "<div><small>Next rebirth node · NEXT REBIRTH NODE</small><b></b><span></span></div>");
                    body.insertBefore(banner, body.firstChild);
                }
                var bi = gg.ds.cn3PreviewNextNode();
                var title = T("「", "\"") + bi.nextEra + T("」 · 科技等级 ", "\" · Tech level ") + bi.nextRank;
                var sub = (bi.endless ? T("无尽威胁 ×", "Endless threat ×") + bi.threat.toFixed(2) + " · " : "") +
                    T("历史最高科技 ", "Best science ") + bi.bestRank + T(" · 已转生 ", " · Rebirths: ") + bi.rebirths + T(" 次", " times");
                var bEl = banner.querySelector("b");
                var sEl = banner.querySelector("span");
                if (bEl && bEl.textContent !== title) bEl.textContent = title;
                if (sEl && sEl.textContent !== sub) sEl.textContent = sub;
            }
        }
    }

    /* ---------- 移动端：侧栏抽屉导航 ---------- */
    var MOBILE_NAV_BP = 820;

    function isMobileViewport() {
        return (window.innerWidth || document.documentElement.clientWidth || 0) <= MOBILE_NAV_BP;
    }

    function setMobileNavOpen(open) {
        if (open) document.body.classList.add("cn-mobile-nav-open");
        else document.body.classList.remove("cn-mobile-nav-open");
        var btns = document.querySelectorAll(".cn-mobile-menu-btn");
        for (var i = 0; i < btns.length; i++) {
            btns[i].setAttribute("aria-expanded", open ? "true" : "false");
            btns[i].title = open ? T("关闭菜单", "Close menu") : T("打开菜单", "Open menu");
            btns[i].setAttribute("aria-label", btns[i].title);
        }
    }

    function ensureMobileNav() {
        var nav = document.querySelector("app-topbar nav");
        var drawer = document.querySelector("app-leftmenu");
        if (!drawer) {
            if (document.body.classList.contains("cn-mobile-nav-open")) setMobileNavOpen(false);
            return;
        }
        if (drawer.parentElement) drawer.parentElement.classList.add("cn-sidebar-slot");

        if (nav && !nav.querySelector(".cn-mobile-menu-btn")) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "cn-mobile-menu-btn";
            btn.setAttribute("data-cn-no-translate", "1");
            btn.setAttribute("aria-expanded", document.body.classList.contains("cn-mobile-nav-open") ? "true" : "false");
            btn.title = T("打开菜单", "Open menu");
            btn.setAttribute("aria-label", btn.title);
            btn.innerHTML = '<i class="fas fa-bars" aria-hidden="true"></i>';
            btn.addEventListener("click", function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                setMobileNavOpen(!document.body.classList.contains("cn-mobile-nav-open"));
            });
            nav.insertBefore(btn, nav.firstChild);
        }

        if (!drawer.querySelector(".cn-mobile-drawer-head")) {
            var head = document.createElement("header");
            head.className = "cn-mobile-drawer-head";
            head.setAttribute("data-cn-no-translate", "1");
            head.innerHTML =
                '<span class="cn-mobile-drawer-brand"><img src="' + EMBLEM_SRC + '" alt=""><b>' + T("菜单", "Menu") + '</b></span>' +
                '<button type="button" class="cn-mobile-drawer-close" aria-label="' + T("关闭菜单", "Close menu") + '">' +
                '<i class="fas fa-times" aria-hidden="true"></i></button>';
            drawer.appendChild(head);
            var closeBtn = head.querySelector(".cn-mobile-drawer-close");
            if (closeBtn) closeBtn.addEventListener("click", function () { setMobileNavOpen(false); });
            drawer.addEventListener("click", function (ev) {
                var item = ev.target && ev.target.closest ? ev.target.closest("li.list-group-item") : null;
                if (item) setMobileNavOpen(false);
            });
        }

        var drawerList = drawer.querySelector("ul.list-group:not(.list-group-min)");
        if (drawerList && !drawerList.querySelector(".cn-mobile-extra")) {
            var extras = [
                { hash: "#game/deity", icon: "fa-ankh", zh: "神祇", en: "Deities" },
                { hash: "#game/daily", icon: "fa-gift", zh: "每日奖励", en: "Daily Bonus" }
            ];
            for (var ex = 0; ex < extras.length; ex++) {
                (function (item) {
                    var li = document.createElement("li");
                    li.className = "list-group-item cn-mobile-extra";
                    li.setAttribute("data-cn-no-translate", "1");
                    li.setAttribute("tabindex", "0");
                    li.title = T(item.zh + " · " + item.en, item.en);
                    li.innerHTML = '<i class="fas ' + item.icon + ' cn-nav-ico" aria-hidden="true"></i>' +
                        '<span class="cn-nav-text"><span class="cn-nav-zh">' + T(item.zh, item.en) + '</span>' +
                        (IS_EN ? "" : '<span class="cn-nav-en">' + item.en + '</span>') + '</span>';
                    li.addEventListener("click", function () {
                        setMobileNavOpen(false);
                        location.hash = item.hash;
                    });
                    li.addEventListener("keydown", function (ev) {
                        if (ev.key === "Enter" || ev.key === " ") {
                            ev.preventDefault();
                            setMobileNavOpen(false);
                            location.hash = item.hash;
                        }
                    });
                    var anchor = drawerList.querySelector("li.text-secondary");
                    if (anchor) drawerList.insertBefore(li, anchor);
                    else drawerList.appendChild(li);
                })(extras[ex]);
            }
        }

        if (!document.querySelector(".cn-mobile-backdrop")) {
            var backdrop = document.createElement("div");
            backdrop.className = "cn-mobile-backdrop";
            backdrop.setAttribute("data-cn-no-translate", "1");
            backdrop.addEventListener("click", function () { setMobileNavOpen(false); });
            document.body.appendChild(backdrop);
        }

        if (!window.__cn3_mobile_nav_bound) {
            window.__cn3_mobile_nav_bound = true;
            document.addEventListener("keydown", function (ev) {
                if (ev.key === "Escape" && document.body.classList.contains("cn-mobile-nav-open")) setMobileNavOpen(false);
            });
            window.addEventListener("hashchange", function () { setMobileNavOpen(false); });
            window.addEventListener("resize", function () {
                if (!isMobileViewport()) setMobileNavOpen(false);
            });
        }
    }

    /* ---------- 移动端：世界地图触摸平移 / 双指缩放 ---------- */
    function enhanceWorldTouch() {
        var container = document.querySelector("app-world > div.position-relative.h-100.bg-dark");
        if (!container || container.dataset.cnTouchBound) return;
        container.dataset.cnTouchBound = "1";

        var pan = null;
        var pinch = null;
        var suppressClickUntil = 0;

        function relPoint(t) {
            var r = container.getBoundingClientRect();
            return { x: t.clientX - r.left, y: t.clientY - r.top, cx: t.clientX, cy: t.clientY };
        }

        function fireMouse(type, target, cx, cy) {
            var ev;
            try {
                ev = new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy, button: 0 });
            } catch (e) {
                ev = document.createEvent("MouseEvents");
                ev.initMouseEvent(type, true, true, window, 0, 0, 0, cx, cy, false, false, false, false, 0, null);
            }
            target.dispatchEvent(ev);
        }

        function fireWheel(relX, relY, cx, cy, deltaY) {
            var ev;
            try {
                ev = new WheelEvent("wheel", { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy, deltaY: deltaY });
            } catch (e) {
                ev = document.createEvent("MouseEvents");
                ev.initMouseEvent("wheel", true, true, window, 0, 0, 0, cx, cy, false, false, false, false, 0, null);
                ev.deltaY = deltaY;
            }
            try {
                Object.defineProperty(ev, "offsetX", { get: function () { return relX; } });
                Object.defineProperty(ev, "offsetY", { get: function () { return relY; } });
            } catch (e) { /* ignore */ }
            container.dispatchEvent(ev);
        }

        function endPan(cx, cy) {
            if (!pan) return;
            fireMouse("mouseup", container, cx, cy);
            if (pan.moved) suppressClickUntil = Date.now() + 350;
            pan = null;
        }

        container.addEventListener("touchstart", function (ev) {
            var t = ev.target;
            if (t && t.closest && t.closest("button, input, label, select, a, .position-absolute")) return;
            if (ev.touches.length === 1) {
                var p = relPoint(ev.touches[0]);
                pan = { startX: p.cx, startY: p.cy, lastX: p.cx, lastY: p.cy, moved: false };
                fireMouse("mousedown", container, p.cx, p.cy);
                pinch = null;
            } else if (ev.touches.length === 2) {
                if (pan) {
                    fireMouse("mouseup", container, pan.lastX, pan.lastY);
                    pan = null;
                }
                var a = relPoint(ev.touches[0]), b = relPoint(ev.touches[1]);
                pinch = {
                    dist: Math.hypot(b.cx - a.cx, b.cy - a.cy) || 1,
                    midX: (a.cx + b.cx) / 2,
                    midY: (a.cy + b.cy) / 2
                };
                suppressClickUntil = Date.now() + 450;
            }
        }, { passive: true });

        container.addEventListener("touchmove", function (ev) {
            var t = ev.target;
            if (t && t.closest && t.closest("button, input, label, select, a, .position-absolute")) return;
            if (ev.touches.length === 1 && pan) {
                var p = relPoint(ev.touches[0]);
                if (Math.abs(p.cx - pan.startX) > 6 || Math.abs(p.cy - pan.startY) > 6) pan.moved = true;
                pan.lastX = p.cx;
                pan.lastY = p.cy;
                fireMouse("mousemove", container, p.cx, p.cy);
                ev.preventDefault();
            } else if (ev.touches.length === 2) {
                ev.preventDefault();
                var a = relPoint(ev.touches[0]), b = relPoint(ev.touches[1]);
                var dist = Math.hypot(b.cx - a.cx, b.cy - a.cy) || 1;
                var mx = (a.cx + b.cx) / 2, my = (a.cy + b.cy) / 2;
                if (!pinch) pinch = { dist: dist, midX: mx, midY: my };
                var diff = dist - pinch.dist;
                if (Math.abs(diff) > 14) {
                    var r = container.getBoundingClientRect();
                    fireWheel(mx - r.left, my - r.top, mx, my, diff > 0 ? -100 : 100);
                    pinch.dist = dist;
                    pinch.midX = mx;
                    pinch.midY = my;
                }
            }
        }, { passive: false });

        function onTouchEnd(ev) {
            if (pinch) {
                if (ev.touches.length < 2) {
                    pinch = null;
                    if (ev.touches.length === 1) {
                        /* 双指松开一指后重新开始平移 */
                        var p = relPoint(ev.touches[0]);
                        pan = { startX: p.cx, startY: p.cy, lastX: p.cx, lastY: p.cy, moved: true };
                        fireMouse("mousedown", container, p.cx, p.cy);
                    }
                }
                return;
            }
            if (ev.touches.length === 0 && pan) {
                var p2 = pan;
                endPan(p2.lastX, p2.lastY);
            }
        }
        container.addEventListener("touchend", onTouchEnd, { passive: true });
        container.addEventListener("touchcancel", onTouchEnd, { passive: true });

        container.addEventListener("click", function (ev) {
            if (Date.now() < suppressClickUntil) {
                ev.preventDefault();
                ev.stopPropagation();
            }
        }, true);
    }

    function handleLangRedirect() {
        if (!pendingLangRedirect) return;
        var target = pendingLangRedirect;
        if (target.indexOf("#game/") !== 0) {
            pendingLangRedirect = null;
            return;
        }
        if (!window.__cv3) {
            var home = document.querySelector("app-home");
            if (home) {
                var cont = null;
                var btns = home.querySelectorAll("button");
                for (var i = 0; i < btns.length; i++) {
                    if (/继续|Continue/i.test(btns[i].textContent || "")) { cont = btns[i]; break; }
                }
                if (cont && !cont.disabled) {
                    cont.click();
                } else if (cont && cont.disabled) {
                    pendingLangRedirect = null;
                }
            }
            return;
        }
        pendingLangRedirect = null;
        if (location.hash !== target) {
            location.hash = target;
        }
    }

    function run() {
        handleLangRedirect();
        enhanceTopbar();
        ensureMobileNav();
        enhanceHome();
        enhanceThemeOptions();
        enhanceLangOptions();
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
        enhanceWorldTouch();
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
