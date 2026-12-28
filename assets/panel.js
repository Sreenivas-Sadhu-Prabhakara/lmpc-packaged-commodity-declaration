/* lmpc-packaged-commodity-declaration — the engine. Pure functions: no DOM, no storage, no network.
 *
 * What this engine does is arithmetic and lookup, nothing else:
 *   - parses quantities and money into exact integers (never binary floats),
 *   - computes the unit sale price in integer paise with a stated rounding rule,
 *   - looks a minimum character height up in the table the operator loaded, and says
 *     "not in this tool's data" when there is no row for the pack,
 *   - converts a required character height into the font size that actually renders it,
 *   - decides whether the panel may be shown as anything other than an unverified draft.
 *
 * It decides no rule. Every figure it compares against comes from rules.js, which ships empty.
 *
 * Loaded as a browser global (window.LmpcPanel) and as a CommonJS module for node --test.
 */
(function (root, Rules) {
  "use strict";

  /* ---- exact decimal parsing ------------------------------------------------------
     Text -> integer minor units at `dp` decimal places, by string surgery, so "1,200.07"
     is exactly 120007 at dp 2 and never 120006.99…
     Returns { minor, empty, error }; exactly one of the three is meaningful. */
  function parseMinor(text, dp) {
    var raw = String(text == null ? "" : text).trim();
    var s = raw.replace(/[\s₹]/g, "");
    if (s === "") return { minor: null, empty: true, error: null };
    // a comma only as a thousands separator, Indian (1,00,000) or international (100,000): "1,5" is refused, never read as 15
    var whole = s.split(".")[0];
    if (whole.indexOf(",") >= 0) {
      if (!/^[1-9]\d?(,\d\d)*,\d{3}$/.test(whole) && !/^[1-9]\d{0,2}(,\d{3})+$/.test(whole)) {
        return { minor: null, empty: false, error: "“" + raw + "”: a comma may only separate thousands, as in 1,000 or 1,00,000. Use a dot for decimals." };
      }
      s = s.replace(/,/g, "");
    }
    if (!/^\d+(\.\d+)?$/.test(s)) {
      return { minor: null, empty: false, error: "“" + raw + "” is not a number. Digits only, no minus sign." };
    }
    var parts = s.split(".");
    var frac = parts[1] || "";
    if (frac.length > dp) {
      return { minor: null, empty: false,
        error: "“" + raw + "” has more than " + dp + " decimal place" + (dp === 1 ? "" : "s") + "." };
    }
    var digits = (parts[0] + (frac + "0000000000").slice(0, dp)).replace(/^0+(?=\d)/, "");
    if (digits.length > 15) return { minor: null, empty: false, error: "“" + raw + "” is too large to hold exactly." };
    return { minor: parseInt(digits, 10), empty: false, error: null };
  }

  /* integer minor units -> decimal string, trailing zeros kept (2 dp money shows "12.50"). */
  function formatMinor(minor, dp) {
    if (minor == null) return "";
    var s = String(minor);
    if (dp === 0) return s;
    while (s.length <= dp) s = "0" + s;
    return s.slice(0, s.length - dp) + "." + s.slice(s.length - dp);
  }

  /* 1,23,456.78 — Indian digit grouping, applied to the integer part only. */
  function groupIndian(intPart) {
    var s = String(intPart);
    if (s.length <= 3) return s;
    var head = s.slice(0, s.length - 3), tail = s.slice(s.length - 3), out = "";
    while (head.length > 2) { out = "," + head.slice(head.length - 2) + out; head = head.slice(0, head.length - 2); }
    return head + out + "," + tail;
  }

  function formatRupees(paise) {
    if (paise == null) return "";
    var s = formatMinor(paise, 2).split(".");
    return groupIndian(s[0]) + "." + s[1];
  }

  /* ---- net quantity ---------------------------------------------------------------- */

  /* Text + unit id -> exact integer base units (mg / microlitre / pieces).
     Returns { base, unit, empty, error }. */
  function parseQuantity(text, unitId) {
    var u = Rules.unit(unitId);
    if (!u) return { base: null, unit: null, empty: false, error: "Unknown unit “" + String(unitId) + "”." };
    var p = parseMinor(text, u.dp);
    if (p.error) return { base: null, unit: u, empty: false, error: p.error };
    if (p.empty) return { base: null, unit: u, empty: true, error: null };
    // minor is value x 10^dp of the entered unit; one entered unit is u.factor base units.
    var scale = u.factor / Math.pow(10, u.dp);
    if (scale !== Math.floor(scale)) return { base: null, unit: u, empty: false, error: "Unit " + u.symbol + " cannot be held exactly." };
    return { base: p.minor * scale, unit: u, empty: false, error: null };
  }

  /* What the packer typed, normalised: "500 g". The NUMBER is formatted exactly as entered
     (no rounding — this tool ships no rounding rule for net quantity); only the unit symbol
     is normalised to the symbol of the unit that was picked. */
  function formatNetQuantity(text, unitId) {
    var u = Rules.unit(unitId);
    if (!u) return "";
    var raw = String(text == null ? "" : text).trim().replace(/[,\s]/g, "");
    if (raw === "") return "";
    return raw + " " + u.symbol;
  }

  /* "100, 200, 500" in the pack's unit -> sorted base-unit integers.
     Used only for the operator's own list of standard / specified quantities. */
  function parseQuantityList(text, unitId) {
    var raw = String(text == null ? "" : text).trim();
    if (raw === "") return { values: [], error: null };
    var out = [], parts = raw.split(/[,;\n]+/);
    for (var i = 0; i < parts.length; i++) {
      var piece = parts[i].trim();
      if (piece === "") continue;
      var p = parseQuantity(piece, unitId);
      if (p.error) return { values: [], error: p.error };
      if (p.empty || p.base <= 0) return { values: [], error: "“" + piece + "” is not a quantity greater than zero." };
      out.push(p.base);
    }
    out.sort(function (a, b) { return a - b; });
    return { values: out, error: null };
  }

  /* ---- unit sale price -------------------------------------------------------------
     unit price = retail sale price x reference quantity / net quantity, in paise.
     ROUNDING RULE: half up to the nearest whole paisa — an exact half paisa rounds away
     from zero (all values here are positive). Stated in the UI and tested at the boundary.
     The CHOICE of reference unit is a rule question, so it is the operator's parameter.
     Returns { paise, exact, roundedUp, exactText, error }. */
  function unitSalePrice(mrpPaise, netBase, refBase, netKind, refKind) {
    if (mrpPaise == null) return err("Enter the retail sale price first.");
    if (netBase == null) return err("Enter the net quantity first.");
    if (refBase == null) return err("Set the reference quantity for the unit sale price.");
    if (netBase <= 0) return err("Net quantity must be greater than zero — a unit price cannot be worked out from a zero quantity.");
    if (refBase <= 0) return err("The reference quantity must be greater than zero.");
    if (mrpPaise < 0) return err("Retail sale price cannot be negative.");
    if (netKind && refKind && netKind !== refKind) {
      return err("The pack is sold by " + netKind + " but the reference unit is a unit of " + refKind + " — these cannot be divided.");
    }

    var num = BigInt(mrpPaise) * BigInt(refBase);
    var den = BigInt(netBase);
    var floorQ = num / den;
    var rem = num % den;
    // half up: add half a denominator before the floor division.
    var paise = (num * 2n + den) / (den * 2n);
    return {
      paise: Number(paise),
      exact: rem === 0n,
      roundedUp: paise > floorQ,
      exactText: exactQuotientText(num, den, 6),
      error: null
    };
    function err(m) { return { paise: null, exact: false, roundedUp: false, exactText: null, error: m }; }
  }

  /* num/den as a decimal string to at most `places`, with "…" if it does not terminate there. */
  function exactQuotientText(num, den, places) {
    var q = num / den, rem = num % den;
    if (rem === 0n) return String(q);
    var frac = "", i = 0;
    while (rem !== 0n && i < places) { rem *= 10n; frac += String(rem / den); rem %= den; i++; }
    return String(q) + "." + frac + (rem === 0n ? "" : "…");
  }

  /* Is the entered net quantity one of the standard quantities the operator loaded?
     An empty list is NEVER reported as "fine" — it is reported as not in this tool's data. */
  function standardQuantityCheck(data, kind, netBase) {
    var src = data.quantitiesSource || {};
    if (!data.quantities || data.quantities.length === 0) {
      return { status: "no-data", text: "No list of standard quantities has been loaded into this tool — whether this pack size is a permitted one has not been checked." };
    }
    if (netBase == null) return { status: "no-data", text: "Enter the net quantity." };
    var rows = data.quantities.filter(function (r) { return r.kind === kind; });
    if (rows.length === 0) {
      return { status: "not-in-data", text: "The list you loaded has no quantities for packs sold by " + kind + " — not in this tool's data." };
    }
    var hit = rows.some(function (r) { return r.valueBase === netBase; });
    if (!src.confirmed) {
      return { status: "unconfirmed", text: (hit ? "Matches" : "Does not match") + " a quantity in the list you loaded — but that list is not yet confirmed against a rule and an edition." };
    }
    return hit
      ? { status: "ok", text: "Matches a standard quantity in the list you loaded." }
      : { status: "miss", text: "Does NOT match any quantity in the list you loaded." };
  }

  /* ---- minimum character height ----------------------------------------------------
     Lookup in the table the operator loaded. Bands are inclusive at both ends; toBase null
     means no upper limit. Where more than one row matches, the BINDING height is the largest.
     Areas (ctx.panelAreaMm2 and panelarea bands) are in hundredths of a mm2 — the caller
     supplies both on the same scale, so a panel measured to a tenth of a mm stays exact.
     statuses: "no-data" (nothing loaded) · "not-in-data" (loaded, no row covers this pack)
               "unconfirmed" (row found, source not confirmed) · "ok" (row found and confirmed)
     There is deliberately no status that means "no minimum applies". */
  function heightFor(data, ctx) {
    var rows = (data && data.heights) || [];
    var src = (data && data.heightsSource) || {};
    if (rows.length === 0) {
      return { status: "no-data", mm: null, thou: null, rows: [], row: null,
        text: "No minimum character height has been loaded into this tool." };
    }
    var matched = rows.filter(function (r) { return rowApplies(r, ctx) && rowCovers(r, ctx); });
    if (matched.length === 0) {
      return { status: "not-in-data", mm: null, thou: null, rows: [], row: null,
        text: "This pack is not covered by any row in the height table you loaded — not in this tool's data." };
    }
    var best = null, bestThou = -1;
    matched.forEach(function (r) {
      var t = parseMinor(r.minHeightMm, 3);
      if (t.error || t.empty) return;
      if (t.minor > bestThou) { bestThou = t.minor; best = r; }
    });
    if (!best) {
      return { status: "not-in-data", mm: null, thou: null, rows: matched, row: null,
        text: "The row that covers this pack has no usable height figure — not in this tool's data." };
    }
    return {
      status: src.confirmed ? "ok" : "unconfirmed",
      mm: formatMinor(bestThou, 3).replace(/0+$/, "").replace(/\.$/, ""),
      thou: bestThou, rows: matched, row: best,
      text: src.confirmed ? "From the height table you loaded and confirmed."
                          : "From the height table you loaded — not yet confirmed against a rule and an edition."
    };
  }

  function rowApplies(r, ctx) { return r.applies === "all" || r.applies === ctx.declId; }

  function rowCovers(r, ctx) {
    var v;
    if (r.basis === "panelarea") v = ctx.panelAreaMm2;
    else if (r.basis === "netqty") { if (r.kind && r.kind !== ctx.kind) return false; v = ctx.netBase; }
    else return false;
    if (v == null) return false;
    var lo = r.fromBase == null ? 0 : r.fromBase;
    if (v < lo) return false;
    if (r.toBase != null && v > r.toBase) return false;
    return true;
  }

  /* ---- character height -> font size ------------------------------------------------
     CSS font-size is the em size, NOT the height of a printed character. A 2 mm font-size
     prints digits about 1.4 mm tall. The cap-height ratio (ink height of a digit divided by
     the font size) is measured from the actual rendered font; this converts a required
     character height into the font size that renders it.
     Returns { mm, error } — never a silent fallback. */
  function fontSizeMmForCapHeight(capMm, capRatio) {
    if (!(capMm > 0)) return { mm: null, error: "Character height must be greater than zero." };
    if (!(capRatio > 0.3 && capRatio < 1.2)) {
      return { mm: null, error: "Measured cap-height ratio " + capRatio + " is outside the plausible range — the font did not measure." };
    }
    return { mm: capMm / capRatio, error: null };
  }

  /* 1 CSS mm = 96/25.4 CSS px. Used for the on-screen preview and checked in the browser test. */
  var PX_PER_MM = 96 / 25.4;
  function mmToPx(mm) { return mm * PX_PER_MM; }
  function pxToMm(px) { return px / PX_PER_MM; }

  /* Declared vs actually rendered character height. tolMm defaults to 0.05 mm. */
  function heightCheck(declaredMm, renderedMm, tolMm) {
    var tol = tolMm == null ? 0.05 : tolMm;
    if (!(declaredMm > 0) || !(renderedMm > 0)) return { ok: false, deltaMm: null, text: "not measured" };
    var d = renderedMm - declaredMm;
    return { ok: Math.abs(d) <= tol, deltaMm: d,
      text: renderedMm.toFixed(2) + " mm rendered against " + declaredMm + " mm declared" };
  }

  /* ---- may this panel be shown as anything but a draft? ------------------------------
     `fields` is one entry per declaration:
       { id, label, required, rule, edition, confirmed, valueText, valueError, height }
     Returns { draft, blockers: [{code, text, items}] }. draft is false only when the list is
     empty — and even then the output is the operator's verified draft, never "compliant". */
  function panelStatus(fields, data) {
    var blockers = [];
    function add(code, text, items) { blockers.push({ code: code, text: text, items: items || [] }); }

    var missing = fields.filter(function (f) { return f.required && !String(f.valueText == null ? "" : f.valueText).trim(); });
    if (missing.length) add("missing-value", "Declarations with nothing entered", labels(missing));

    var bad = fields.filter(function (f) { return f.valueError; });
    if (bad.length) add("value-error", "Entries this tool could not read, or that are incomplete", bad.map(function (f) { return f.label + ": " + f.valueError; }));

    var unconfirmed = fields.filter(function (f) { return !f.confirmed; });
    if (unconfirmed.length) add("rule-unconfirmed", "Declarations whose rule you have not yet recorded and confirmed", labels(unconfirmed));

    var hs = (data && data.heights) || [];
    if (hs.length === 0) add("no-heights", "No minimum character height has been loaded — every character on this panel is drawn at this tool's own draft size, which carries no authority.");
    else if (!(data.heightsSource && data.heightsSource.confirmed)) add("heights-unconfirmed", "The height table you loaded is not yet confirmed against a rule and an edition.");

    var miss = fields.filter(function (f) { return f.height && (f.height.status === "not-in-data"); });
    if (miss.length) add("height-miss", "Declarations with no matching row in the height table you loaded", labels(miss));

    return { draft: blockers.length > 0, blockers: blockers };
    function labels(a) { return a.map(function (f) { return f.label; }); }
  }

  /* The lines drawn on the panel. A declaration that does not apply to this pack (the dot
     answered "not a soap…", a unit sale price that is not required) is not printed and takes no
     panel height, so it can neither appear on the label nor make the panel read as too small. */
  function panelLines(fields) { return fields.filter(function (f) { return !f.notApplicable; }); }

  /* ---- rule 6(11): the reference unit the unit sale price is stated per -------------
     Returns { unitId, notNeeded, text }. notNeeded is true where the unit sale price would
     equal the retail sale price (a pack of exactly 1 kg, 1 l or one piece). */
  function unitPriceReference(kind, netBase) {
    var U = Rules.UNIT_PRICE_RULE;
    if (!U.small[kind] || !(netBase > 0)) return { unitId: null, notNeeded: false, text: "Enter the net quantity first." };
    var t = U.threshold[kind];
    var unitId = (t != null && netBase >= t) ? U.large[kind] : U.small[kind];
    var notNeeded = netBase === Rules.unit(unitId).factor;
    return { unitId: unitId, notNeeded: notNeeded,
      text: notNeeded ? "not needed: it would equal the retail sale price"
        : "per 1 " + Rules.unit(unitId).symbol + " (" + U.rule + ", from " + U.from + ")" };
  }

  /* Is the unit sale price required on this pack? packType: "single" | "combination" | "group". */
  function unitPriceRequired(packType, kind, netBase) {
    if (packType === "combination" || packType === "group") {
      return { required: false, why: "not required on a " + packType + " package" };
    }
    var r = unitPriceReference(kind, netBase);
    if (r.notNeeded) return { required: false, why: r.text };
    return { required: true, why: "" };
  }

  /* The fee you entered, against the rule 27 figures. Never silent, never a verdict. */
  function registrationFeeNote(feePaise) {
    var G = Rules.REGISTRATION;
    var std = "Rule 27 sets ₹ " + formatRupees(G.feePaise) + " (₹ " + formatRupees(G.alterationFeePaise) + " for an alteration).";
    if (feePaise == null) return { differs: false, text: std };
    if (feePaise === G.feePaise || feePaise === G.alterationFeePaise) return { differs: false, text: std };
    return { differs: true, text: "You entered ₹ " + formatRupees(feePaise) + ". " + std + " Check which figure applies to you before you pay." };
  }

  /* The registration pack: the particulars you apply with. */
  function registrationStatus(fee) {
    var b = [];
    if (!String(fee.state || "").trim()) b.push("the State or Union Territory");
    if (!String(fee.authority || "").trim()) b.push("the name of the Controller / authority you apply to");
    if (fee.feePaise == null) b.push("the fee");
    if (!String(fee.rule || "").trim()) b.push("the rule or notification the fee and jurisdiction come from");
    if (!String(fee.edition || "").trim()) b.push("the edition or date of that source");
    if (!fee.confirmed) b.push("your confirmation that you checked them");
    return { draft: b.length > 0, missing: b };
  }

  var api = {
    parseMinor: parseMinor, formatMinor: formatMinor, groupIndian: groupIndian, formatRupees: formatRupees,
    parseQuantity: parseQuantity, formatNetQuantity: formatNetQuantity, parseQuantityList: parseQuantityList,
    unitSalePrice: unitSalePrice, exactQuotientText: exactQuotientText,
    standardQuantityCheck: standardQuantityCheck,
    heightFor: heightFor, rowCovers: rowCovers,
    fontSizeMmForCapHeight: fontSizeMmForCapHeight, mmToPx: mmToPx, pxToMm: pxToMm, PX_PER_MM: PX_PER_MM,
    heightCheck: heightCheck, panelStatus: panelStatus, registrationStatus: registrationStatus,
    unitPriceReference: unitPriceReference, unitPriceRequired: unitPriceRequired,
    registrationFeeNote: registrationFeeNote, panelLines: panelLines
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LmpcPanel = api;
})(typeof self !== "undefined" ? self : this,
   (typeof module === "object" && module.exports) ? require("./rules.js") : (typeof self !== "undefined" ? self : this).LmpcRules);
