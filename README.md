# LMPC packaged-commodity declaration &amp; registration helper

Lay out the **Legal Metrology** declarations a retail pre-pack has to carry — net quantity, retail
sale price inclusive of all taxes, **unit sale price**, packer or importer identity, month and year
of packing, consumer care details — at **real printed character heights**, compute the unit sale
price exactly, and assemble the LMPC registration particulars. Runs entirely in your browser.
Part of the **Open MSME** family of free tools for micro and small businesses in **India and the
Philippines**.

Live tool: <https://sreenivas-sadhu-prabhakara.github.io/lmpc-packaged-commodity-declaration/>

## Read this first

**This tool never says a package is compliant, and nothing it prints is a compliant label.**
Compliance must be verified against the current Rules before anything is printed. That is stated in
the tool, in these docs, and on the face of every panel it draws.

It is built to refuse to guess the figures that decide whether a package passes:

- **It ships no minimum character-height table.** Those heights are prescribed by net quantity and
  by the area of the principal display panel, and an inspector measures them **with a ruler**. A
  remembered height here would print labels that fail a physical measurement and earn exactly the
  penalty this tool exists to avoid. You load the table from your own copy of the Rules.
- **It ships no standard-quantity list.** That is yours to load, marked *check current rules*.
- **Registration is one central rule, rule 27.** You apply to the Director of Legal Metrology
  (Centre) or the Controller of Legal Metrology (State), within 90 days of starting to pack or
  import, with a fee of ₹ 500 (₹ 100 for an alteration). **From 1 June 2026 the registration no
  longer expires**; the holder updates it once a year on the online portal. The tool names the
  rule 27 figures beside the fee you enter and says so when yours differs; it did not find the due
  date of the yearly update, so it states none.
- **With nothing loaded, the panel is an unverified draft.** It is drawn at this tool's own draft
  size, which carries no authority, it is stamped `DRAFT — NOT VERIFIED · NOT A COMPLIANT LABEL`,
  and every line says where its height came from.
- **A pack no loaded row covers is reported as "not in this tool's data"** — never as "no minimum
  applies". There is deliberately no status in the engine that means a minimum does not apply.
- **The panel layout is this tool's own working layout**, not a prescribed one, and it lives in
  exactly one file — `assets/rules.js` — so you can correct it once.
- The list of declarations is likewise **this tool's own working list**. Each one ships with **no**
  rule reference and unconfirmed; you write the rule and the edition you read it in, and tick it.
  An unticked declaration keeps the whole panel a draft.

## What it does

1. **Computes the unit sale price**, exactly. `retail sale price × reference quantity ÷ net
   quantity`, in whole paise, by integer arithmetic — never binary floats — **rounded half up to
   the nearest paisa**, with the un-rounded figure always shown beside it. Which reference unit the
   Rules require is set by **rule 6(11)** (in this form since 1 January 2024): per gram below 1 kg,
   per kilogram above it, per millilitre below 1 litre, per litre above it, per number for goods
   sold by number. Per 100 g or per 100 ml is not one of them. The tool uses that unit unless you
   set another, and a reference you saved earlier that is not the rule 6(11) unit (the old default
   was per 100 g) is named on screen with a one-click *Use the rule 6(11) unit*; until then the
   panel stays a draft. The unit sale price is **not required** on a combination or group package,
   nor where it equals the retail sale price (exactly 1 kg, 1 litre or one piece).
2. **Renders the panel at real physical size.** CSS font size is the em size, not the height of a
   character: a 2 mm font prints digits about 1.4 mm tall. This tool measures the ink height of the
   reference glyphs `H8` in the font actually applied to each line and sizes the type so the
   character height comes out as declared — then reports what it measured back from the size the
   browser applied, and prints a **50 mm calibration bar** so you can check the print scale with a
   ruler before trusting anything else on the sheet.
3. **Tells you when the declarations do not fit.** If the required heights need more panel than you
   have, it says so — that is a finding about the pack, not a drawing error.
4. **Formats and validates the net quantity** you enter, normalising the unit symbol, **without
   rounding it** — the rounding rule for net quantity is a rule, not this tool's to invent.
5. **Checks the pack size** against the standard-quantity list *you* load. With nothing loaded it
   reports *not checked*, never *permitted*.
6. **Assembles the LMPC registration particulars** into a printable cover sheet — State, authority,
   category, fee (held in exact paise), the date of the last yearly online update for an existing
   registration, the source you relied on, and your own list of enclosures. It is a cover sheet,
   not an application. A *validity* saved by an earlier version is kept, named as out of date since
   1 June 2026, no longer printed, and removed only when you press *Remove the saved validity*.
7. **The green or red/brown dot.** For soap, shampoo, toothpaste, other cosmetics and toiletries (green: vegetarian origin; red or brown: non-vegetarian origin), the dot goes at the
   top of the principal display panel (rule 6(4A)(d)). You say whether the pack is one of them; an
   unanswered question keeps the panel a draft.
8. **Export / import.** Everything stays in this browser. Export as JSON to keep a copy or hand a
   verified set to another site. Nothing is ever sent anywhere. A confirmation tick that arrives in
   an imported file is somebody else's check, and the tool says so.

## Who it's for

Packers, manufacturers and importers of any pre-packaged commodity sold by weight, volume or
number — most often small food packers who got the FSSAI label right and were fined on the
metrology declarations, which are a separate set of requirements under a separate Act.

## The rules this rests on

Two enactments are named. The only rule figures stated are the three sourced rows below (registration,
unit-sale-price unit, the dot), all in the SOURCED block of `assets/rules.js`, checked on
22 December 2026. No height, tolerance, standard pack size or penalty is asserted anywhere.

