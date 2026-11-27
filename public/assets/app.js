(function () {
  "use strict";

  var CFG = window.LR_CONFIG || {};
  var QUESTIONS = window.LR_QUESTIONS || [];
  var BY_ID = {};
  QUESTIONS.forEach(function (q) { BY_ID[q.id] = q; });
  var LETTERS = ["A", "B", "C", "D"];
  var SAMPLE_ID = "L06"; // landing-page "Try a question"
  var SAVE_KEY = "lr_quiz";
  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  // ---------- Session + attribution ----------
  function safeGet(store, key) { try { return window[store].getItem(key); } catch (e) { return null; } }
  function safeSet(store, key, val) { try { window[store].setItem(key, val); } catch (e) { /* storage blocked */ } }
  function safeDel(store, key) { try { window[store].removeItem(key); } catch (e) { /* storage blocked */ } }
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
  var PASS = CFG.passMark || 70;

  // ---------- Views ----------
  function show(id) {
    $$(".view").forEach(function (v) { v.hidden = v.id !== id; });
    document.body.classList.toggle("in-quiz", id === "view-quiz");
    window.scrollTo(0, 0);
  }

  // ---------- Shared: answer choices ----------
  function renderChoices(box, q, onPick) {
    box.innerHTML = "";
    q.choices.forEach(function (text, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "choice";
      var key = document.createElement("span");
      key.className = "key";
      key.setAttribute("aria-hidden", "true");
      key.textContent = LETTERS[i];
      var label = document.createElement("span");
      label.className = "text";
      label.textContent = text;
      b.setAttribute("aria-label", LETTERS[i] + ". " + text);
      b.appendChild(key);
      b.appendChild(label);
      b.addEventListener("click", function () { onPick(i); });
      box.appendChild(b);
    });
  }

  // Marks the answer: colour + icon + words, so the result never relies on colour alone.
  function markChoices(box, q, picked) {
    Array.prototype.forEach.call(box.querySelectorAll(".choice"), function (b, i) {
      b.disabled = true;
      var tag = null;
      if (i === q.answer) { b.classList.add("correct"); b.querySelector(".key").textContent = "✓"; tag = i === picked ? "Your answer · Correct" : "Correct answer"; }
      else if (i === picked) { b.classList.add("wrong"); b.querySelector(".key").textContent = "✗"; tag = "Your answer"; }
      if (tag) {
        var t = document.createElement("span"); t.className = "tag"; t.textContent = tag;
        b.querySelector(".text").appendChild(t);
        b.setAttribute("aria-label", LETTERS[i] + ". " + q.choices[i] + ". " + tag);
      }
    });
  }

  // ---------- Landing: sample question ----------
  var sample = BY_ID[SAMPLE_ID] || QUESTIONS[0];
  if (sample) {
    $("#sample-topic").textContent = sample.topic;
    $("#sample-q").textContent = sample.q;
    renderChoices($("#sample-choices"), sample, function (i) {
      markChoices($("#sample-choices"), sample, i);
      var v = $("#sample-verdict");
      v.textContent = i === sample.answer ? "Correct." : "Not quite. The answer is " + LETTERS[sample.answer] + ".";
      v.className = "verdict " + (i === sample.answer ? "ok" : "no");
      $("#sample-explain").textContent = sample.explain;
      $("#sample-after").hidden = false;
      track("sample_answer");
    });
  } else {
    $(".sample").hidden = true;
  }

  // ---------- Quiz state (saved so a refresh or a closed tab doesn't lose progress) ----------
  var order = [];
  var idx = 0;
  var answers = []; // { q, picked, correct }
  var lastScore = null;

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function save() {
    safeSet("localStorage", SAVE_KEY, JSON.stringify({
      ids: order.map(function (q) { return q.id; }),
      picks: answers.map(function (a) { return a.picked; })
    }));
  }

  function loadSaved() {
    try {
      var s = JSON.parse(safeGet("localStorage", SAVE_KEY) || "null");
      if (!s || !Array.isArray(s.ids) || !Array.isArray(s.picks)) return null;
      var qs = s.ids.map(function (id) { return BY_ID[id]; });
      if (!qs.length || qs.some(function (q) { return !q; }) || s.picks.length >= qs.length) return null;
      return { qs: qs, picks: s.picks };
    } catch (e) { return null; }
  }

  function startQuiz() {
    order = shuffle(QUESTIONS.slice());
    idx = 0;
    answers = [];
    save();
    $("#resume").hidden = true;
    show("view-quiz");
    track("quiz_start");
    renderQuestion();
  }

  function resumeQuiz() {
    var s = loadSaved();
    if (!s) return startQuiz();
    order = s.qs;
    answers = s.picks.map(function (p, i) { return { q: order[i], picked: p, correct: p === order[i].answer }; });
    idx = answers.length;
    show("view-quiz");
    renderQuestion();
  }

  function exitQuiz() {
    save();
    showResumeBanner();
    show("view-landing");
  }

  function showResumeBanner() {
    var s = loadSaved();
    if (!s || !s.picks.length) { $("#resume").hidden = true; return; }
    $("#resume-text").textContent = "You've answered " + s.picks.length + " of " + s.qs.length + " questions. Pick up where you left off.";
    $("#resume").hidden = false;
  }

  function renderQuestion() {
    var q = order[idx];
    $("#q-count").textContent = "Question " + (idx + 1) + " of " + order.length;
    $("#q-topic").textContent = q.topic;
    $("#q-bar").style.width = (idx / order.length * 100) + "%";
    $("#q-text").textContent = q.q;
    $("#q-feedback").hidden = true;
    $("#q-actions").hidden = true;
    renderChoices($("#q-choices"), q, pick);
    $("#q-text").focus({ preventScroll: true });
  }

  function pick(i) {
    if (answers.length > idx) return; // already answered
    var q = order[idx];
    var correct = i === q.answer;
    answers.push({ q: q, picked: i, correct: correct });
    save();

    markChoices($("#q-choices"), q, i);
    var verdict = $("#q-verdict");
    verdict.textContent = correct ? "Correct." : "Not quite. The correct answer is " + LETTERS[q.answer] + ".";
    verdict.className = "verdict " + (correct ? "ok" : "no");
    $("#q-explain").textContent = q.explain;
    $("#q-feedback").hidden = false;
    $("#q-bar").style.width = ((idx + 1) / order.length * 100) + "%";

    var next = $("#q-next");
    next.textContent = idx === order.length - 1 ? "See my results" : "Next question";
    $("#q-actions").hidden = false;
    next.focus({ preventScroll: true });
  }

  function nextQuestion() {
    if (answers.length <= idx) return; // can't skip a question
    if (idx < order.length - 1) { idx++; renderQuestion(); }
    else finish();
  }

  // ---------- Results ----------
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function finish() {
    if (!answers.length) return show("view-landing");
    safeDel("localStorage", SAVE_KEY);
    var right = answers.filter(function (a) { return a.correct; }).length;
    var total = answers.length;
    var pct = Math.round(right / total * 100);
    lastScore = pct;
    track("quiz_complete", { score: pct });

    $("#r-score").textContent = pct + "%";
    $("#r-pass").textContent = PASS;
    var headline, sub;
    var tally = "You answered " + right + " of " + total + " correctly. ";
    if (pct >= PASS + 10) { headline = "You're in good shape."; sub = tally + "That's comfortably above the " + PASS + "% benchmark. Keep your Texas law knowledge sharp before exam day."; }
    else if (pct >= PASS) { headline = "You're close."; sub = tally + "That's just above the " + PASS + "% benchmark. A little more work on your weakest topics will give you a safer margin."; }
    else { headline = "Not ready yet, and that's fixable."; sub = tally + "The benchmark is " + PASS + "%. Start with the topics below; they'll move your score the most."; }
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
    }).sort(function (a, b) { return a.pct - b.pct || b.total - a.total; });

    // "Study these first": up to two topics below the benchmark
    var weak = rows.filter(function (r) { return r.pct < PASS; }).slice(0, 2);
    var focusList = $("#r-focus-list");
    focusList.innerHTML = "";
    weak.forEach(function (r) {
      var li = el("li");
      li.appendChild(el("strong", null, r.name));
      li.appendChild(document.createTextNode(": " + r.right + " of " + r.total + " correct"));
      focusList.appendChild(li);
    });
    $("#r-focus").hidden = !weak.length;
    var weakNames = weak.map(function (r) { return r.name; });

    var box = $("#r-topics");
    box.innerHTML = "";
    rows.forEach(function (r) {
      var row = el("div", "topic-row" + (weakNames.indexOf(r.name) >= 0 ? " weak" : ""));
      var head = el("div", "topic-head");
      head.appendChild(el("span", null, r.name));
      head.appendChild(el("span", "n", r.right + " of " + r.total));
      var bar = el("div", "bar");
      bar.setAttribute("role", "img");
      bar.setAttribute("aria-label", r.name + ": " + r.pct + "% correct");
      var fillEl = el("div", "fill");
      fillEl.style.width = Math.max(r.pct, 2) + "%";
      var mark = el("div", "mark");
      mark.style.left = PASS + "%";
      bar.appendChild(fillEl); bar.appendChild(mark);
      row.appendChild(head); row.appendChild(bar);
      box.appendChild(row);
    });

    // Missed questions
    var missed = $("#r-missed");
    missed.innerHTML = "";
    answers.filter(function (a) { return !a.correct; }).forEach(function (a) {
      var li = el("li");
      li.appendChild(el("p", "q", a.q.q));
      li.appendChild(el("p", "yours", "✗ Your answer: " + a.q.choices[a.picked]));
      li.appendChild(el("p", "right", "✓ Correct: " + a.q.choices[a.q.answer]));
      li.appendChild(el("p", null, a.q.explain));
      missed.appendChild(li);
    });
    $("#r-missed-count").textContent = missed.children.length;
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
      msg.className = "form-msg";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        msg.textContent = "Please enter a valid email address, like name@example.com.";
        msg.classList.add("err");
        form.email.setAttribute("aria-invalid", "true");
        form.email.focus();
        return;
      }
      form.email.removeAttribute("aria-invalid");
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
            ? "Thanks, you're on the list. Your study plan is on its way."
            : "Thanks, you're on the list. We'll email you once, at launch.";
          msg.classList.add("ok");
          form.querySelectorAll("input, select, button").forEach(function (e) { e.disabled = true; });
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
  $$("[data-action=resume]").forEach(function (b) { b.addEventListener("click", resumeQuiz); });
  $$("[data-action=exit]").forEach(function (b) { b.addEventListener("click", exitQuiz); });
  $("#q-next").addEventListener("click", nextQuestion);

  document.addEventListener("keydown", function (e) {
    if ($("#view-quiz").hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target && e.target.tagName;
    if (t === "INPUT" || t === "SELECT" || t === "TEXTAREA") return;
    var k = e.key.toUpperCase();
    var i = LETTERS.indexOf(k);
    if (i < 0 && /^[1-4]$/.test(k)) i = Number(k) - 1;
    if (i >= 0 && answers.length === idx) {
      if (order[idx] && i < order[idx].choices.length) pick(i);
    } else if (e.key === "Enter" && !$("#q-actions").hidden && document.activeElement !== $("#q-next")) {
      e.preventDefault();
      nextQuestion();
    }
  });

  if (!QUESTIONS.length) {
    $$("[data-action=start]").forEach(function (b) { b.disabled = true; b.textContent = "Practice test unavailable"; });
  }

  showResumeBanner();
  track("page_view");
})();
