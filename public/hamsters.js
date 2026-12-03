// 404 page: show a random hamster, and let visitors meet the others.
(function () {
  var figs = Array.prototype.slice.call(document.querySelectorAll(".hamster"));
  var btn = document.getElementById("next-hamster");
  if (figs.length < 2 || !btn) return;

  var current = 0;
  function show(i) {
    figs[current].hidden = true;
    figs[i].hidden = false;
    current = i;
  }

  show(Math.floor(Math.random() * figs.length));
  btn.hidden = false;
  btn.addEventListener("click", function () {
    // Pick any hamster except the one already showing.
    var next = Math.floor(Math.random() * (figs.length - 1));
    show(next >= current ? next + 1 : next);
  });
})();
