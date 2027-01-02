/* ============================================================
   文明III · 世界城市调遣优化：六百里加急（v3.0.1）
   - 世界地图选中己方城市后，调兵 / 运金弹窗可勾选“六百里加急”
   - 加急：行军速度 200%；调兵时随机阵亡约 10% 军队
   ============================================================ */
(function () {
    "use strict";

    var T = function (zh, en) {
        try { return window.cn3T ? window.cn3T(zh, en) : zh; } catch (e) { return zh; }
    };
    var state = { checked: false, lastModalAt: 0, box: null, resetTimer: null };

    function getGame() {
        return window.__cv3 || null;
    }

    function api() {
        return window.__cn3Express;
    }

    function installHooks() {
        if (window.__cn3Express && window.__cn3Express._installed) return;
        var hooks = {
            _installed: true,
            isChecked: function () { return !!state.checked; },
            attack: function (attack, sourceCity) {
                if (!state.checked || !attack || attack.cn3Express) return attack;
                attack.cn3Express = true;
                var troops = attack.troops || {};
                var keys = Object.keys(troops);
                var total = 0;
                for (var i = 0; i < keys.length; i++) total += Math.max(0, Number(troops[keys[i]]) || 0);
                var loss = Math.floor(total * 0.1);
                var removedTotal = 0;
                if (loss > 0) {
                    var remaining = total;
                    for (var n = 0; n < loss && remaining > 0; n++) {
                        var r = Math.floor(Math.random() * remaining);
                        for (var k = 0; k < keys.length; k++) {
                            var id = keys[k];
                            var cnt = Math.max(0, Number(troops[id]) || 0);
                            if (cnt <= 0) continue;
                            if (r < cnt) {
                                troops[id] = cnt - 1;
                                removedTotal++;
                                remaining--;
                                if (troops[id] <= 0) delete troops[id];
                                break;
                            }
                            r -= cnt;
                        }
                    }
                }
                attack.cn3ExpressLoss = removedTotal;
                var ds = getGame() && getGame().ds;
                var srcName = sourceCity ? (sourceCity.cn3_nameZh && !(window.cn3IsEn && window.cn3IsEn()) ? sourceCity.cn3_nameZh : sourceCity.name) : "";
                if (window.cnItem && !(window.cn3IsEn && window.cn3IsEn())) {
                    try { var tr = window.cnItem(srcName); if (tr) srcName = tr; } catch (e) { /* ignore */ }
                }
                var msg = removedTotal > 0
                    ? T("六百里加急！" + (srcName ? srcName + " " : "") + "途中随机阵亡 " + removedTotal + " 名士兵（约 10%），行军速度提升至 200%。",
                        "600-Li Express! " + (srcName ? srcName + " " : "") + removedTotal + " soldiers perished on the forced march (~10%), speed increased to 200%.")
                    : T("六百里加急！" + (srcName ? srcName + " " : "") + "行军速度提升至 200%。",
                        "600-Li Express! " + (srcName ? srcName + " " : "") + "march speed increased to 200%.");
                try {
                    if (ds && ds.toastService && ds.toastService.warning) {
                        ds.toastService.warning(msg, "fas fa-bolt", "");
                    }
                } catch (e2) { /* ignore */ }
                return attack;
            },
            gold: function (transfer) {
                if (!state.checked || !transfer || transfer.cn3Express) return transfer;
                transfer.cn3Express = true;
                var ds = getGame() && getGame().ds;
                try {
                    if (ds && ds.toastService && ds.toastService.info) {
                        ds.toastService.info(
                            T("六百里加急运金：运送速度提升至 200%。", "600-Li Express gold transfer: speed increased to 200%."),
                            "fas fa-bolt", ""
                        );
                    }
                } catch (e) { /* ignore */ }
                return transfer;
            }
        };
        window.__cn3Express = hooks;
        window.__cn3ExpressAttack = hooks.attack;
        window.__cn3ExpressGold = hooks.gold;
    }

    function modalMode(box) {
        var h5 = box.querySelector("h5");
        if (!h5) return null;
        var txt = (h5.textContent || "").replace(/\s+/g, " ").trim();
        var isGold = /Sending gold|运送金币|正在运送金币/.test(txt);
        if (isGold) return "gold";
        var isTroop = /Attacking|Transfer to|正在攻击|正在进攻|运送至/.test(txt);
        if (isTroop && !/Spying|间谍/.test(txt)) return "troop";
        return null;
    }

    function buildBox(mode) {
        var wrap = document.createElement("div");
        wrap.className = "cn-express-box";
        wrap.setAttribute("data-cn-no-translate", "1");
        var isGold = mode === "gold";
        wrap.innerHTML =
            '<label class="cn-express-label">' +
            '<input type="checkbox" class="cn-express-check"' + (state.checked ? ' checked' : '') + '>' +
            '<span class="cn-express-title"><i class="fas fa-bolt" aria-hidden="true"></i> ' + T("六百里加急", "600-Li Express") + '</span>' +
            '<em>' + (isGold
                ? T("速度 200%（运金无军队损耗）", "Speed 200% (no troop loss for gold)")
                : T("速度 200%（随机阵亡约 10% 军队）", "Speed 200% (~10% troops perish at random)")) + '</em>' +
            '</label>';
        var cb = wrap.querySelector("input");
        cb.addEventListener("change", function () {
            state.checked = !!cb.checked;
        });
        return wrap;
    }

    function ensureWorldMenuExtras() {
        var menu = document.querySelector(".map-menu");
        if (!menu) return;
        var list = menu.querySelector(".menu-list");
        if (!list) return;
        // 为原有圆形图标补充可用性提示
        var iconTitles = {
            "fa-eye": ["查看城市", "View city"],
            "fa-user-shield": ["派兵前往其他城市", "Move troops to another city"],
            "fa-coins": ["运送金币到其他城市", "Send gold to another city"],
            "fa-binoculars": ["派遣侦察兵", "Send scout"],
            "fa-bolt": ["进攻此城", "Attack this city"],
            "fa-mask": ["派遣间谍", "Send spy"],
            "fa-trailer": ["建立贸易路线", "Create trade route"],
            "fa-hammer": ["派遣工人", "Send worker"],
            "fa-relics": ["派遣考古学家", "Send archeologist"],
            "fa-globe-americas": ["建立殖民地", "Create colony"]
        };
        var kids = list.children;
        for (var i = 0; i < kids.length; i++) {
            var ic = kids[i].querySelector && kids[i].querySelector("i");
            if (!ic) continue;
            for (var key in iconTitles) {
                if (ic.classList.contains(key)) {
                    var tip = T(iconTitles[key][0], iconTitles[key][1]);
                    if (kids[i].getAttribute("title") !== tip) kids[i].setAttribute("title", tip);
                    break;
                }
            }
        }
        var hasTroop = !!list.querySelector("i.fa-user-shield");
        var hasGold = !!list.querySelector("i.fa-coins");
        var extra = menu.querySelector(".cn-world-actions");
        if ((hasTroop || hasGold) && !extra) {
            extra = document.createElement("div");
            extra.className = "cn-world-actions";
            extra.setAttribute("data-cn-no-translate", "1");
            var html = "";
            if (hasTroop) html += '<button type="button" class="cn-world-action" data-cn-world-act="troops"><i class="fas fa-user-shield" aria-hidden="true"></i><span>' + T("派兵", "Troops") + '<em>' + T("前往其他城市", "to another city") + '</em></span></button>';
            if (hasGold) html += '<button type="button" class="cn-world-action" data-cn-world-act="gold"><i class="fas fa-coins" aria-hidden="true"></i><span>' + T("运金", "Gold") + '<em>' + T("前往其他城市", "to another city") + '</em></span></button>';
            extra.innerHTML = html;
            extra.addEventListener("click", function (ev) {
                var b = ev.target && ev.target.closest ? ev.target.closest("[data-cn-world-act]") : null;
                if (!b) return;
                ev.preventDefault();
                ev.stopPropagation();
                var act = b.getAttribute("data-cn-world-act");
                var curList = document.querySelector(".map-menu .menu-list");
                if (!curList) return;
                var icon = curList.querySelector(act === "gold" ? "i.fa-coins" : "i.fa-user-shield");
                if (icon && icon.parentElement) icon.parentElement.click();
            });
            var desc = menu.querySelector(".menu-desc");
            if (desc) menu.insertBefore(extra, desc);
            else menu.appendChild(extra);
        } else if (!hasTroop && !hasGold && extra) {
            extra.remove();
        }
    }

    function ensureExpressBoxes() {
        var boxes = document.querySelectorAll(".pl-2.overflow-auto.h-100.pb-4");
        var found = false;
        for (var i = 0; i < boxes.length; i++) {
            var box = boxes[i];
            var mode = modalMode(box);
            if (!mode) continue;
            found = true;
            var existing = box.querySelector(".cn-express-box");
            if (!existing) {
                var created = buildBox(mode);
                existing = created;
                var h5 = box.querySelector("h5");
                if (h5 && h5.nextSibling) box.insertBefore(created, h5.nextSibling);
                else if (h5) box.appendChild(created);
                else box.insertBefore(created, box.firstChild);
                // 弹窗重新打开时默认不勾选，除非已有勾选状态保持
                var cb = created.querySelector("input");
                cb.checked = !!state.checked;
            }
            state.lastModalAt = Date.now();
        }
        if (found) {
            if (state.resetTimer) { clearTimeout(state.resetTimer); state.resetTimer = null; }
        } else {
            // 弹窗关闭后重置勾选状态
            var hasOpenModal = document.querySelectorAll(".modal-content").length > 0;
            if (!hasOpenModal && state.checked) {
                state.checked = false;
                if (window.__cn3Express) window.__cn3Express._checked = false;
            } else if (hasOpenModal && state.lastModalAt && Date.now() - state.lastModalAt > 1200) {
                var anyRelevant = false;
                var modalContents = document.querySelectorAll(".modal-content");
                for (var m = 0; m < modalContents.length; m++) {
                    if (modalContents[m].querySelector(".pl-2.overflow-auto.h-100.pb-4")) { anyRelevant = true; break; }
                }
                if (!anyRelevant && state.checked) {
                    state.checked = false;
                    state.lastModalAt = 0;
                }
            }
        }
    }

    function init() {
        installHooks();
        var observer = new MutationObserver(function () {
            try { ensureExpressBoxes(); ensureWorldMenuExtras(); } catch (e) { /* ignore */ }
        });
        if (document.body) observer.observe(document.body, { childList: true, subtree: true });
        else document.addEventListener("DOMContentLoaded", function () {
            observer.observe(document.body, { childList: true, subtree: true });
        });
        setInterval(function () {
            try { ensureExpressBoxes(); ensureWorldMenuExtras(); } catch (e) { /* ignore */ }
        }, 400);
        window.addEventListener("hashchange", function () {
            state.checked = false;
        });
    }

    init();
})();
