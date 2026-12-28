"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../assets/panel.js");
const R = require("../assets/rules.js");

/* ---------------------------------------------------------------------------------------
   Every height, band and standard quantity in this file is INVENTED FOR THE TESTS. None of
   it is a Legal Metrology figure, and the shipped data file carries none (see the guard
   tests at the bottom). The tests exercise the arithmetic and the lookup, which is all this
   engine is allowed to do.
   --------------------------------------------------------------------------------------- */

const G = (grams) => grams * 1000;              // grams -> milligrams
const ML = (ml) => ml * 1000;                   // millilitres -> microlitres
const RS = (rupees) => rupees * 100;            // whole rupees -> paise

/* ======================= exact parsing ======================= */

test("parseMinor is exact string surgery, not float arithmetic", () => {
  assert.equal(P.parseMinor("1,200.07", 2).minor, 120007);
  assert.equal(P.parseMinor("₹ 12,00,000.07", 2).minor, 120000007);
  assert.equal(P.parseMinor("0.10", 2).minor, 10);
  assert.equal(P.parseMinor("8.07", 2).minor, 807);      // 8.07*100 = 806.9999… in floats
  assert.equal(P.parseMinor("", 2).empty, true);
  assert.equal(P.parseMinor("   ", 2).empty, true);
  assert.match(P.parseMinor("-5", 2).error, /not a number/);
  assert.match(P.parseMinor("abc", 2).error, /not a number/);
  assert.match(P.parseMinor("1.234", 2).error, /more than 2 decimal places/);
  assert.equal(P.parseMinor("1.2", 2).minor, 120);
});

test("formatMinor / Indian grouping round-trip", () => {
  assert.equal(P.formatMinor(120007, 2), "1200.07");
  assert.equal(P.formatMinor(7, 2), "0.07");
  assert.equal(P.formatMinor(0, 2), "0.00");
  assert.equal(P.formatMinor(5, 0), "5");
  assert.equal(P.groupIndian("12300000"), "1,23,00,000");
  assert.equal(P.groupIndian("999"), "999");
  assert.equal(P.groupIndian("1000"), "1,000");
  assert.equal(P.formatRupees(120000007), "12,00,000.07");
});

/* ======================= net quantity ======================= */

test("parseQuantity converts to exact integer base units", () => {
  assert.equal(P.parseQuantity("1.5", "kg").base, 1500000);      // mg
  assert.equal(P.parseQuantity("500", "g").base, 500000);
  assert.equal(P.parseQuantity("0.005", "g").base, 5);           // 5 mg
  assert.equal(P.parseQuantity("250", "mg").base, 250);
  assert.equal(P.parseQuantity("1", "l").base, 1000000);         // microlitres
  assert.equal(P.parseQuantity("330", "ml").base, 330000);
  assert.equal(P.parseQuantity("12", "N").base, 12);
});

test("parseQuantity refuses what it cannot hold exactly", () => {
  assert.match(P.parseQuantity("0.0005", "g").error, /more than 3 decimal places/);
  assert.match(P.parseQuantity("1.5", "N").error, /more than 0 decimal places/);
  assert.match(P.parseQuantity("1.5", "mg").error, /more than 0 decimal places/);
  assert.match(P.parseQuantity("5", "tonne").error, /Unknown unit/);
  assert.equal(P.parseQuantity("", "g").empty, true);
  assert.equal(P.parseQuantity("", "g").error, null);
});

test("formatNetQuantity prints what was entered with the chosen symbol, rounding nothing", () => {
  assert.equal(P.formatNetQuantity("500", "g"), "500 g");
  assert.equal(P.formatNetQuantity("1.5", "kg"), "1.5 kg");
  assert.equal(P.formatNetQuantity("0.500", "kg"), "0.500 kg");   // trailing zeros kept as typed
  assert.equal(P.formatNetQuantity("1,000", "ml"), "1000 ml");
  assert.equal(P.formatNetQuantity("12", "N"), "12 N");
  assert.equal(P.formatNetQuantity("", "g"), "");
});

