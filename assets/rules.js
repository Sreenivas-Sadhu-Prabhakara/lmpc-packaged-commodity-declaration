/* lmpc-packaged-commodity-declaration — THE DATA FILE.
 *
 * Everything in this file is either (a) the name of a real enactment, or (b) EMPTY and yours to fill.
 *
 * Two real enactments are named here and nowhere else:
 *   - The Legal Metrology Act, 2009
 *   - The Legal Metrology (Packaged Commodities) Rules, 2011
 * The only rule figures this tool states are in the SOURCED block below, each with the text it was
 * read in and the date it applies from (checked 22 December 2026): registration, the reference
 * unit for the unit sale price, and the green or red/brown dot. No minimum
 * character height, tolerance, standard pack size or penalty figure is stated anywhere in this
 * tool. Those are the figures an inspector measures and charges against, they have been amended,
 * and a confident wrong one here would print labels that fail a ruler. So:
 *
 *   DATA.heights    = []   minimum character heights  — YOU load them from your copy of the Rules
 *   DATA.quantities = []   standard / specified quantities — YOU load them
 *   DATA.fee        = {}   the registration particulars you apply with — YOU enter them
 *
 * With nothing loaded the builder renders the panel only as an UNVERIFIED DRAFT. It never reports
 * "no minimum applies" — a quantity outside the rows you loaded is reported as
 * "not in this tool's data".
 *
 * PANEL is this tool's OWN working layout of the principal display panel. It is NOT a prescribed
 * layout and this tool does not claim it is. It lives here, in exactly one place, so that when you
 * check it against the current Rules you can correct it once.
 *
 * Loaded as a browser global (window.LmpcRules) and as a CommonJS module for node --test.
 */
