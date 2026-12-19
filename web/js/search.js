/*
 * search.js — live suggestions under the search box (powered by Supabase RPC).
 */
(function () {
  "use strict";

  document.querySelectorAll("[data-search]").forEach(setup);

  function setup(form) {
    var input = form.querySelector('input[type="search"]');
    var list = form.querySelector(".suggest");
    var contributeUrl = form.dataset.contribute || "/contribute/";
    var timer = null, controller = null, active = -1;

    function options() { return Array.prototype.slice.call(list.querySelectorAll('li[role="option"]')); }
    function hide() { list.hidden = true; input.setAttribute("aria-expanded", "false"); active = -1; }
    function show() { list.hidden = false; input.setAttribute("aria-expanded", "true"); }
    function setActive(i) {
      options().forEach(function (li, k) { li.setAttribute("aria-selected", k === i ? "true" : "false"); });
      active = i;
    }

    function render(results, q) {
      list.replaceChildren();
      active = -1;
      if (!results.length) {
        var none = document.createElement("li");
        none.className = "suggest-empty";
        none.appendChild(document.createTextNode("No roadmap found for “" + q + "”. "));
        var link = document.createElement("a");
        link.href = contributeUrl;
        link.textContent = "Contribute one?";
        none.appendChild(link);
        list.appendChild(none);
        show();
        return;
      }
      results.forEach(function (r) {
        var li = document.createElement("li");
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", "false");
        var a = document.createElement("a");
        a.href = "/roadmaps/" + encodeURIComponent(r.slug) + "/";
        var strong = document.createElement("strong");
        strong.textContent = r.title;
        var small = document.createElement("small");
        var snippet = window.RoadkeepAPI.truncateChars(r.description, 110);
        var steps = Number(r.steps || 0);
        small.textContent = snippet + "  ·  " + steps + " " + window.RoadkeepAPI.pluralize(steps, "checkpoint");
        a.appendChild(strong);
        a.appendChild(small);
        li.appendChild(a);
        list.appendChild(li);
      });
      var all = document.createElement("li");
      all.className = "suggest-all";
      all.setAttribute("role", "option");
      all.setAttribute("aria-selected", "false");
      var allLink = document.createElement("a");
      allLink.href = form.getAttribute("action") + "?q=" + encodeURIComponent(q);
      allLink.textContent = "See all results";
      all.appendChild(allLink);
      list.appendChild(all);
      show();
    }

    function run() {
      var q = input.value.trim();
      if (q.length < 2) { hide(); return; }
      if (controller) controller.abort();
      controller = new AbortController();
      window.RoadkeepAPI.searchRoadmaps(q, controller.signal)
        .then(function (d) {
          if (q === input.value.trim()) render((d && d.results) || [], q);
        })
        .catch(function (err) {
          if (!err || err.name !== "AbortError") hide();
        });
    }

    input.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(run, 180); });

    input.addEventListener("keydown", function (e) {
      var opts = options();
      if (e.key === "ArrowDown" && opts.length) { e.preventDefault(); setActive((active + 1) % opts.length); }
      else if (e.key === "ArrowUp" && opts.length) { e.preventDefault(); setActive((active - 1 + opts.length) % opts.length); }
      else if (e.key === "Enter" && active >= 0) {
        e.preventDefault();
        var href = opts[active].querySelector("a").href;
        if (window.AppNav) window.AppNav.go(href); else window.location.href = href;
      }
      else if (e.key === "Escape") { hide(); }
    });

    list.addEventListener("mousedown", function (e) { e.preventDefault(); });
    function onDocClick(e) {
      if (!form.isConnected) { document.removeEventListener("click", onDocClick); return; }
      if (!form.contains(e.target)) hide();
    }
    document.addEventListener("click", onDocClick);
  }
})();