test("parseQuantityList reads the operator's own list of standard quantities", () => {
  const r = P.parseQuantityList("100, 200; 500\n1000", "g");
  assert.equal(r.error, null);
  assert.deepEqual(r.values, [G(100), G(200), G(500), G(1000)]);
  assert.deepEqual(P.parseQuantityList("", "g").values, []);
  assert.match(P.parseQuantityList("100, zero", "g").error, /not a number/);
  assert.match(P.parseQuantityList("100, 0", "g").error, /greater than zero/);
  assert.deepEqual(P.parseQuantityList("500, 100", "g").values, [G(100), G(500)]); // sorted
});

/* ======================= unit sale price ======================= */

test("unit sale price: pack that is an exact multiple of the reference unit", () => {
  // Rs 100.00 for 500 g, per 100 g.
  const r = P.unitSalePrice(RS(100), G(500), G(100));
  assert.equal(r.error, null);
  assert.equal(r.paise, RS(20));
  assert.equal(r.exact, true);
  assert.equal(r.roundedUp, false);
  assert.equal(P.formatRupees(r.paise), "20.00");
});

test("unit sale price: 1 kg pack priced per 100 g", () => {
  const r = P.unitSalePrice(RS(250), G(1000), G(100));
  assert.equal(r.paise, RS(25));
  assert.equal(r.exact, true);
});

test("unit sale price: a price that does not divide evenly rounds half up and says so", () => {
  // Rs 100.00 for 330 ml, per 100 ml = 3030.3030… paise
  const r = P.unitSalePrice(RS(100), ML(330), ML(100));
  assert.equal(r.paise, 3030);
  assert.equal(r.exact, false);
  assert.equal(r.roundedUp, false);                 // .303 rounds down
  assert.equal(r.exactText, "3030.303030…");
  assert.equal(P.formatRupees(r.paise), "30.30");
});

test("unit sale price: pack smaller than the reference unit costs more per reference unit", () => {
  // Rs 30.00 for a 50 g sachet, per 100 g.
  const r = P.unitSalePrice(RS(30), G(50), G(100));
  assert.equal(r.paise, RS(60));
  assert.equal(r.exact, true);
  assert.ok(r.paise > RS(30), "unit price for a sub-reference pack exceeds the pack price");
});

test("unit sale price: the exact half paisa boundary rounds up, either side of it does not", () => {
  // 200 g pack priced per 1 g: paise/200 per gram.
  assert.equal(P.unitSalePrice(98, G(200), G(1)).paise, 0);    // 0.490
  assert.equal(P.unitSalePrice(99, G(200), G(1)).paise, 0);    // 0.495
  const half = P.unitSalePrice(100, G(200), G(1));
  assert.equal(half.paise, 1);                                  // 0.500 -> half up
  assert.equal(half.roundedUp, true);
  assert.equal(half.exactText, "0.5");
  assert.equal(P.unitSalePrice(101, G(200), G(1)).paise, 1);   // 0.505
  assert.equal(P.unitSalePrice(300, G(200), G(1)).paise, 2);   // 1.500 -> half up
  assert.equal(P.unitSalePrice(299, G(200), G(1)).paise, 1);   // 1.495
});

test("unit sale price: a one-paisa price is never silently lost", () => {
  const r = P.unitSalePrice(1, G(1000), G(1));                 // 0.001 paise per gram
  assert.equal(r.paise, 0);
  assert.equal(r.exact, false);
  assert.equal(r.exactText, "0.001");                          // the real figure is still shown
});

