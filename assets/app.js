/* lmpc-packaged-commodity-declaration — UI wiring. All arithmetic and lookup lives in panel.js;
 * all data and the panel layout live in rules.js. This file only reads the form, renders, and
 * keeps state in this browser's localStorage. No network calls of any kind.
 */
(function () {
  "use strict";
  var R = window.LmpcRules, P = window.LmpcPanel;
  var KEY = "lmpc-pcd-v1";
  var $ = function (id) { return document.getElementById(id); };

  /* ---------------- state ---------------- */
  function freshState() {
    return {
      panelW: "70", panelH: "100",
      values: {},                       // declaration id -> printed text
      prefix: {},                       // declaration id -> words the packer puts before the figure
      packType: "single",               // single | combination | group
      netVal: "", netUnit: "g",
      mrpAmt: "",
      refVal: "", refUnit: "", refRule: "", refEd: "",   // empty = the rule 6(11) unit for this pack
      meta: {},                         // declaration id -> {rule, edition, confirmed}
      heights: [],                      // editor rows (text fields)
      hRule: "", hEd: "", hConf: false,
      qList: "", qRule: "", qEd: "", qConf: false,
      reg: { state: "", authority: "", address: "", category: "", fee: "", lastUpdate: "", rule: "", edition: "", confirmed: false },
      docs: ""
    };
  }
  var S = freshState();
  var DECLS = R.declarations();

  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) S = Object.assign(freshState(), JSON.parse(raw));
      fillReg();
    } catch (e) { S = freshState(); }
  }
  /* a record saved before a field existed gets the field empty; nothing saved is dropped
     (a saved `validity` stays in S.reg so the out-of-date notice can show it) */
  function fillReg() {
    S.reg = Object.assign(freshState().reg, (S.reg && typeof S.reg === "object") ? S.reg : {});
    if (PACK_IDS.indexOf(S.packType) < 0) S.packType = "single";
  }
  var PACK_OPTS = [{ v: "single", t: "a single package" }, { v: "combination", t: "a combination package" },
    { v: "group", t: "a group package" }];
  var PACK_IDS = PACK_OPTS.map(function (o) { return o.v; });
  var DOT_OPTS = [{ v: "", t: "— not answered —" },
    { v: "na", t: "Not a soap, shampoo, toothpaste or cosmetic — no dot" },
    { v: "green", t: "Green dot (vegetarian)" }, { v: "brown", t: "Red/brown dot (non-vegetarian)" }];
  var DOT_IDS = DOT_OPTS.map(function (o) { return o.v; });

  /* ---------------- selects: every option carries an explicit value ---------------- */
  function fillSelect(sel, items, value) {
    sel.innerHTML = "";
    items.forEach(function (it) {
      var o = document.createElement("option");
      o.value = it.v;                 // explicit, never the label text
      o.textContent = it.t;
      sel.appendChild(o);
    });
    sel.value = value == null ? items[0].v : value;
    if (sel.selectedIndex < 0) sel.selectedIndex = 0;
  }
  function readSelect(sel, allowed) {
    var v = sel.value;
    return allowed.indexOf(v) >= 0 ? v : null;   // an unrecognised value is rejected, not used
  }
  var UNIT_OPTS = R.UNITS.map(function (u) { return { v: u.id, t: u.symbol + " — " + u.name }; });
  var REF_OPTS = [{ v: "", t: "as rule 6(11) sets" }].concat(UNIT_OPTS);
  var UNIT_IDS = R.UNITS.map(function (u) { return u.id; });
  var APPLIES_OPTS = [{ v: "all", t: "every declaration" }].concat(DECLS.map(function (d) {
    return { v: d.id, t: d.label.length > 34 ? d.label.slice(0, 32) + "…" : d.label };
  }));
  var APPLIES_IDS = APPLIES_OPTS.map(function (o) { return o.v; });
  var BASIS_OPTS = [{ v: "netqty", t: "net quantity" }, { v: "panelarea", t: "panel area" }];
  var KIND_OPTS = [{ v: "mass", t: "weight" }, { v: "volume", t: "volume" }, { v: "count", t: "number" }];
  var CAT_OPTS = [{ v: "", t: "— not set —" }, { v: "manufacturer", t: "manufacturer" },
    { v: "packer", t: "packer" }, { v: "importer", t: "importer" },
    { v: "manufacturer-packer", t: "manufacturer and packer" }];
  var CAT_IDS = CAT_OPTS.map(function (o) { return o.v; });

  /* ---------------- font measurement ----------------
     CSS font-size is the em size, not the height of a character. Measure the ink height of
     the reference glyphs H8 (a capital and a numeral) in the font actually applied, so a
     required character height can be turned into the font size that renders it. */
  var cv = document.createElement("canvas"), g2d = cv.getContext && cv.getContext("2d");
  function inkHeightPx(font, text) {
    if (!g2d) return null;
    g2d.font = font;
    var m = g2d.measureText(text == null ? "H8" : text);
    if (typeof m.actualBoundingBoxAscent !== "number") return null;
    return m.actualBoundingBoxAscent + Math.max(0, m.actualBoundingBoxDescent || 0);
  }
  function fontStringAt(el, px) {
    var cs = getComputedStyle(el);
    return cs.fontStyle + " " + cs.fontWeight + " " + px + "px " + cs.fontFamily;
  }
  /* ratio measured at a large size, where rasterisation noise is negligible */
  function capRatio(el) {
    var ink = inkHeightPx(fontStringAt(el, 400));
    return ink == null ? null : ink / 400;
  }
  /* measured BACK from the size the browser actually applied — not from our own number */
  function renderedCapMm(el) {
    var px = parseFloat(getComputedStyle(el).fontSize);
    if (!(px > 0)) return null;
    var ink = inkHeightPx(fontStringAt(el, px * 20));
    return ink == null ? null : P.pxToMm(ink / 20);
  }

  /* ---------------- compile the operator's data for the engine ---------------- */
  function num(text, dp) { return P.parseMinor(text, dp); }

  function panelDims() {
    var w = num(S.panelW, 1), h = num(S.panelH, 1);   // tenths of a mm
    var err = w.error || h.error || null;
    if (!err && (w.empty || h.empty)) err = "Enter the width and height of the principal display panel in millimetres.";
    if (!err && (w.minor <= 0 || h.minor <= 0)) err = "Panel width and height must be greater than zero.";
    return { wT: err ? null : w.minor, hT: err ? null : h.minor, error: err,
      areaC: err ? null : w.minor * h.minor };                 // hundredths of a mm2
  }

  function netQty() {
    var unitId = UNIT_IDS.indexOf(S.netUnit) >= 0 ? S.netUnit : null;
    if (unitId === null) return { base: null, unit: null, error: "Unrecognised unit — pick one from the list." };
    var q = P.parseQuantity(S.netVal, unitId);
    if (q.error) return { base: null, unit: q.unit, error: q.error };
    if (q.empty) return { base: null, unit: q.unit, error: null, empty: true };
    if (q.base <= 0) return { base: null, unit: q.unit, error: "Net quantity must be greater than zero." };
    return { base: q.base, unit: q.unit, error: null };
  }

  /* Empty reference = the rule 6(11) unit for this pack. A reference you set yourself is used,
     but if it is not the rule 6(11) unit it is named as out of date and keeps the panel a draft. */
  function refQty(net) {
    var rr = (net && net.unit && net.base != null) ? P.unitPriceReference(net.unit.kind, net.base) : null;
    if (!String(S.refVal || "").trim() && !S.refUnit) {
      if (!rr || !rr.unitId) return { base: null, unit: null, error: "Enter the net quantity first.", auto: true };
      var u = R.unit(rr.unitId);
      return { base: u.factor, unit: u, label: "1 " + u.symbol, error: null, auto: true };
    }
    var q = P.parseQuantity(S.refVal, S.refUnit || "g");
    if (q.error || q.empty || q.base <= 0) {
      return { base: null, unit: q.unit, error: q.error || "Set a reference quantity greater than zero." };
    }
    var out = { base: q.base, unit: q.unit, label: P.formatNetQuantity(S.refVal, q.unit.id), error: null };
    if (rr && rr.unitId && !rr.notNeeded && q.base !== R.unit(rr.unitId).factor) {
      out.outdated = "Your saved reference, per " + out.label + ", is not a unit " + R.UNIT_PRICE_RULE.rule +
        " allows (in this form since 1 January 2024; per 100 g or per 100 ml is not one of them). For this pack it is per 1 " +
        R.unit(rr.unitId).symbol + ".";
    }
    return out;
  }

  /* editor rows -> engine rows; a row this tool cannot read is reported, never skipped silently */
  function compiledData() {
    var d = R.emptyData(), problems = [];
    S.heights.forEach(function (r, i) {
      var fromB = null, toB = null, bad = null;
      if (r.basis === "panelarea") {
        var f = num(r.from, 2), t = num(r.to, 2);
        if (f.error) bad = f.error; else fromB = f.empty ? 0 : f.minor;
        if (!bad && t.error) bad = t.error; else if (!t.error) toB = t.empty ? null : t.minor;
      } else {
        var unitId = UNIT_IDS.indexOf(r.unit) >= 0 ? r.unit : null;
        if (!unitId) bad = "unrecognised unit";
        else {
          var fq = P.parseQuantity(r.from, unitId), tq = P.parseQuantity(r.to, unitId);
          if (fq.error) bad = fq.error; else fromB = fq.empty ? 0 : fq.base;
          if (!bad && tq.error) bad = tq.error; else if (!tq.error) toB = tq.empty ? null : tq.base;
        }
      }
      var mh = num(r.minHeightMm, 3);
      if (!bad && (mh.error || mh.empty || mh.minor <= 0)) bad = mh.error || "no minimum height entered";
      if (bad) { problems.push("Height row " + (i + 1) + ": " + bad); return; }
      d.heights.push({ id: "row" + i, applies: APPLIES_IDS.indexOf(r.applies) >= 0 ? r.applies : "all",
        basis: r.basis === "panelarea" ? "panelarea" : "netqty",
        kind: r.basis === "panelarea" ? null : r.kind,
        fromBase: fromB, toBase: toB, minHeightMm: r.minHeightMm });
    });
    d.heightsSource = { rule: S.hRule, edition: S.hEd,
      confirmed: !!(S.hConf && String(S.hRule).trim() && String(S.hEd).trim()) };
    var nq = netQty();
    var list = P.parseQuantityList(S.qList, nq.unit ? nq.unit.id : S.netUnit);
    if (!list.error) {
      d.quantities = list.values.map(function (v) { return { kind: nq.unit ? nq.unit.kind : "mass", valueBase: v }; });
    }
    d.quantitiesSource = { rule: S.qRule, edition: S.qEd,
      confirmed: !!(S.qConf && String(S.qRule).trim() && String(S.qEd).trim()) };
    var fee = num(S.reg.fee, 2);
    d.fee = { state: S.reg.state, authority: S.reg.authority, address: S.reg.address,
      category: S.reg.category, feePaise: (fee.error || fee.empty) ? null : fee.minor,
      lastUpdate: S.reg.lastUpdate, rule: S.reg.rule, edition: S.reg.edition,
      confirmed: !!(S.reg.confirmed && String(S.reg.rule).trim() && String(S.reg.edition).trim()) };
    return { data: d, problems: problems, listError: list.error };
  }

  function metaOf(id) {
    if (!S.meta[id]) S.meta[id] = { rule: "", edition: "", confirmed: false };
    return S.meta[id];
  }
  function metaConfirmed(id) {
    var m = metaOf(id);
    return !!(m.confirmed && String(m.rule).trim() && String(m.edition).trim());
  }

  /* ---------------- what each declaration prints ---------------- */
  function printedText(d, ctx) {
    var pre = String(S.prefix[d.id] || "").trim();
    function join(x) { return pre ? pre + " " + x : x; }
    if (d.kind === "netqty") {
      if (ctx.net.error || ctx.net.empty || ctx.net.base == null) return "";
      return join(P.formatNetQuantity(S.netVal, ctx.net.unit.id));
    }
    if (d.kind === "money") {
      var a = num(S.mrpAmt, 2);
      if (a.error || a.empty) return "";
      return join("₹ " + P.formatRupees(a.minor));
    }
    if (d.kind === "derived") {
      if (!ctx.unit || ctx.unit.error || ctx.unit.paise == null) return "";
      if (!ctx.upr.required) return "";
      return join("₹ " + P.formatRupees(ctx.unit.paise) + " per " + ctx.ref.label);
    }
    if (d.kind === "dot") return (S.values[d.id] === "green" || S.values[d.id] === "brown") ? "\u25CF" : "";
    return String(S.values[d.id] || "").trim();
  }

  function valueErrorFor(d, ctx) {
    if (d.kind === "netqty") return ctx.net.error || null;
    if (d.kind === "money") {
      var a = num(S.mrpAmt, 2);
      if (a.error) return a.error;
      if (a.empty) return "the retail sale price in rupees has not been entered";
      return null;
    }
    if (d.kind === "derived") {
      if (!ctx.upr.required) return null;
      return ctx.unit ? ctx.unit.error : "the unit sale price could not be worked out";
    }
    if (d.kind === "dot") {
      var v = S.values[d.id] || "";
      if (v === "" || DOT_IDS.indexOf(v) < 0) return "say whether this pack is a soap, shampoo, toothpaste or cosmetic, and which dot it carries";
    }
    return null;
  }

  /* ---------------- render ---------------- */
  function declOrder() {
    var seen = {}, out = [];
    R.PANEL.order.forEach(function (id) {
      DECLS.forEach(function (d) { if (d.id === id && !seen[id]) { seen[id] = 1; out.push(d); } });
    });
    DECLS.forEach(function (d) { if (!seen[d.id]) out.push(d); });   // never silently dropped
    return out;
  }

  function buildDeclEditors() {
    var host = $("decls");
    host.innerHTML = "";
    DECLS.forEach(function (d) {
      var box = document.createElement("div");
      box.className = "decl";
      var h = document.createElement("div");
      h.className = "decl-head";
      h.innerHTML = '<h3></h3><span class="chip" data-chip="' + d.id + '"></span>';
      h.querySelector("h3").textContent = d.label + (d.required ? "" : " (if it applies)");
      box.appendChild(h);
      var hint = document.createElement("p");
      hint.className = "fine";
      hint.textContent = d.hint;
      box.appendChild(hint);

      var fields = document.createElement("div");
      fields.className = "row2";
      if (d.kind === "netqty") {
        fields.innerHTML =
          '<div class="field"><label for="net-val">Net quantity</label><div class="inline">' +
          '<input type="text" id="net-val" inputmode="decimal" autocomplete="off" placeholder="500">' +
          '<select id="net-unit-live" aria-label="Unit of net quantity"></select></div></div>' +
          '<div class="field"><label for="pre-netqty">Words printed before it, if any <span class="hint">prescribed — yours to supply</span></label>' +
          '<input type="text" id="pre-netqty" autocomplete="off" placeholder="this tool prints nothing it was not given"></div>';
      } else if (d.kind === "money") {
        fields.innerHTML =
          '<div class="field"><label for="mrp-amt">Retail sale price <span class="hint">₹, inclusive of all taxes</span></label>' +
          '<div class="inp has-pre"><span class="pre">₹</span><input type="text" id="mrp-amt" inputmode="decimal" autocomplete="off" placeholder="125.00"></div></div>' +
          '<div class="field"><label for="pre-mrp">Words printed before it <span class="hint">prescribed — yours to supply</span></label>' +
          '<input type="text" id="pre-mrp" autocomplete="off" placeholder="as the Rules require"></div>';
      } else if (d.kind === "derived") {
        fields.innerHTML =
          '<div class="field wide"><label for="unit-out">Computed</label><div class="inp"><input type="text" id="unit-out" readonly tabindex="-1"></div>' +
          '<p class="fine" id="unit-exact"></p></div>' +
          '<div class="field"><label for="pre-unitprice">Words printed before it <span class="hint">prescribed — yours to supply</span></label>' +
          '<input type="text" id="pre-unitprice" autocomplete="off"></div>';
      } else if (d.kind === "dot") {
        fields.innerHTML = '<div class="field wide"><label for="v-' + d.id + '">This pack is</label><select id="v-' + d.id + '"></select></div>';
      } else {
        var tag = (d.lines > 1) ? 'textarea rows="' + d.lines + '" id="v-' + d.id + '"></textarea' : 'input type="text" id="v-' + d.id + '" autocomplete="off"';
        fields.innerHTML = '<div class="field wide"><label for="v-' + d.id + '">Exactly as it will be printed</label><' + tag + '></div>';
      }
      box.appendChild(fields);

      var prov = document.createElement("div");
      prov.className = "row3";
      prov.innerHTML =
        '<div class="field"><label for="mr-' + d.id + '">Rule it rests on <span class="hint">check current rules</span></label><input type="text" id="mr-' + d.id + '" autocomplete="off"></div>' +
        '<div class="field"><label for="me-' + d.id + '">Edition you read</label><input type="text" id="me-' + d.id + '" autocomplete="off"></div>' +
        '<div class="field"><label>&nbsp;</label><label class="tick"><input type="checkbox" id="mc-' + d.id + '"><span>Checked against the current Rules.</span></label></div>';
      box.appendChild(prov);
      host.appendChild(box);
    });

    // bind
    DECLS.forEach(function (d) {
      var m = metaOf(d.id);
      bindText($("mr-" + d.id), function (v) { m.rule = v; }, m.rule);
      bindText($("me-" + d.id), function (v) { m.edition = v; }, m.edition);
      var c = $("mc-" + d.id);
      c.checked = !!m.confirmed;
      c.addEventListener("change", function () { m.confirmed = c.checked; render(); });
      if (d.kind === "netqty") {
        fillSelect($("net-unit-live"), UNIT_OPTS, S.netUnit);
        $("net-unit-live").addEventListener("change", function () {
          var v = readSelect($("net-unit-live"), UNIT_IDS);
          S.netUnit = v || S.netUnit; render();
        });
        bindText($("net-val"), function (v) { S.netVal = v; }, S.netVal);
        bindText($("pre-netqty"), function (v) { S.prefix.netqty = v; }, S.prefix.netqty || "");
      } else if (d.kind === "money") {
        bindText($("mrp-amt"), function (v) { S.mrpAmt = v; }, S.mrpAmt);
        bindText($("pre-mrp"), function (v) { S.prefix.mrp = v; }, S.prefix.mrp || "");
      } else if (d.kind === "derived") {
        bindText($("pre-unitprice"), function (v) { S.prefix.unitprice = v; }, S.prefix.unitprice || "");
      } else if (d.kind === "dot") {
        fillSelect($("v-" + d.id), DOT_OPTS, S.values[d.id] || "");
        $("v-" + d.id).addEventListener("change", function () {
          var v = readSelect($("v-" + d.id), DOT_IDS);
          S.values[d.id] = v == null ? "" : v; render();
        });
      } else {
        bindText($("v-" + d.id), function (v) { S.values[d.id] = v; }, S.values[d.id] || "");
      }
    });
  }

  function bindText(el, set, initial) {
    if (!el) return;
    el.value = initial == null ? "" : initial;
    el.addEventListener("input", function () { set(el.value); render(); });
  }

  /* height-row editor */
  function buildHeightRows() {
    var tb = $("h-rows");
    tb.innerHTML = "";
    S.heights.forEach(function (r, i) {
      var tr = document.createElement("tr");
      tr.innerHTML =
        '<td><select aria-label="Applies to"></select></td>' +
        '<td><select aria-label="Measured on"></select></td>' +
        '<td><select aria-label="Sold by"></select></td>' +
        '<td><input type="text" inputmode="decimal" aria-label="Band from" placeholder="0"></td>' +
        '<td><input type="text" inputmode="decimal" aria-label="Band to" placeholder="(no limit)"></td>' +
        '<td><input type="text" inputmode="decimal" aria-label="Minimum height in mm" placeholder="mm"></td>' +
        '<td class="act"><button class="btn ghost del" type="button">Remove</button></td>';
      var sels = tr.querySelectorAll("select"), ins = tr.querySelectorAll("input");
      fillSelect(sels[0], APPLIES_OPTS, r.applies);
      fillSelect(sels[1], BASIS_OPTS, r.basis);
      fillSelect(sels[2], r.basis === "panelarea" ? [{ v: "", t: "—" }] : UNIT_OPTS, r.basis === "panelarea" ? "" : r.unit);
      sels[2].disabled = r.basis === "panelarea";
      ins[0].value = r.from || ""; ins[1].value = r.to || ""; ins[2].value = r.minHeightMm || "";
      sels[0].addEventListener("change", function () { r.applies = readSelect(sels[0], APPLIES_IDS) || "all"; render(); });
      sels[1].addEventListener("change", function () {
        r.basis = readSelect(sels[1], ["netqty", "panelarea"]) || "netqty";
        buildHeightRows(); render();
      });
      sels[2].addEventListener("change", function () {
        var u = readSelect(sels[2], UNIT_IDS);
        if (u) { r.unit = u; r.kind = R.unit(u).kind; }
        render();
      });
      ins[0].addEventListener("input", function () { r.from = ins[0].value; render(); });
      ins[1].addEventListener("input", function () { r.to = ins[1].value; render(); });
      ins[2].addEventListener("input", function () { r.minHeightMm = ins[2].value; render(); });
      tr.querySelector("button").addEventListener("click", function () {
        S.heights.splice(i, 1); buildHeightRows(); render();
      });
      tb.appendChild(tr);
    });
  }

  /* ---------------- the panel itself ---------------- */
  function render() {
    var dims = panelDims();
    $("p-area").value = dims.areaC == null ? "—" : (dims.areaC / 100).toFixed(2) + " mm²";
    $("p-dim-err").textContent = dims.error || "";
    $("p-dim-err").className = "fine" + (dims.error ? " bad-text" : "");

    var c = compiledData(), data = c.data;
    var net = netQty(), ref = refQty(net);
    var upr = (net.unit && net.base != null) ? P.unitPriceRequired(S.packType, net.unit.kind, net.base)
      : { required: S.packType === "single", why: S.packType === "single" ? "" : "not required on a " + S.packType + " package" };
    $("ref-auto").textContent = ref.auto ? (ref.unit ? "Using the " + R.UNIT_PRICE_RULE.rule + " unit for this pack: per " + ref.label + "." : "") : "";
    $("ref-old").textContent = ref.outdated || "";
    $("ref-old-box").hidden = !ref.outdated;
    $("q-unit-hint").textContent = "in " + (net.unit ? net.unit.symbol : "the pack's unit");
    $("q-err").textContent = c.listError || "";
    $("q-err").className = "fine" + (c.listError ? " bad-text" : "");
    $("ref-err").textContent = ref.error || "";
    $("ref-err").className = "fine" + (ref.error ? " bad-text" : "");
    $("h-empty").style.display = S.heights.length ? "none" : "";
    $("h-conf-hint").textContent = (S.hConf && !(String(S.hRule).trim() && String(S.hEd).trim()))
      ? "The tick is not counted until the rule and the edition are both recorded." : "";

    var unit = null;
    if (!upr.required) {
      unit = { paise: null, error: null, notRequired: upr.why };
    } else if (!net.error && net.base != null && !ref.error) {
      var a = num(S.mrpAmt, 2);
      if (!a.error && !a.empty) {
        unit = P.unitSalePrice(a.minor, net.base, ref.base, net.unit.kind, ref.unit.kind);
      } else {
        unit = { paise: null, error: a.error || "Enter the retail sale price." };
      }
    } else {
      unit = { paise: null, error: net.error || ref.error || "Enter the net quantity and the reference quantity." };
    }
    if ($("unit-out")) {
      $("unit-out").value = unit.notRequired ? "not required" : unit.paise == null ? "—"
        : "₹ " + P.formatRupees(unit.paise) + " per " + ref.label;
      $("unit-exact").textContent = unit.notRequired ? "Not required on this pack: " + unit.notRequired + "."
        : unit.paise == null ? (unit.error || "")
        : (unit.exact ? "Exact: no rounding was needed."
          : "Exact value " + unit.exactText + " paise, rounded " + (unit.roundedUp ? "up" : "down") + " to " + unit.paise + " paise (half up).");
      $("unit-exact").className = "fine" + (unit.paise == null ? " bad-text" : "");
    }

    var ctx = { net: net, ref: ref, unit: unit, upr: upr };
    var order = declOrder();
    var ratioProbe = $("panel");
    var fields = order.map(function (d) {
      var h = P.heightFor(data, { declId: d.id, kind: net.unit ? net.unit.kind : null,
        netBase: net.base, panelAreaMm2: dims.areaC });
      return { id: d.id, label: d.label, required: d.id === "unitprice" ? upr.required : d.required, kind: d.kind,
        blankNote: d.id === "unitprice" && !upr.required ? "not required: " + upr.why
          : (d.kind === "dot" && S.values[d.id] === "na") ? "does not apply to this pack" : "",
        dot: d.kind === "dot" ? S.values[d.id] : "",
        rule: metaOf(d.id).rule, edition: metaOf(d.id).edition, confirmed: metaConfirmed(d.id),
        valueText: printedText(d, ctx), valueError: valueErrorFor(d, ctx), height: h };
    });
    // data rows this tool could not read are blockers of their own
    var status = P.panelStatus(fields, data);
    if (c.problems.length) { status.blockers.unshift({ code: "row-error", text: "Height rows this tool could not read", items: c.problems }); status.draft = true; }
    if (dims.error) { status.blockers.unshift({ code: "dims", text: dims.error, items: [] }); status.draft = true; }
    if (upr.required && ref.outdated) { status.blockers.unshift({ code: "ref-outdated", text: "The unit sale price is worked out per a reference that is not the " + R.UNIT_PRICE_RULE.rule + " unit", items: [ref.outdated] }); status.draft = true; }

    drawPanel(fields, dims, status.draft);
    measureBack(fields, data, net);
    drawStatus(status, data, net, dims);
    drawChips(fields);
    drawPack(data);
    save();
  }

  function drawPanel(fields, dims, draft) {
    var el = $("panel");
    el.innerHTML = "";
    el.style.width = dims.wT == null ? "70mm" : (dims.wT / 10) + "mm";
    el.style.minHeight = dims.hT == null ? "100mm" : (dims.hT / 10) + "mm";
    el.style.padding = R.PANEL.paddingMm + "mm";

    if (draft) {
      var st = document.createElement("div");
      st.className = "pstamp";
      st.style.fontSize = "1.6mm";
      st.style.padding = "1mm";
      st.style.marginBottom = R.PANEL.gapMm + "mm";
      st.textContent = "DRAFT — NOT VERIFIED · NOT A COMPLIANT LABEL";
      el.appendChild(st);
    }
    fields.forEach(function (f) {
      var line = document.createElement("div");
      line.className = "pline" + (f.valueText ? "" : " blank") + (f.valueText && f.dot ? " pdot-" + f.dot : "");
      line.setAttribute("data-decl", f.id);
      line.style.marginBottom = R.PANEL.gapMm + "mm";
      line.textContent = f.valueText || ("[" + f.label + " \u2014 " + (f.blankNote || "not entered") + "]");
      if (f.valueText && f.dot) {
        var sr = document.createElement("span");
        sr.className = "sr";
        sr.textContent = f.dot === "green" ? " green dot" : " red/brown dot";
        line.appendChild(sr);
      }
      el.appendChild(line);
      // the ratio depends on the weight and family actually applied to THIS line, so measure it here
      var ratio = capRatio(line);
      var declaredMm = f.height.mm ? parseFloat(f.height.mm) : parseFloat(R.PANEL.draftHeightMm);
      var fs = P.fontSizeMmForCapHeight(declaredMm, ratio == null ? NaN : ratio);
      if (fs.error) {
        line.style.fontSize = declaredMm + "mm";
        line.setAttribute("data-size-error", fs.error);
      } else {
        line.style.fontSize = fs.mm.toFixed(4) + "mm";
      }
    });
    var foot = document.createElement("div");
    foot.className = "pfoot";
    foot.style.fontSize = "1.5mm";
    foot.style.paddingTop = "1mm";
    foot.style.marginTop = R.PANEL.gapMm + "mm";
    foot.textContent = (draft ? "Unverified draft. " : "Checked by the packer against the rule references recorded in this tool — not a compliance certificate. ") +
      "This layout is this tool's own working layout, not a prescribed one. Verify every declaration, wording and character height against the current Legal Metrology (Packaged Commodities) Rules, 2011 before printing.";
    el.appendChild(foot);

    var bar = document.createElement("div");
    bar.className = "prule";
    bar.style.width = R.PANEL.ruleBarMm + "mm";
    bar.style.height = "2mm";
    bar.style.marginTop = "3mm";
    var barCap = document.createElement("span");
    barCap.textContent = R.PANEL.ruleBarMm + " mm — measure this on the printed copy";
    bar.appendChild(barCap);
    el.appendChild(bar);

    // Does the content actually fit the panel it is declared for? A real finding, not a glitch.
    var fitNote = "";
    if (dims.hT != null) {
      var overflowPx = el.offsetHeight - P.mmToPx(dims.hT / 10);
      if (overflowPx > 1) {
        fitNote = "At the heights required, these declarations need about " +
          (P.pxToMm(el.offsetHeight)).toFixed(1) + " mm of panel height but the panel is " +
          (dims.hT / 10) + " mm. They do not fit — that is a finding about the pack, not a drawing error.";
      }
    }
    $("m-note").textContent = fitNote;
    $("m-note").className = "fine" + (fitNote ? " bad-text" : "");
  }

  function measureBack(fields, data, net) {
    var tb = $("m-rows");
    tb.innerHTML = "";
    fields.forEach(function (f) {
      var el = $("panel").querySelector('[data-decl="' + f.id + '"]');
      var tr = document.createElement("tr");
      var declared = f.height.mm ? f.height.mm + " mm" : R.PANEL.draftHeightMm + " mm (this tool's draft size)";
      var px = el ? parseFloat(getComputedStyle(el).fontSize) : null;
      var rendered = el ? renderedCapMm(el) : null;
      var declaredMm = f.height.mm ? parseFloat(f.height.mm) : parseFloat(R.PANEL.draftHeightMm);
      var chk = P.heightCheck(declaredMm, rendered);
      var cls = f.height.status === "ok" ? "ok" : (f.height.status === "unconfirmed" ? "warnc" : "bad");
      tr.innerHTML = "<td></td><td></td><td></td><td class='num'></td><td class='num'></td>";
      var td = tr.children;
      td[0].textContent = f.label;
      td[1].innerHTML = '<span class="chip ' + cls + '"></span>';
      td[1].querySelector("span").textContent = declared;
      td[2].textContent = f.height.text;
      td[3].textContent = px == null ? "—" : P.pxToMm(px).toFixed(2) + " mm";
      td[4].innerHTML = '<span class="' + (chk.ok ? "" : "bad-text") + '"></span>';
      td[4].querySelector("span").textContent = rendered == null ? "not measured" : rendered.toFixed(2) + " mm";
      tb.appendChild(tr);
    });
    void data; void net;
  }

  function drawStatus(status, data, net, dims) {
    var card = $("status-card");
    card.setAttribute("data-status", status.draft ? "draft" : "checked");
    $("status-k").textContent = status.draft ? "Draft — not verified" : "Checked by you";
    $("status-v").textContent = status.draft
      ? "This panel is an unverified draft"
      : "Every declaration on this panel carries a rule reference you recorded";
    $("status-sub").textContent = status.draft
      ? "It is not a compliant label and this tool does not say it is. Everything below has to be settled before the draft stamp comes off — and even then, compliance must be verified against the current Rules before printing."
      : "This is not a statement that the package complies. It means only that you recorded, for every declaration, the rule and the edition you checked it against. Verify against the current Rules before printing.";

    var ul = $("blockers");
    ul.innerHTML = "";
    status.blockers.forEach(function (b) {
      var li = document.createElement("li");
      li.textContent = b.text;
      if (b.items && b.items.length) {
        var s = document.createElement("div");
        s.className = "items";
        s.textContent = b.items.join(" · ");
        li.appendChild(s);
      }
      ul.appendChild(li);
    });
    if (!status.blockers.length) {
      var li2 = document.createElement("li");
      li2.textContent = "Nothing outstanding in this tool. That is not the same as compliance.";
      ul.appendChild(li2);
    }
    // standard-quantity report always says something — an empty list never reads as "fine"
    var sq = P.standardQuantityCheck(data, net.unit ? net.unit.kind : "mass", net.base);
    var li3 = document.createElement("li");
    li3.textContent = "Pack size: " + sq.text;
    ul.appendChild(li3);
    void dims;
  }

  function drawChips(fields) {
    fields.forEach(function (f) {
      var chip = document.querySelector('[data-chip="' + f.id + '"]');
      if (!chip) return;
      var ok = f.confirmed;
      chip.className = "chip " + (ok ? "ok" : "warnc");
      chip.textContent = ok ? "rule recorded" : "rule not recorded";
    });
  }

  /* ---------------- registration cover sheet ---------------- */
  function drawPack(data) {
    var st = P.registrationStatus(data.fee);
    var fn = P.registrationFeeNote(data.fee.feePaise);
    $("r-fee-note").textContent = fn.text;
    $("r-fee-note").className = "fine" + (fn.differs ? " bad-text" : "");
    // a validity saved before 1 June 2026 is kept, named and offered for removal — never dropped silently
    var oldV = String(S.reg.validity || "").trim();
    $("r-valid-box").hidden = !oldV;
    $("r-valid-old").textContent = oldV ? "You saved a validity of “" + oldV + "”. From 1 June 2026 (" +
      R.REGISTRATION.noExpirySource + ") a registration under " + R.REGISTRATION.rule +
      " no longer expires, so this tool no longer prints a validity line. If your certificate was issued before 1 June 2026 with a validity date, check on the portal how the change applies to it." : "";
    var rows = [
      ["State / Union Territory", data.fee.state],
      ["Authority applied to", data.fee.authority],
      ["Office address", data.fee.address],
      ["Registering as", data.fee.category],
      ["Fee", data.fee.feePaise == null ? "" : "₹ " + P.formatRupees(data.fee.feePaise)],
      ["Last yearly online update (an existing registration)", data.fee.lastUpdate],
      ["Rule / notification relied on", data.fee.rule],
      ["Edition / date of that source", data.fee.edition],
      ["Applicant (manufacturer / packer / importer)", String(S.values.packer || "")],
      ["Commodity", String(S.values.commodity || "")]
    ];
    var html = '<h3>Legal Metrology registration — application particulars</h3>';
    html += '<div class="pack-stamp">' + (st.draft
      ? "DRAFT — the fee and jurisdiction below are NOT verified"
      : "Particulars as recorded by the applicant — not an application and not a verification") + '</div>';
    html += '<table class="pack-table"><tbody>';
    rows.forEach(function (r) {
      html += "<tr><th>" + esc(r[0]) + "</th><td>" +
        (String(r[1]).trim() ? esc(String(r[1])).replace(/\n/g, "<br>") : '<span class="blank">not entered</span>') +
        "</td></tr>";
    });
    html += "</tbody></table>";
    if (st.draft) {
      html += '<ul class="pack-notes"><li>Still missing: ' + esc(st.missing.join("; ")) + ".</li></ul>";
    }
    var docs = String(S.docs || "").trim();
    html += '<ul class="pack-notes">' + (docs
      ? docs.split("\n").filter(function (l) { return l.trim(); }).map(function (l) { return "<li>" + esc(l.trim()) + "</li>"; }).join("")
      : '<li><span class="blank">No documents listed. This tool ships no checklist — what a State requires varies, and a remembered list would read as complete when it is not.</span></li>') + "</ul>";
    var G = R.REGISTRATION;
    html += '<div class="pack-foot">Prepared with the Open MSME LMPC declaration helper. Under ' + G.rule + ' of the Legal Metrology (Packaged Commodities) Rules, 2011 the application goes to ' + esc(G.applyTo) + ', within ' + G.withinDays + ' days of starting to pack or import, with a fee of ₹ ' + P.formatRupees(G.feePaise) + ' (₹ ' + P.formatRupees(G.alterationFeePaise) + ' for an alteration). From 1 June 2026 (' + esc(G.noExpirySource) + ') the registration does not expire; the holder updates it once a year on the online portal — check the portal for when that update falls due. The particulars above were entered by the applicant and are not verified by this tool.</div>';
    $("pack").innerHTML = html;
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* ---------------- boot ---------------- */
  function bindAll() {
    bindText($("p-w"), function (v) { S.panelW = v; }, S.panelW);
    bindText($("p-h"), function (v) { S.panelH = v; }, S.panelH);
    bindText($("h-rule"), function (v) { S.hRule = v; }, S.hRule);
    bindText($("h-ed"), function (v) { S.hEd = v; }, S.hEd);
    $("h-conf").checked = !!S.hConf;
    $("h-conf").addEventListener("change", function () { S.hConf = $("h-conf").checked; render(); });
    bindText($("q-list"), function (v) { S.qList = v; }, S.qList);
    bindText($("q-rule"), function (v) { S.qRule = v; }, S.qRule);
    bindText($("q-ed"), function (v) { S.qEd = v; }, S.qEd);
    $("q-conf").checked = !!S.qConf;
    $("q-conf").addEventListener("change", function () { S.qConf = $("q-conf").checked; render(); });
    bindText($("ref-val"), function (v) { S.refVal = v; }, S.refVal);
    fillSelect($("ref-unit"), REF_OPTS, S.refUnit);
    $("ref-unit").addEventListener("change", function () {
      var v = readSelect($("ref-unit"), [""].concat(UNIT_IDS));
      S.refUnit = v == null ? S.refUnit : v; render();
    });
    bindText($("ref-rule"), function (v) { S.refRule = v; }, S.refRule);
    bindText($("ref-ed"), function (v) { S.refEd = v; }, S.refEd);

    bindText($("r-state"), function (v) { S.reg.state = v; }, S.reg.state);
    bindText($("r-auth"), function (v) { S.reg.authority = v; }, S.reg.authority);
    bindText($("r-addr"), function (v) { S.reg.address = v; }, S.reg.address);
    fillSelect($("r-cat"), CAT_OPTS, S.reg.category);
    $("r-cat").addEventListener("change", function () {
      var v = readSelect($("r-cat"), CAT_IDS);
      S.reg.category = v == null ? "" : v; render();
    });
    bindText($("r-fee"), function (v) {
      S.reg.fee = v;
      var f = num(v, 2);
      $("r-fee-err").textContent = f.error || "";
      $("r-fee-err").className = "fine" + (f.error ? " bad-text" : "");
    }, S.reg.fee);
    bindText($("r-lastupd"), function (v) { S.reg.lastUpdate = v; }, S.reg.lastUpdate);
    $("r-valid-drop").addEventListener("click", function () { delete S.reg.validity; render(); });
    fillSelect($("p-type"), PACK_OPTS, S.packType);
    $("p-type").addEventListener("change", function () {
      S.packType = readSelect($("p-type"), PACK_IDS) || "single"; render();
    });
    $("ref-use-rule").addEventListener("click", function () {
      S.refVal = ""; S.refUnit = ""; $("ref-val").value = ""; $("ref-unit").value = ""; render();
    });
    bindText($("r-rule"), function (v) { S.reg.rule = v; }, S.reg.rule);
    bindText($("r-ed"), function (v) { S.reg.edition = v; }, S.reg.edition);
    $("r-conf").checked = !!S.reg.confirmed;
    $("r-conf").addEventListener("change", function () { S.reg.confirmed = $("r-conf").checked; render(); });
    bindText($("r-docs"), function (v) { S.docs = v; }, S.docs);

    $("h-add").addEventListener("click", function () {
      S.heights.push({ applies: "all", basis: "netqty", kind: "mass", unit: "g", from: "", to: "", minHeightMm: "" });
      buildHeightRows(); render();
    });
    $("print-panel").addEventListener("click", function () { printWith("panel"); });
    $("print-pack").addEventListener("click", function () { printWith("pack"); });
    $("reset").addEventListener("click", function () {
      if (!window.confirm("Clear every figure, rule reference and confirmation in this browser?")) return;
      S = freshState();
      try { localStorage.removeItem(KEY); } catch (e) {}
      boot(true);
    });
    $("export").addEventListener("click", function () {
      var blob = new Blob([JSON.stringify(S, null, 2)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "lmpc-declaration.json";     // no pack or packer name in the filename
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      msg("Exported. The file stays on your machine.");
    });
    $("import").addEventListener("change", function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var parsed = JSON.parse(String(fr.result));
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
          S = Object.assign(freshState(), parsed);
          if (!Array.isArray(S.heights)) S.heights = [];
          fillReg();
          boot(true);
          msg("Imported. Check every confirmation tick — a tick that came in with a file is somebody else's check, not yours.");
        } catch (e) {
          msg("That file could not be read as this tool's JSON (" + e.message + "). Nothing was changed.", true);
        }
      };
      fr.onerror = function () { msg("That file could not be read. Nothing was changed.", true); };
      fr.readAsText(f);
      ev.target.value = "";
    });
  }

  function msg(t, bad) {
    $("io-msg").textContent = t;
    $("io-msg").className = "fine" + (bad ? " bad-text" : "");
  }

  function printWith(which) {
    document.body.setAttribute("data-print", which);
    window.addEventListener("afterprint", function once() {
      document.body.removeAttribute("data-print");
      window.removeEventListener("afterprint", once);
    });
    window.print();
  }

  var bound = false;
  function boot(rebind) {
    buildDeclEditors();
    buildHeightRows();
    if (!bound || rebind) {
      if (!bound) { bindAll(); bound = true; }
      else { syncStatic(); }
    }
    render();
  }
  /* after an import or a reset the listeners are still attached; just repaint their inputs */
  function syncStatic() {
    var pairs = [["p-w", S.panelW], ["p-h", S.panelH], ["h-rule", S.hRule], ["h-ed", S.hEd],
      ["q-list", S.qList], ["q-rule", S.qRule], ["q-ed", S.qEd], ["ref-val", S.refVal],
      ["ref-rule", S.refRule], ["ref-ed", S.refEd], ["r-state", S.reg.state], ["r-auth", S.reg.authority],
      ["r-addr", S.reg.address], ["r-fee", S.reg.fee], ["r-lastupd", S.reg.lastUpdate],
      ["r-rule", S.reg.rule], ["r-ed", S.reg.edition], ["r-docs", S.docs]];
    pairs.forEach(function (p) { var el = $(p[0]); if (el) el.value = p[1] == null ? "" : p[1]; });
    $("h-conf").checked = !!S.hConf;
    $("q-conf").checked = !!S.qConf;
    $("r-conf").checked = !!S.reg.confirmed;
    $("ref-unit").value = S.refUnit;
    $("r-cat").value = S.reg.category;
    $("p-type").value = S.packType;
  }

  load();
  boot(false);
})();