| What | Where it comes from | Shipped in this tool? |
|---|---|---|
| The Act the declarations and registration arise under | **The Legal Metrology Act, 2009** | Named only |
| The Rules that prescribe retail-pack declarations | **The Legal Metrology (Packaged Commodities) Rules, 2011** | Named only |
| Which declarations a retail pack carries | the Rules above | **This tool's own working list** — no rule reference, unconfirmed until you record one |
| Minimum character heights, by net quantity and panel area | the Rules above | **Not shipped.** You load the table; each figure carries the rule and edition you read |
| Standard / specified quantities for a commodity | the Rules above | **Not shipped.** You paste the list; empty reads as *not checked* |
| The reference unit for the unit sale price | **rule 6(11)**, in this form from 1 January 2024 — [Rules as amended to 13 February 2026](https://www.khaitanco.com/sites/default/files/2026-03/Legal%20Metrology%20%28Packaged%20Commodities%29%20Rules%202011.pdf) | **Shipped.** Per g / kg, ml / l, number; not needed where it equals the retail price; not required on combination or group packages |
| Green (vegetarian origin) or red/brown (non-vegetarian origin) dot on soap, shampoo, toothpaste, other cosmetics and toiletries, at the top of the panel | **rule 6(4A)(d)**, Fourth Amendment Rules 2026, G.S.R. 826(E), 21 September 2026 (it replaced rule 6(8); treated as already required) — [note on the amendment](https://teamleaseregtech.com/updates/article/59727/legal-metrology-packaged-commodities-fourth-amendment-rules-2026) | **Shipped** as a declaration you answer |
| The wording that must accompany each figure | the Rules above | **Not shipped.** The tool prints only words you type |
| Registration: Director (Centre) or Controller (State), within 90 days, ₹ 500 (₹ 100 alteration) | **rule 27** — [Rules as amended to 13 February 2026](https://www.khaitanco.com/sites/default/files/2026-03/Legal%20Metrology%20%28Packaged%20Commodities%29%20Rules%202011.pdf) | **Stated**; the fee you enter is compared with it |
| No expiry, yearly online update, from **1 June 2026** | Third Amendment Rules 2026, G.S.R. 418(E), 29 May 2026 — [note on the amendment](https://teamleaseregtech.com/updates/article/56490/legal-metrology-packaged-commodities-third-amendment-rules-2026/) | **Stated**; due date of the yearly update not found — check the portal |
| Unit sale price arithmetic and rounding | arithmetic | **Shipped and tested** — integer paise, half up |
| Character height → font size | font metrics | **Shipped and tested** — measured, not assumed |

## Install and run

No build step, no dependencies, no server needed.

```sh
git clone https://github.com/Sreenivas-Sadhu-Prabhakara/lmpc-packaged-commodity-declaration.git
cd lmpc-packaged-commodity-declaration
open index.html          # or: python3 -m http.server 20618  →  http://127.0.0.1:20618/
```

Tests (Node 18+, no packages to install):

```sh
node --test
```

50 tests cover the exact-decimal parsing (a comma only as a thousands separator), the quantity conversions, the unit-sale-price boundaries
(exact multiple, non-dividing price, pack smaller than the reference unit, the exact half-paisa
boundary, zero quantity, mismatched units), the height-band lookup (inclusive ends, open-ended top
band, largest-binds, wrong commodity kind, empty table), the draft gating, the rule 6(11) unit
either side of 1 kg and 1 litre, the combination / group exemption, the rule 27 fee note, and
guards that the shipped data file is still empty.

### Printing

Print at **100%** with *fit to page* / *shrink to fit* switched **off**. Measure the 50 mm bar on
the paper first. If the bar is not 50 mm, nothing else on the sheet is the size it claims.

## Scope and accuracy — what it does NOT do

- It does **not** state any minimum character height, tolerance, standard pack size or penalty.
  It never will; those are yours to load and verify. The rule 27, rule 6(11) and rule 6(4A)(d)
  figures it does state were read on 22 December 2026 and can change.
- It does **not** check your package against the Rules. It lays out what you typed, at heights you
  loaded, and shows which rule each field rests on and whether you have confirmed it.
- It does **not** make anyone compliant, registered or eligible, and it is not legal advice.
- It is **not** an application: the registration sheet is a cover sheet of particulars you entered.
- It does **not** reproduce any prescribed form or display format. The panel layout is this tool's
  own, and says so on every copy.
- It does **not** verify the wording of a declaration. It prints only words you type.
- It makes **no network calls**. Everything stays in your browser's local storage, which anyone
  with access to this browser profile on this machine can read. Exported files carry no pack or
  packer name in the filename.
- It does **not** sync between devices or browsers. There is no server.

## Related Open MSME tools

The metrology declarations sit beside, not instead of, the food-safety label.

- [FSSAI licence tier &amp; display kit](https://sreenivas-sadhu-prabhakara.github.io/fssai-licence-tier-display-kit/) — which licence tier a food business needs, and the display board.
- [FSSAI annual return (D1/D2) filer](https://sreenivas-sadhu-prabhakara.github.io/fssai-annual-return-d1-d2-filer/) — the annual return a licensee has to file.
- [Apparel care &amp; fibre-content label generator](https://sreenivas-sadhu-prabhakara.github.io/apparel-care-fiber-content-label/) — the same problem from the other side: there, as here, the artifact the tool draws is the thing the regulation prescribes, so both hand the prescribed content back to the operator to load and verify.

## Licence

MIT — see [LICENSE](LICENSE).