test("unit sale price refuses rather than returning a wrong-looking number", () => {
  assert.match(P.unitSalePrice(RS(10), 0, G(100)).error, /greater than zero/);
  assert.match(P.unitSalePrice(RS(10), G(100), 0).error, /greater than zero/);
  assert.match(P.unitSalePrice(null, G(100), G(100)).error, /retail sale price/);
  assert.match(P.unitSalePrice(RS(10), null, G(100)).error, /net quantity/);
  assert.match(P.unitSalePrice(RS(10), G(100), null).error, /reference quantity/);
  assert.match(P.unitSalePrice(-1, G(100), G(100)).error, /negative/);
  assert.match(P.unitSalePrice(RS(10), G(100), ML(100), "mass", "volume").error, /cannot be divided/);
  assert.equal(P.unitSalePrice(RS(10), G(100), G(100), "mass", "mass").error, null);
});

test("unit sale price holds large packs and prices exactly", () => {
  // Rs 99,99,999.00 for a 25 kg bag, per 100 g = 3999999.6 paise -> half up.
  const r = P.unitSalePrice(RS(9999999), G(25000), G(100));
  assert.equal(r.paise, 4000000);
  assert.equal(r.exact, false);
  assert.equal(r.roundedUp, true);
  assert.equal(r.exactText, "3999999.6");
  assert.equal(P.formatRupees(r.paise), "40,000.00");
});

/* ======================= standard quantity lookup ======================= */

test("an empty standard-quantity list never reads as 'fine'", () => {
  const data = R.emptyData();
  const r = P.standardQuantityCheck(data, "mass", G(500));
  assert.equal(r.status, "no-data");
  assert.match(r.text, /has not been checked/);
});

test("standard quantity: match, miss and wrong-kind are distinct answers", () => {
  const data = R.emptyData();
  data.quantities = [
    { kind: "mass", valueBase: G(100) }, { kind: "mass", valueBase: G(500) }
  ];
  data.quantitiesSource = { rule: "test fixture", edition: "2026", confirmed: true };
  assert.equal(P.standardQuantityCheck(data, "mass", G(500)).status, "ok");
  assert.equal(P.standardQuantityCheck(data, "mass", G(499)).status, "miss");
  assert.equal(P.standardQuantityCheck(data, "volume", ML(500)).status, "not-in-data");
  data.quantitiesSource.confirmed = false;
  assert.equal(P.standardQuantityCheck(data, "mass", G(500)).status, "unconfirmed");
});

/* ======================= minimum character height ======================= */

function heightData(rows, confirmed) {
  const d = R.emptyData();
  d.heights = rows;
  d.heightsSource = { rule: "test fixture", edition: "2026-01-01", confirmed: !!confirmed };
  return d;
}
const row = (o) => Object.assign({ id: "r", applies: "all", basis: "netqty", kind: "mass",
  fromBase: 0, toBase: null, minHeightMm: "1" }, o);

test("with no height table loaded the answer is 'no data', never 'no minimum'", () => {
  const r = P.heightFor(R.emptyData(), { declId: "netqty", kind: "mass", netBase: G(500), panelAreaMm2: 3000 });
  assert.equal(r.status, "no-data");
  assert.equal(r.mm, null);
  assert.doesNotMatch(r.text, /no minimum (applies|required)|not required|exempt|none apply/i);
});

test("a pack outside every loaded band reports 'not in this tool's data'", () => {
  const d = heightData([row({ fromBase: G(1), toBase: G(50), minHeightMm: "1" })], true);
  const r = P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(500) });
  assert.equal(r.status, "not-in-data");
  assert.match(r.text, /not in this tool's data/);
  assert.equal(r.mm, null);
});

test("height bands are inclusive at both ends", () => {
  const d = heightData([row({ fromBase: G(50), toBase: G(200), minHeightMm: "2" })], true);
  const at = (q) => P.heightFor(d, { declId: "netqty", kind: "mass", netBase: q });
  assert.equal(at(G(50) - 1).status, "not-in-data");
  assert.equal(at(G(50)).mm, "2");
  assert.equal(at(G(125)).mm, "2");
  assert.equal(at(G(200)).mm, "2");
  assert.equal(at(G(200) + 1).status, "not-in-data");
});

test("an open-ended top band has no upper limit", () => {
  const d = heightData([row({ fromBase: G(1000), toBase: null, minHeightMm: "4" })], true);
  assert.equal(P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(25000) }).mm, "4");
  assert.equal(P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(999) }).status, "not-in-data");
});