(function (root) {
  "use strict";

  var ACT = "The Legal Metrology Act, 2009";
  var RULES = "The Legal Metrology (Packaged Commodities) Rules, 2011";

  /* ---- units -----------------------------------------------------------------------
     Base units are integers so quantity arithmetic is exact: mass in milligrams, volume in
     microlitres, number in pieces. `factor` converts one of the entered unit into base units.
     The symbols are the ordinary SI/metric symbols. Whether a given symbol, its case, or a
     spelled-out word is the form the Rules prescribe on a package is for you to check. */
  var UNITS = [
    { id: "g",  symbol: "g",  name: "gram",       kind: "mass",   factor: 1000,    dp: 3 },
    { id: "kg", symbol: "kg", name: "kilogram",   kind: "mass",   factor: 1000000, dp: 3 },
    { id: "mg", symbol: "mg", name: "milligram",  kind: "mass",   factor: 1,       dp: 0 },
    { id: "ml", symbol: "ml", name: "millilitre", kind: "volume", factor: 1000,    dp: 3 },
    { id: "l",  symbol: "l",  name: "litre",      kind: "volume", factor: 1000000, dp: 3 },
    { id: "N",  symbol: "N",  name: "number",     kind: "count",  factor: 1,       dp: 0 }
  ];
  var KIND_BASE = { mass: "mg", volume: "µl", count: "pieces" };

  /* ---- the declarations ------------------------------------------------------------
     THIS TOOL'S OWN WORKING LIST of the declarations a retail pre-packaged commodity carries,
     taken from the subject matter of the Rules named above. It is a starting list, not the
     prescribed list, and no rule reference is filled in: `rule` is blank and `confirmed` is
     false for every one of them. You write the rule each declaration rests on, from your own
     copy of the Rules, and tick it. Until a declaration is confirmed the panel stays a draft.

     If the Rules require a declaration that is not listed here, add it to this array — the UI
     renders whatever this list contains, in this order. */
  function declarations() {
    return [
      { id: "packer", label: "Name and complete address of the manufacturer, packer or importer",
        kind: "text", lines: 4, required: true,
        hint: "Whose name and which address must appear, and for whom, is set by the Rules — check it." },
      { id: "commodity", label: "Common or generic name of the commodity",
        kind: "text", lines: 2, required: true,
        hint: "The ordinary name of what is inside, not the brand name." },
      { id: "netqty", label: "Net quantity",
        kind: "netqty", required: true,
        hint: "In the standard unit for the commodity, by weight, volume or number." },
      { id: "packdate", label: "Month and year of pre-packing",
        kind: "text", lines: 1, required: true,
        hint: "Which date a package must carry — packing, manufacture, import or expiry — is set by the Rules." },
      { id: "mrp", label: "Retail sale price, inclusive of all taxes",
        kind: "money", required: true,
        hint: "The exact wording of the price declaration is prescribed — check it and set it below." },
      { id: "unitprice", label: "Unit sale price",
        kind: "derived", required: true,
        hint: "Computed by this tool from the retail sale price and the net quantity, per the reference unit the Rules set (see section 2). Not required on a combination or group package, nor where it equals the retail sale price (a pack of exactly 1 kg, 1 l or one piece)." },
      { id: "consumercare", label: "Consumer care details — name, address, telephone or e-mail for complaints",
        kind: "text", lines: 3, required: true,
        hint: "Who a consumer contacts about the package." },
      { id: "vegdot", label: "Green or red/brown dot — soap, shampoo, toothpaste, cosmetics, toiletries",
        kind: "dot", required: false,
        hint: "Soap, shampoo, toothpaste, other cosmetics and toiletries carry a green dot (vegetarian origin) or a red or brown dot (non-vegetarian origin) at the top of the principal display panel (" + VEG_DOT.rule + ", " + VEG_DOT.source + "). Say whether this pack is one of them." },
      { id: "origin", label: "Country of origin",
        kind: "text", lines: 1, required: false,
        hint: "Required for imported packages. Leave blank if it does not apply to this pack." }
    ].map(function (d) {
      d.rule = "";          // e.g. the rule / sub-rule you read it in — YOU fill this
      d.edition = "";       // which edition / amendment of the Rules you read
      d.confirmed = false;  // ticked only once rule + edition are recorded
      return d;
    });
  }

  /* ---- the panel layout — THIS TOOL'S OWN, in exactly one place ----------------------
     Sizes are millimetres of printed output. `order` is the print order of the declaration
     ids above; a declaration not listed here is still printed, after these, so adding one to
     `declarations()` cannot silently drop it off the panel. */
  var PANEL = {
    note: "This tool's own working layout. Not a prescribed layout. Check it against the Rules before printing.",
    widthMm: 70,
    heightMm: 100,
    paddingMm: 4,
    gapMm: 2,
    ruleBarMm: 50,            // printed calibration bar: measure it to confirm the print scale
    order: ["vegdot", "commodity", "packer", "netqty", "mrp", "unitprice", "packdate", "consumercare", "origin"],
    /* Fallback character height, in mm, used ONLY to draw a draft you can look at before you
       have loaded any height rows. It is this tool's own drawing size and carries no authority;
       any declaration drawn at it is reported as "height not in this tool's data". */
    draftHeightMm: "1.5"
  };

  /* ---- operator data — ships empty --------------------------------------------------
     heights[]: one row per band of a minimum-character-height table in YOUR copy of the Rules.
       { id, applies: "all" | <declaration id>,
         basis: "netqty" | "panelarea",
         kind: "mass" | "volume" | "count" | null,   (netqty rows only)
         fromBase, toBase,   inclusive band in base units (mg / microlitre / pieces),
                             or in HUNDREDTHS of a mm2 for a panelarea row (so a panel measured
                             to a tenth of a millimetre stays an exact integer);
                             toBase null = no upper limit,
         minHeightMm: "2.0"  decimal string, parsed exactly,
         rule, edition, confirmed }
     quantities[]: { kind, valueBase } standard / specified quantities, with one shared source.
     fee: the registration particulars you apply with (rule 27 figures are in SOURCED below). */
  function emptyData() {
    return {
      heights: [],
      heightsSource: { rule: "", edition: "", confirmed: false },
      quantities: [],
      quantitiesSource: { rule: "", edition: "", confirmed: false },
      fee: { state: "", authority: "", address: "", category: "", feePaise: null,
             lastUpdate: "", rule: "", edition: "", confirmed: false }
    };
  }

  /* ==== SOURCED — read in the texts named, checked 22 December 2026 ======================
     Rules text as amended to 13 February 2026 (Khaitan & Co copy of the consolidated Rules):
     https://www.khaitanco.com/sites/default/files/2026-03/Legal%20Metrology%20%28Packaged%20Commodities%29%20Rules%202011.pdf */
  var RULES_TEXT_URL = "https://www.khaitanco.com/sites/default/files/2026-03/Legal%20Metrology%20%28Packaged%20Commodities%29%20Rules%202011.pdf";

  /* Rule 27: registration of manufacturers, packers and importers. One central rule; the
     application goes to the Director (Centre) or the Controller (State). From 1 June 2026 (Third
     Amendment Rules, G.S.R. 418(E) of 29 May 2026) the certificate stays valid until cancelled,
     with no renewal, and the holder updates it once a year online.
     The due date of that yearly update was not found — this tool states none. */
  var REGISTRATION = {
    rule: "rule 27",
    applyTo: "the Director of Legal Metrology (Centre) or the Controller of Legal Metrology (State)",
    withinDays: 90,
    feePaise: 50000,            // Rs 500
    alterationFeePaise: 10000,  // Rs 100
    feeSource: RULES_TEXT_URL,
    noExpiryFrom: "2026-06-01",
    noExpirySource: "Legal Metrology (Packaged Commodities) Third Amendment Rules, 2026 — G.S.R. 418(E), 29 May 2026",
    noExpiryUrl: "https://teamleaseregtech.com/updates/article/56490/legal-metrology-packaged-commodities-third-amendment-rules-2026/"
  };

  /* Rule 6(11) in force in this form from 1 January 2024: the unit sale price is per gram below
     1 kg and per kilogram above it, per millilitre below 1 l and per litre above it, per number
     for goods sold by number. Not needed where it equals the retail sale price. Per 100 g or
     per 100 ml is not one of the units. */
  var UNIT_PRICE_RULE = {
    rule: "rule 6(11)", from: "2024-01-01", source: RULES_TEXT_URL,
    small: { mass: "g", volume: "ml", count: "N" },
    large: { mass: "kg", volume: "l", count: "N" },
    threshold: { mass: 1000000, volume: 1000000, count: null }   // base units: 1 kg, 1 l
  };

  /* Rule 6(4A)(d), inserted by the Fourth Amendment Rules, 2026 (G.S.R. 826(E), 21 September
     2026), which removed rule 6(8) at the same time: treated as already required, no start date. */
  var VEG_DOT = {
    rule: "rule 6(4A)(d)", place: "at the top of the principal display panel",
    source: "Legal Metrology (Packaged Commodities) Fourth Amendment Rules, 2026 — G.S.R. 826(E), 21 September 2026",
    url: "https://teamleaseregtech.com/updates/article/59727/legal-metrology-packaged-commodities-fourth-amendment-rules-2026"
  };
  /* ==== end SOURCED ======================================================================= */

  var api = {
    ACT: ACT, RULES: RULES, UNITS: UNITS, KIND_BASE: KIND_BASE,
    PANEL: PANEL, declarations: declarations, emptyData: emptyData,
    REGISTRATION: REGISTRATION, UNIT_PRICE_RULE: UNIT_PRICE_RULE, VEG_DOT: VEG_DOT,
    unit: function (id) { for (var i = 0; i < UNITS.length; i++) if (UNITS[i].id === id) return UNITS[i]; return null; }
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LmpcRules = api;
})(typeof self !== "undefined" ? self : this);
