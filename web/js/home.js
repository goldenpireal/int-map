/*
 * home.js — loads the latest 6 approved roadmaps and total count for index.html.
 */
(function () {
  "use strict";

  var note = document.getElementById("hero-note");
  var section = document.getElementById("featured-section");
  var grid = document.getElementById("featured-grid");
  if (!note || !section || !grid) return;

  var api = window.RoadkeepAPI;
  document.title = api.siteName() + " — free roadmaps for learning anything";

  api.getHome()
    .then(function (data) {
      if (!note.isConnected) return;
      var total = Number((data && data.total) || 0);
      var featured = (data && data.featured) || [];

      if (total > 0) {
        note.textContent = total + " " + api.pluralize(total, "roadmap") + " so far, each one a path of checkpoints and free resources.";
      } else {
        note.textContent = "No roadmaps yet. Be the first to add one.";
      }

      if (featured.length) {
        grid.replaceChildren();
        featured.forEach(function (r) {
          grid.appendChild(api.roadmapCard(r, 24));
        });
        section.hidden = false;
      } else {
        section.hidden = true;
      }
    })
    .catch(function (err) {
      if (!note.isConnected) return;
      note.textContent = err.message || "Could not load roadmaps right now.";
    });
})();