test("where several rows match, the binding height is the largest", () => {
  const d = heightData([
    row({ id: "a", minHeightMm: "1.5" }),
    row({ id: "b", minHeightMm: "3" }),
    row({ id: "c", minHeightMm: "2.25" })
  ], true);
  const r = P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(500) });
  assert.equal(r.mm, "3");
  assert.equal(r.row.id, "b");
  assert.equal(r.rows.length, 3);
});

test("a row aimed at one declaration does not bind the others", () => {
  const d = heightData([row({ id: "nq", applies: "netqty", minHeightMm: "3" })], true);
  assert.equal(P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(500) }).mm, "3");
  assert.equal(P.heightFor(d, { declId: "mrp", kind: "mass", netBase: G(500) }).status, "not-in-data");
});

test("a mass row never answers for a pack sold by volume or by number", () => {
  const d = heightData([row({ kind: "mass" })], true);
  assert.equal(P.heightFor(d, { declId: "netqty", kind: "volume", netBase: ML(500) }).status, "not-in-data");
  assert.equal(P.heightFor(d, { declId: "netqty", kind: "count", netBase: 12 }).status, "not-in-data");
  assert.equal(P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(500) }).status, "ok");
});

test("a panel-area row is matched on panel area, not on quantity", () => {
  const d = heightData([row({ basis: "panelarea", kind: null, fromBase: 100, toBase: 500, minHeightMm: "1" })], true);
  assert.equal(P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(500), panelAreaMm2: 300 }).mm, "1");
  assert.equal(P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(500), panelAreaMm2: 900 }).status, "not-in-data");
  assert.equal(P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(500) }).status, "not-in-data"); // area unknown
});

test("a loaded but unconfirmed height table yields a height marked unconfirmed", () => {
  const d = heightData([row({ minHeightMm: "2" })], false);
  const r = P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(500) });
  assert.equal(r.status, "unconfirmed");
  assert.equal(r.mm, "2");
  assert.match(r.text, /not yet confirmed/);
});

test("a matching row with an unusable height figure is a miss, not a zero", () => {
  const d = heightData([row({ minHeightMm: "" }), row({ id: "x", minHeightMm: "two" })], true);
  const r = P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(500) });
  assert.equal(r.status, "not-in-data");
  assert.equal(r.mm, null);
});

test("fractional millimetre heights survive the lookup exactly", () => {
  const d = heightData([row({ minHeightMm: "1.6" }), row({ id: "y", minHeightMm: "1.55" })], true);
  assert.equal(P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(500) }).mm, "1.6");
  assert.equal(P.heightFor(d, { declId: "netqty", kind: "mass", netBase: G(500) }).thou, 1600);
});

/* ======================= character height -> font size ======================= */

test("font size is derived from the measured cap-height ratio, not assumed equal to it", () => {
  const r = P.fontSizeMmForCapHeight(2, 0.7);
  assert.equal(r.error, null);
  assert.ok(Math.abs(r.mm - 2 / 0.7) < 1e-12);
  assert.ok(r.mm > 2, "font size must exceed the character height it has to render");
});

test("an implausible or missing cap-height ratio is an error, not a silent fallback", () => {
  assert.match(P.fontSizeMmForCapHeight(2, 0).error, /did not measure/);
  assert.match(P.fontSizeMmForCapHeight(2, 1.5).error, /did not measure/);
  assert.match(P.fontSizeMmForCapHeight(2, NaN).error, /did not measure/);
  assert.match(P.fontSizeMmForCapHeight(0, 0.7).error, /greater than zero/);
  assert.equal(P.fontSizeMmForCapHeight(2, 0.7).mm > 0, true);
});

test("CSS millimetres convert at 96/25.4 px per mm", () => {
  assert.ok(Math.abs(P.mmToPx(25.4) - 96) < 1e-9);
  assert.ok(Math.abs(P.pxToMm(96) - 25.4) < 1e-9);
  assert.ok(Math.abs(P.pxToMm(P.mmToPx(3.7)) - 3.7) < 1e-9);
});

