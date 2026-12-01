/**
 * AsmLens plugin: 区域书签 (region bookmarks)
 * -------------------------------------------------
 * Demonstrates the plugin contract:
 *   - adds a 功能区 toggle (sidebar)
 *   - renders its own panel inside the dock area
 *   - uses the public API (getSelection / gotoRegion / status)
 *
 * No changes to app.js are needed for this plugin.
 */
(function () {
  const KEY = "asmlens.plugin.bookmarks";

  const load = () => {
    try { return JSON.parse(localStorage.getItem(KEY) || "[]") || []; }
    catch (e) { return []; }
  };
  const save = (list) => {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
  };

  function regionLabel(b) {
    const len = Math.max(0, (b.end || 0) - (b.start || 0));
    return `${b.chrom}:${(b.start || 0) + 1}-${b.end} (${(len / 1000).toFixed(1)} kb)`;
  }

  window.AsmLens.registerPlugin({
    id: "bookmarks",
    name: "区域书签",
    version: "0.1.0",

    feature: {
      id: "bookmarks",
      label: "区域书签",
      panel: "bookmarks",
      defaultOn: false,

      renderPanel(el, api) {
        el.innerHTML =
          '<div class="bk-head">' +
            '<button type="button" id="bkAdd">保存当前选区</button>' +
            '<button type="button" id="bkClear" class="linkish">清空</button>' +
          '</div>' +
          '<div id="bkList" class="bk-list"></div>';

        const listEl = el.querySelector("#bkList");

        function render() {
          const list = load();
          if (!list.length) {
            listEl.innerHTML = '<p class="muted">还没有书签。先在主视图拖选一个区间，再点「保存当前选区」。</p>';
            return;
          }
          listEl.innerHTML = list.map((b, i) =>
            `<div class="bk-item"><a href="#" data-i="${i}">${regionLabel(b)}</a>` +
            `<button type="button" data-del="${i}" class="linkish">删除</button></div>`
          ).join("");
          listEl.querySelectorAll("a[data-i]").forEach((a) => {
            a.addEventListener("click", (ev) => {
              ev.preventDefault();
              const b = load()[Number(a.dataset.i)];
              if (b) {
                api.gotoRegion(b.chrom, b.start, b.end);
                api.status(`书签：${regionLabel(b)}`);
              }
            });
          });
          listEl.querySelectorAll("button[data-del]").forEach((btn) => {
            btn.addEventListener("click", () => {
              const list2 = load();
              list2.splice(Number(btn.dataset.del), 1);
              save(list2);
              render();
            });
          });
        }

        el.querySelector("#bkAdd").addEventListener("click", () => {
          const sel = api.getSelection();
          if (!sel || !sel.chrom) {
            api.status("请先在主视图拖选一个区间");
            return;
          }
          const list = load();
          list.push({
            chrom: sel.chrom,
            start: sel.start0 || 0,
            end: sel.end || (sel.start0 || 0) + 1,
            genome: sel.sourceGenome || "query",
          });
          save(list);
          render();
          api.status("已保存书签");
        });

        el.querySelector("#bkClear").addEventListener("click", () => {
          save([]);
          render();
        });

        render();
      },
    },

    onRegister(api) {
      // optional toolbar button: jumps to the first bookmark
      if (typeof api.addToolbarButton === "function") {
        api.addToolbarButton({
          id: "bookmarks-next",
          label: "书签",
          title: "跳到第一个书签",
          onClick: () => {
            const list = load();
            if (!list.length) { api.status("还没有书签"); return; }
            const b = list[0];
            api.gotoRegion(b.chrom, b.start, b.end);
          },
        });
      }
    },
  });
})();
