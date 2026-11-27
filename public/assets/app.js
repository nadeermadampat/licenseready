(function () {
  "use strict";

  var CFG = window.LR_CONFIG || {};
  var QUESTIONS = window.LR_QUESTIONS || [];
  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  // ---------- Session + attribution ----------
  function safeGet(store, key) { try { return window[store].getItem(key); } catch (e) { return null; } }
  function safeSet(store, key, val) { try { window[store].setItem(key, val); } catch (e) { /* storage blocked */ } }
  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  var sessionId = safeGet("localStorage", "lr_sid") || newId();
  safeSet("localStorage", "lr_sid", sessionId);

  var params = new URLSearchParams(location.search);
  var utm = {};
  ["utm_source", "utm_medium", "utm_campaign"].forEach(function (k) {
    var v = params.get(k) || safeGet("sessionStorage", k);
    if (v) { utm[k] = v.slice(0, 100); safeSet("sessionStorage", k, utm[k]); }
  });

  function track(name, extra) {
    var body = Object.assign({ name: name, session_id: sessionId, referrer: document.referrer || null }, utm, extra || {});
    try {
      fetch("/api/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true })
        .catch(function () {});
    } catch (e) { /* ignore */ }
  }

  // ---------- Config into page ----------
  function fill(sel, text) { $$(sel).forEach(function (el) { el.textContent = text; }); }
  if (CFG.brand) { fill("[data-brand]", CFG.brand); document.title = document.title.replace("LicenseReady", CFG.brand); }
  if (CFG.regularPrice) fill("[data-regular-price]", CFG.regularPrice);
  if (CFG.preorderPrice) fill("[data-preorder-price]", CFG.preorderPrice);
  if (CFG.expectedLaunch) fill("[data-launch]", CFG.expectedLaunch);
  if (CFG.contactEmail) $$("[data-contact]").forEach(function (a) { a.href = "mailto:" + CFG.contactEmail; });

  // ---------- Views ----------
  function show(id) {
    $$(".view").forEach(function (v) { v.hidden = v.id !== id; });
    window.scrollTo(0, 0);
  }

  // ---------- Quiz state ----------
  var order = [];
  var idx = 0;
  var answers = []; // { q, picked, correct }
  var lastScore = null;

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function startQuiz() {
    order = shuffle(QUESTIONS.slice());
    idx = 0;
    answers = [];
    show("view-quiz");
    track("quiz_start");
    renderQuestion();
  }

  function renderQuestion() {
    var q = order[idx];
    $("#q-count").textContent = "Question " + (idx + 1) + " of " + order.length;
    $("#q-topic").textContent = q.topic;
    $("#q-bar").style.width = (idx / order.length * 100) + "%";
    $("#q-text").textContent = q.q;
    $("#q-feedback").hidden = true;
    $("#q-next").hidden = true;

    var box = $("#q-choices");
    box.innerHTML = "";
    q.choices.forEach(function (text, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "choice";
      b.dataset.index = String(i);
      var key = document.createElement("span");
      key.className = "key";
      key.textContent = String(i + 1);
      var label = document.createElement("span");
      label.textContent = text;
      b.appendChild(key);
      b.appendChild(label);
      b.addEventListener("click", function () { pick(i); });
      box.appendChild(b);
    });
    $("#q-text").focus({ preventScroll: true });
  }

  function pick(i) {
    if (answers.length > idx) return; // already answered
    var q = order[idx];
    var correct = i === q.answer;
    answers.push({ q: q, picked: i, correct: correct });

    $$("#q-choices .choice").forEach(function (b, bi) {
      b.disabled = true;
      if (bi === q.answer) b.classList.add("correct");
      else if (bi === i) b.classList.add("wrong");
    });
    var verdict = $("#q-verdict");
    verdict.textContent = correct ? "Correct" : "Not quite. The answer is: " + q.choices[q.answer];
    verdict.className = "verdict " + (correct ? "ok" : "no");
    $("#q-explain").textContent = q.explain;
    $("#q-feedback").hidden = false;

    var next = $("#q-next");
    next.textContent = idx === order.length - 1 ? "See my results" : "Next question";
    next.hidden = false;
    next.focus({ preventScroll: true });
  }

  function nextQuestion() {
    if (idx < order.length - 1) { idx++; renderQuestion(); }
    else finish();
  }

  // ---------- Results ----------
  function finish() {
    var right = answers.filter(function (a) { return a.correct; }).length;
    var pct = Math.round(right / answers.length * 100);
    lastScore = pct;
    track("quiz_complete", { score: pct });

    var pass = CFG.passMark || 70;
    var ring = $("#r-ring");
    ring.style.setProperty("--pct", pct);
    ring.style.setProperty("--ring", pct >= pass ? "var(--good)" : pct >= pass - 15 ? "var(--warn)" : "var(--bad)");
    $("#r-score").textContent = pct + "%";

    var headline, sub;
    if (pct >= pass + 10) { headline = "You're in good shape."; sub = "You answered " + right + " of " + answers.length + " correctly, comfortably above a " + pass + "% benchmark. Use the full question bank to stay sharp on Texas law."; }
    else if (pct >= pass) { headline = "You're close. Keep going."; sub = "You answered " + right + " of " + answers.length + " correctly, just above a " + pass + "% benchmark. Shore up your weakest topics before exam day."; }
    else { headline = "Not exam-ready yet, and that's fixable."; sub = "You answered " + right + " of " + answers.length + " correctly, below a " + pass + "% benchmark. Focus on the topics below first."; }
    $("#r-headline").textContent = headline;
    $("#r-sub").textContent = sub;

    // Topic breakdown, weakest first
    var topics = {};
    answers.forEach(function (a) {
      var t = topics[a.q.topic] || (topics[a.q.topic] = { right: 0, total: 0 });
      t.total++; if (a.correct) t.right++;
    });
    var rows = Object.keys(topics).map(function (name) {
      var t = topics[name]; return { name: name, right: t.right, total: t.total, pct: Math.round(t.right / t.total * 100) };
    }).sort(function (a, b) { return a.pct - b.pct; });

    var box = $("#r-topics");
    box.innerHTML = "";
    rows.forEach(function (r) {
      var row = document.createElement("div");
      row.className = "topic-row";
      var head = document.createElement("div");
      head.className = "topic-head";
      var n = document.createElement("span"); n.textContent = r.name;
      var s = document.createElement("span"); s.className = "muted"; s.textContent = r.right + "/" + r.total;
      head.appendChild(n); head.appendChild(s);
      var bar = document.createElement("div"); bar.className = "bar";
      var fillEl = document.createElement("div");
      fillEl.style.width = Math.max(r.pct, 3) + "%";
      fillEl.style.background = r.pct >= pass ? "var(--good)" : r.pct >= pass - 20 ? "var(--warn)" : "var(--bad)";
      bar.appendChild(fillEl);
      row.appendChild(head); row.appendChild(bar);
      box.appendChild(row);
    });

    // Missed questions
    var missed = $("#r-missed");
    missed.innerHTML = "";
    answers.filter(function (a) { return !a.correct; }).forEach(function (a) {
      var li = document.createElement("li");
      var q = document.createElement("p"); q.innerHTML = "<strong></strong>"; q.firstChild.textContent = a.q.q;
      var y = document.createElement("p"); y.className = "muted"; y.textContent = "Your answer: " + a.q.choices[a.picked];
      var c = document.createElement("p"); c.textContent = "Correct: " + a.q.choices[a.q.answer] + ". " + a.q.explain;
      li.appendChild(q); li.appendChild(y); li.appendChild(c);
      missed.appendChild(li);
    });
    $(".review").hidden = !missed.children.length;

    // Pre-order (only when a payment link is configured)
    var card = $("#preorder-card");
    if (CFG.preorderUrl) {
      card.hidden = false;
      var link = $("#preorder-link");
      link.href = CFG.preorderUrl;
      link.onclick = function () { track("preorder_click", { score: pct }); };
    } else {
      card.hidden = true;
    }

    show("view-results");
    $("#r-headline").focus({ preventScroll: true });
  }

  // ---------- Signup forms ----------
  $$("form.signup").forEach(function (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var msg = form.querySelector(".form-msg");
      var btn = form.querySelector("button[type=submit]");
      var email = form.email.value.trim();
      msg.className = "form-msg small";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        msg.textContent = "Please enter a valid email address.";
        msg.classList.add("err");
        form.email.focus();
        return;
      }
      var payload = Object.assign({
        email: email,
        session_id: sessionId,
        score: form.dataset.source === "results" ? lastScore : null,
        exam_date: form.exam_date ? form.exam_date.value : null,
        interview_ok: form.interview_ok ? form.interview_ok.checked : false,
        company: form.company ? form.company.value : ""
      }, utm);
      btn.disabled = true;
      msg.textContent = "Saving…";
      fetch("/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.d.error || "Something went wrong. Please try again.");
          track("signup", { score: payload.score });
          msg.textContent = form.dataset.source === "results"
            ? "You're on the list. Your study plan is on its way."
            : "You're on the list. We'll email you at launch.";
          msg.classList.add("ok");
          form.querySelectorAll("input, select, button").forEach(function (el) { el.disabled = true; });
        })
        .catch(function (err) {
          msg.textContent = err.message || "Something went wrong. Please try again.";
          msg.classList.add("err");
          btn.disabled = false;
        });
    });
  });

  // ---------- Wiring ----------
  $$("[data-action=start]").forEach(function (b) { b.addEventListener("click", startQuiz); });
  $$("[data-action=restart]").forEach(function (b) { b.addEventListener("click", startQuiz); });
  $("#q-next").addEventListener("click", nextQuestion);

  document.addEventListener("keydown", function (e) {
    if ($("#view-quiz").hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-4]$/.test(e.key) && answers.length === idx) {
      var i = Number(e.key) - 1;
      if (order[idx] && i < order[idx].choices.length) pick(i);
    } else if (e.key === "Enter" && !$("#q-next").hidden && document.activeElement !== $("#q-next")) {
      e.preventDefault();
      nextQuestion();
    }
  });

  if (!QUESTIONS.length) {
    $$("[data-action=start]").forEach(function (b) { b.disabled = true; b.textContent = "Diagnostic unavailable"; });
  }

  track("page_view");
})();