test("heightCheck compares declared against actually rendered", () => {
  assert.equal(P.heightCheck(2, 2.0, 0.05).ok, true);
  assert.equal(P.heightCheck(2, 2.04, 0.05).ok, true);
  assert.equal(P.heightCheck(2, 1.90, 0.05).ok, false);
  assert.ok(P.heightCheck(2, 1.4).deltaMm < 0);
  assert.equal(P.heightCheck(2, 0).ok, false);
  assert.equal(P.heightCheck(2, null).text, "not measured");
});

/* ======================= draft gating ======================= */

function field(o) {
  return Object.assign({ id: "x", label: "X", required: true, rule: "r", edition: "e",
    confirmed: true, valueText: "something", valueError: null,
    height: { status: "ok", mm: "2" } }, o);
}

test("with a full, confirmed set and a confirmed height table the panel leaves draft", () => {
  const d = heightData([row({ minHeightMm: "2" })], true);
  const s = P.panelStatus([field({ id: "a" }), field({ id: "b" })], d);
  assert.equal(s.draft, false);
  assert.deepEqual(s.blockers, []);
});

test("nothing loaded blocks the panel as a draft", () => {
  const s = P.panelStatus([field()], R.emptyData());
  assert.equal(s.draft, true);
  assert.ok(s.blockers.some((b) => b.code === "no-heights"));
});

test("each kind of gap is reported as its own blocker, naming the declarations", () => {
  const d = heightData([row({ minHeightMm: "2" })], true);
  const s = P.panelStatus([
    field({ id: "a", label: "Net quantity", valueText: "  " }),
    field({ id: "b", label: "MRP", confirmed: false }),
    field({ id: "c", label: "Packer", valueError: "not a number" }),
    field({ id: "d", label: "Origin", height: { status: "not-in-data" } })
  ], d);
  assert.equal(s.draft, true);
  const by = Object.fromEntries(s.blockers.map((b) => [b.code, b]));
  assert.deepEqual(by["missing-value"].items, ["Net quantity"]);
  assert.deepEqual(by["rule-unconfirmed"].items, ["MRP"]);
  assert.deepEqual(by["value-error"].items, ["Packer: not a number"]);
  assert.deepEqual(by["height-miss"].items, ["Origin"]);
});

test("an unconfirmed height table alone keeps the panel a draft", () => {
  const d = heightData([row({ minHeightMm: "2" })], false);
  const s = P.panelStatus([field()], d);
  assert.equal(s.draft, true);
  assert.ok(s.blockers.some((b) => b.code === "heights-unconfirmed"));
  assert.ok(!s.blockers.some((b) => b.code === "no-heights"));
});

test("an optional declaration left blank does not block", () => {
  const d = heightData([row({ minHeightMm: "2" })], true);
  const s = P.panelStatus([field(), field({ id: "o", required: false, valueText: "" })], d);
  assert.equal(s.draft, false);
});

test("the registration pack lists exactly what is missing", () => {
  const empty = P.registrationStatus(R.emptyData().fee);
  assert.equal(empty.draft, true);
  assert.equal(empty.missing.length, 6);
  const done = P.registrationStatus({ state: "Karnataka", authority: "Controller", address: "x",
    category: "packer", feePaise: RS(1000), lastUpdate: "2026-07-01", rule: "entered by operator",
    edition: "2026-04-01", confirmed: true });
  assert.equal(done.draft, false);
  assert.deepEqual(done.missing, []);
});

/* ======================= guards: the data file ships empty ======================= */

test("the shipped data file carries no height, no standard quantity and no fee", () => {
  const d = R.emptyData();
  assert.deepEqual(d.heights, []);
  assert.deepEqual(d.quantities, []);
  assert.equal(d.heightsSource.confirmed, false);
  assert.equal(d.quantitiesSource.confirmed, false);
  assert.equal(d.fee.feePaise, null);
  assert.equal(d.fee.state, "");
  assert.equal(d.fee.confirmed, false);
});

test("every declaration ships with no rule reference and unconfirmed", () => {
  const decls = R.declarations();
  assert.ok(decls.length >= 6);
  for (const d of decls) {
    assert.equal(d.rule, "", d.id + " must ship with no rule reference");
    assert.equal(d.edition, "", d.id + " must ship with no edition");
    assert.equal(d.confirmed, false, d.id + " must ship unconfirmed");
    assert.ok(d.label && d.label.length > 3);
  }
  // declarations() returns a fresh array each call, so the UI cannot mutate the shipped list.
  R.declarations()[0].confirmed = true;
  assert.equal(R.declarations()[0].confirmed, false);
});

test("the panel layout lives in one place and every declaration reaches the panel", () => {
  const ids = R.declarations().map((d) => d.id);
  for (const id of R.PANEL.order) assert.ok(ids.includes(id), id + " is in PANEL.order but is not a declaration");
  assert.ok(R.PANEL.widthMm > 0 && R.PANEL.heightMm > 0);
  assert.match(R.PANEL.note, /not a prescribed layout/i);
});

test("the two enactments named are the real ones and no rule number is asserted", () => {
  assert.equal(R.ACT, "The Legal Metrology Act, 2009");
  assert.equal(R.RULES, "The Legal Metrology (Packaged Commodities) Rules, 2011");
  const full = require("node:fs").readFileSync(require.resolve("../assets/rules.js"), "utf8");
  // rule citations live only in the SOURCED block, next to the text they were read in
  const src = full.replace(/==== SOURCED[\s\S]*?==== end SOURCED/, "");
  assert.notEqual(src, full, "the SOURCED block markers are missing");
  assert.doesNotMatch(src, /\brules?\s*\d+\s*\(/i);
  assert.doesNotMatch(src, /\bschedule\s+[ivx]+\b/i);
});

/* ======================= law update, 22 December 2026 audit ======================= */

test("rule 6(11): per gram below 1 kg, per kilogram above, not needed at exactly 1 kg", () => {
  assert.equal(P.unitPriceReference("mass", G(999.999)).unitId, "g");
  assert.equal(P.unitPriceReference("mass", 500).unitId, "g");          // 500 mg is still per gram
  const one = P.unitPriceReference("mass", G(1000));
  assert.equal(one.unitId, "kg");
  assert.equal(one.notNeeded, true);
  assert.equal(P.unitPriceReference("mass", G(1000.001)).unitId, "kg");
  assert.equal(P.unitPriceReference("mass", G(1000.001)).notNeeded, false);
  assert.equal(P.unitPriceReference("volume", ML(999)).unitId, "ml");
  assert.equal(P.unitPriceReference("volume", ML(1000)).notNeeded, true);
  assert.equal(P.unitPriceReference("volume", ML(2000)).unitId, "l");
  assert.equal(P.unitPriceReference("count", 6).unitId, "N");
  assert.equal(P.unitPriceReference("count", 1).notNeeded, true);
  assert.equal(P.unitPriceReference("mass", null).unitId, null);
  // per 100 g is never offered
  for (const q of [G(50), G(250), G(999), G(5000)]) {
    assert.ok(["g", "kg"].includes(P.unitPriceReference("mass", q).unitId));
  }
});

test("rule 6(11) unit gives the right figure: 400 g at Rs 125 is Rs 0.31 per g", () => {
  const ref = P.unitPriceReference("mass", G(400));
  const u = P.unitSalePrice(RS(125), G(400), R.unit(ref.unitId).factor, "mass", "mass");
  assert.equal(u.paise, 31);          // 0.3125 rupees -> 31 paise, half up
  assert.equal(u.exact, false);
});

test("unit sale price is not required on combination or group packages", () => {
  assert.equal(P.unitPriceRequired("single", "mass", G(500)).required, true);
  assert.equal(P.unitPriceRequired("combination", "mass", G(500)).required, false);
  assert.equal(P.unitPriceRequired("group", "mass", G(500)).required, false);
  assert.equal(P.unitPriceRequired("single", "mass", G(1000)).required, false);
  // a not-required, blank unit price does not block the panel
  const d = heightData([row({ minHeightMm: "2" })], true);
  const s = P.panelStatus([field(), field({ id: "unitprice", required: false, valueText: "" })], d);
  assert.equal(s.draft, false);
});

test("rule 27 registration: sourced figures, no expiry from 1 June 2026", () => {
  const G27 = R.REGISTRATION;
  assert.equal(G27.feePaise, 50000);
  assert.equal(G27.alterationFeePaise, 10000);
  assert.equal(G27.withinDays, 90);
  assert.equal(G27.noExpiryFrom, "2026-06-01");
  assert.match(G27.noExpirySource, /G\.S\.R\. 418\(E\)/);
  assert.match(G27.feeSource, /^https:\/\//);
  assert.match(G27.noExpiryUrl, /^https:\/\//);
  assert.equal("validity" in R.emptyData().fee, false, "the cover sheet no longer has a validity line");
  assert.equal(R.emptyData().fee.lastUpdate, "");
});

test("a fee that differs from rule 27 is named, never silently accepted", () => {
  assert.equal(P.registrationFeeNote(null).differs, false);
  assert.equal(P.registrationFeeNote(50000).differs, false);
  assert.equal(P.registrationFeeNote(10000).differs, false);
  const n = P.registrationFeeNote(75000);
  assert.equal(n.differs, true);
  assert.match(n.text, /750\.00/);
  assert.match(n.text, /500\.00/);
});

test("the green or red/brown dot is a declaration, first on the panel", () => {
  const dot = R.declarations().find((d) => d.id === "vegdot");
  assert.ok(dot, "vegdot declaration missing");
  assert.equal(dot.kind, "dot");
  assert.equal(R.PANEL.order[0], "vegdot");
  assert.match(R.VEG_DOT.rule, /6\(4A\)\(d\)/);
  assert.match(R.VEG_DOT.source, /G\.S\.R\. 826\(E\)/);
});

/* ======================= review fixes, 29 December 2026 ======================= */

test("a comma is read only as a thousands separator (trap 25)", () => {
  assert.equal(P.parseMinor("1,000", 2).minor, 100000);            // international
  assert.equal(P.parseMinor("1,00,000", 2).minor, 10000000);       // Indian
  assert.equal(P.parseMinor("100,000.50", 2).minor, 10000050);
  assert.match(P.parseMinor("1,5", 3).error, /comma may only separate thousands/);     // decimal comma, not 15
  assert.match(P.parseMinor("1,00,00", 2).error, /comma may only separate thousands/); // misplaced group, not 10000
  assert.match(P.parseMinor("0,750", 3).error, /comma may only separate thousands/);
  assert.match(P.parseQuantity("1,5", "kg").error, /comma/, "a net quantity of 1,5 kg is refused, not read as 15 kg");
});

test("a declaration that does not apply is not drawn on the panel", () => {
  const fields = [
    { id: "vegdot", notApplicable: true, valueText: "" },
    { id: "commodity", notApplicable: false, valueText: "Toor dal" },
    { id: "unitprice", notApplicable: true, valueText: "" },
    { id: "origin", valueText: "" }                                  // blank but applicable: still drawn as a gap
  ];
  assert.deepEqual(P.panelLines(fields).map((f) => f.id), ["commodity", "origin"]);
});

test("the dot names toiletries and what each colour means, as rule 6(4A)(d) does", () => {
  const dot = R.declarations().find((d) => d.id === "vegdot");
  assert.match(dot.label, /toiletries/);
  assert.match(dot.hint, /green dot \(vegetarian origin\)/);
  assert.match(dot.hint, /red or brown dot \(non-vegetarian origin\)/);
  assert.match(dot.hint, /6\(4A\)\(d\)/);
});
