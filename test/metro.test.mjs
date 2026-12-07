/* The Metro book is the depot's own document, not a berthing sheet: a
   worksheet per location, landscape, sixteen columns. Pinned against the
   shape of the operator's own December 2025 workbook. */
import test from "node:test";
import assert from "node:assert/strict";
import { built, norm } from "./helpers/compare.mjs";
import { makePdf, SUMMARY_LINES, DETAIL_LINES } from "./helpers/synth.mjs";

const res = ctx => ctx.GENIUS.build(
  [makePdf(SUMMARY_LINES, ctx.fflate), makePdf(DETAIL_LINES, ctx.fflate)]);

test("the Metro book is a worksheet per location, not per day", async () => {
  const N = built();
  const X = N.SHEETS_XLSX, M = N.SHEETS_METRO;
  const r = await res(N);
  const order = X.bookOrder(r.metroSecs, X.METRO_ORDER, false);
  const sheets = M.sheetsFor(r.metroSecs, r.labels, order);
  assert.ok(sheets.length, "the fixture built some Metro sheets");
  // every worksheet is a location the build actually has entries for
  const secs = new Set();
  for (const day of Object.keys(r.labels))
    for (const [s] of r.metroSecs[day] || []) secs.add(s);
  for (const sh of sheets)
    assert.ok(secs.has(sh.name.replace(/ (AM|PM)$/, "")),
      sh.name + " is one of the build's locations: " + [...secs].join(", "));
  for (const sh of sheets)
    assert.ok(sh.name.length <= 31, "Excel takes 31 characters in a tab name");
});

test("the Metro sheet carries the depot's own columns", async () => {
  const N = built();
  const X = N.SHEETS_XLSX, M = N.SHEETS_METRO;
  const r = await res(N);
  const sheets = M.sheetsFor(r.metroSecs, r.labels,
                             X.bookOrder(r.metroSecs, X.METRO_ORDER, false));
  const sh = sheets[0];
  const at = new Map();
  for (const c of sh.layout.cells) at.set(c.r + "," + c.c, c.v);
  const row = n => Array.from({ length: 16 }, (_, i) => at.get(n + "," + (i + 1)) || "");

  assert.match(row(1)[0], /^SERVICES STARTING /, "the title row: " + row(1)[0]);
  assert.deepEqual(Array.from(row(2)),
    ["TRAIN I.D.", "SIDINGS", "STATION", "DESTINATION", "POS", "DIAG",
     "FORMATION", "ROAD", "COMMENTS", "", "", "S", "R/T", "L/S", "ENDS", "MILES"],
    "the header row, in the workbook's own order and wording — including the\n" +
    "     two unheaded spares a long comment runs into");
  // the two depots call the timing point a SIGNAL, and a terminus has
  // PLATFORMs where a depot has ROADs
  assert.equal(Array.from(M.headings("GROVE PARK"))[2], "SIGNAL");
  assert.equal(Array.from(M.headings("CANNON STREET"))[7], "PLATFORM");
  // Victoria is not a London terminus in this book: its column is ROAD
  assert.equal(Array.from(M.headings("VICTORIA"))[7], "ROAD");
  assert.equal(Array.from(M.headings("TONBRIDGE"))[7], "ROAD");

  // landscape, and as many pages down as the day needs
  assert.equal(sh.layout.opts.landscape, true, "landscape");
  assert.equal(sh.layout.opts.fitToHeight, 0, "runs down as many pages as it needs");
  assert.equal(Array.from(sh.layout.opts.widths).length, 16, "sixteen columns");
});

test("the Metro sheet reads by Position, lowest first", () => {
  const N = built();
  const M = N.SHEETS_METRO;
  /* Not the berthing books' order - those list the units the way they stand
     on the ground, front one first, which on the metro profile is highest
     Position first. Every formation on the operator's own workbook numbers
     its POS column 1, 2, 3 straight down, so the sheet is sorted for it.
     Slade Green's sheet, which has no road headings, so the formation
     starts straight under the column headings. */
  const entry = {
    time: 5 * 60 + 9, time_kind: "ecs", dest: "SEV", headcode: "5S08",
    units: [{ diag: "435", code: "SG", pos: 3, ends: "GP AM", miles: 338 },
            { diag: "203", code: "SG", pos: 1, ends: "SG AM", miles: 338 },
            { diag: "434", code: "SG", pos: 2, ends: "GP PM", miles: 338 }],
  };
  const lay = M.layoutSection("SLADE GREEN AM", [entry], "MON 03/08");
  const at = new Map();
  for (const c of lay.cells) at.set(c.r + "," + c.c, c.v);
  const col = c => [3, 4, 5].map(r => at.get(r + "," + c) || "");
  assert.deepEqual(Array.from(col(5)), ["1", "2", "3"], "POS runs 1, 2, 3 down");
  assert.deepEqual(Array.from(col(6)), ["SG203", "SG434", "SG435"],
    "and the diagrams follow it");
  // the headcode, time and destination are written once, on the top row
  assert.deepEqual(Array.from(col(1)), ["5S08", "", ""], "TRAIN I.D. written once");
  assert.deepEqual(Array.from(col(2)), ["05+09", "", ""], "SIDINGS written once");
  assert.equal(at.get("4,4"), "", "DESTINATION written once");
  // ENDS and MILES belong to each unit, so every row carries its own: a
  // formation can hold one unit that goes back in before the afternoon
  // and one that works on into the evening
  assert.deepEqual(Array.from(col(15)), ["SG AM", "GP PM", "GP AM"], "ENDS on each");
  assert.deepEqual(Array.from(col(16)), ["338", "338", "338"], "MILES on each");
  // S belongs to the formation, so it too is written against every unit
  assert.deepEqual(Array.from(col(12)), ["N", "N", "N"],
    "this formation is not flagged as splitting");
  // and the hand-kept columns are ruled and empty — the two spares among
  // them. ROAD (8) is here too: this entry carries no origin berth, so the
  // tool has no road to write
  for (const c of [3, 8, 9, 10, 11, 13, 14])
    assert.equal(at.get("3," + c), "", "column " + c + " is left for the depot");
});

test("the S column answers Y or N, and a lone unit is asked nothing", () => {
  /* S is the depot's SPLIT column. Its December 2025 workbook writes it on
     every row of a formation — 6 of its 115 pairs and 2 of its 19 threes are
     Y, the rest N — and leaves it EMPTY on all 24 of its single-unit
     departures, which have nothing to split. The tool already works out
     where a formation comes apart; this is the same answer in the depot's
     own two letters. */
  const N = built();
  const M = N.SHEETS_METRO;
  const unit = (diag, pos) => ({ diag, code: "SG", pos, ends: "GP PM", miles: 100 });
  const entry = (time, headcode, flag, units) =>
    ({ time, time_kind: "ecs", dest: "SEV", headcode, flag, units });
  const lay = M.layoutSection("SLADE GREEN AM", [
    entry(5 * 60, "5S01", "SPLITS", [unit("431", 1), unit("432", 2)]),
    entry(6 * 60, "5S02", "SPLITS PM", [unit("440", 1), unit("441", 2)]),
    entry(7 * 60, "5S03", "", [unit("450", 1), unit("451", 2)]),
    entry(8 * 60, "5S04", "", [unit("460", 1)]),
  ], "MON 03/08");
  const at = new Map();
  for (const c of lay.cells) at.set(c.r + "," + c.c, c.v);
  const S = r => at.get(r + ",12");
  assert.deepEqual([S(3), S(4)], ["Y", "Y"],
    "a formation that comes apart today is Y, on both its rows");
  assert.deepEqual([S(5), S(6)], ["Y", "Y"],
    "and one that comes apart after it berths is a Y too — the column asks " +
    "whether it splits, not when");
  assert.deepEqual([S(7), S(8)], ["N", "N"], "one that stays as one is N");
  assert.equal(S(9), "", "a lone unit is left empty, as the workbook leaves it");
});

test("the ROAD column carries the Dn / Up / Shed a working comes off", () => {
  const N = built();
  const M = N.SHEETS_METRO;
  /* The two metro depots stable on named roads, and which one a working
     comes off is the first thing the sheet is read for. The knowledge was
     already in the tool - BERTH_SHEETS carries it, and the berthing books
     print it against the Grove Park headcodes - but the Metro sheet left
     the column blank at both depots. */
  const mk = (sheet, time) => ({
    time: time === undefined ? 6 * 60 : time, time_kind: "ecs", dest: "SEV",
    headcode: "5S08", pub: { sheet },
    units: [{ diag: "203", code: "SG", pos: 1, ends: "GP PM" },
            { diag: "204", code: "SG", pos: 2, ends: "GP PM" }],
  });
  // read off the formation's own two rows, wherever its road's heading
  // puts them on the sheet
  const roadOn = (sec, sheet) => {
    const lay = M.layoutSection(sec, [mk(sheet)], "MON 03/08", "03/08/26");
    const at = new Map();
    for (const c of lay.cells) at.set(c.r + "," + c.c, c.v);
    const top = lay.cells.find(c => c.c === 1 && c.v === "5S08").r;
    return [at.get(top + ",8"), at.get((top + 1) + ",8")];
  };
  assert.deepEqual(Array.from(roadOn("GROVE PARK AM", "GROVE PARK UP C.H.S")),
    ["UPS", ""], "the up carriage holding sidings, written once on the top row");
  assert.equal(Array.from(roadOn("GROVE PARK AM", "GROVE PARK DOWN CHS"))[0], "DOWNS");
  assert.equal(Array.from(roadOn("GROVE PARK AM", "GROVE PARK C.S.D"))[0], "SHED");
  assert.equal(Array.from(roadOn("GROVE PARK PM", "GROVE PARK UP HEADSHUNT"))[0], "UPS");
  // the depot's own words for the two extensions, off its Dartford sheet
  assert.equal(Array.from(roadOn("GROVE PARK AM", "GROVE PARK DPT CTRY ED EXT"))[0], "C/END");
  assert.equal(Array.from(roadOn("GROVE PARK PM", "GROVE PARK DPT LNDN ED EXT"))[0], "L/END");
  /* Slade Green had nothing at all: only its up sidings were in any table,
     and that one under a siding NOTE rather than a road. */
  assert.equal(Array.from(roadOn("SLADE GREEN AM", "SLADE GREEN UP C.H.S"))[0], "UPS");
  assert.equal(Array.from(roadOn("SLADE GREEN AM", "SLADE GREEN T&R.S.M.D"))[0], "SHED");
  assert.equal(Array.from(roadOn("SLADE GREEN PM", "SLADE GREEN DPT EAST HSHNT"))[0], "SHED");
  // a platform departure is not off a road, and neither is anywhere else
  assert.equal(Array.from(roadOn("GROVE PARK AM", "GROVE PARK"))[0], "");
  assert.equal(Array.from(roadOn("DARTFORD", "DARTFORD SIDINGS"))[0], "");
});

test("Grove Park's sheets are in parts, a road to each: SHED, UPS, DOWNS, then the ends", () => {
  /* The depot works its shed, its up sidings and its down sidings as three
     jobs, and one list in time order had each of them picking its own trains
     out of everybody's. Each AM and PM sheet is now in parts - SHED, UPS,
     DOWNS - in time order inside each; the two extensions are a part of
     their own after them, and a departure off no road (the platform) goes
     last under OTHER rather than looking as if it came off the down
     sidings above it. */
  const N = built();
  const M = N.SHEETS_METRO;
  const mk = (hc, time, sheet, n) => ({
    time, time_kind: "ecs", dest: "SEV", headcode: hc, pub: { sheet },
    units: Array.from({ length: n || 1 },
                      (_, i) => ({ diag: hc.slice(1), code: "SG", pos: i + 1 })),
  });
  const lay = M.layoutSection("GROVE PARK AM", [
    mk("5D01", 5 * 60 + 10, "GROVE PARK DOWN CHS", 2),
    mk("5U01", 5 * 60 + 20, "GROVE PARK UP C.H.S"),
    mk("5S01", 5 * 60 + 30, "GROVE PARK C.S.D"),
    mk("5C01", 5 * 60 + 40, "GROVE PARK DPT CTRY ED EXT"),
    mk("5U02", 5 * 60 + 50, "GROVE PARK UP HEADSHUNT"),
    mk("5S02", 6 * 60, "GROVE PARK C.S.D"),
    mk("5P01", 6 * 60 + 5, "GROVE PARK"),
    mk("5L01", 6 * 60 + 10, "GROVE PARK DPT LNDN ED EXT"),
    mk("5D02", 6 * 60 + 15, "GROVE PARK DOWN CHS"),
  ], "MON 03/08", "03/08/26");
  const at = new Map();
  for (const c of lay.cells) at.set(c.r + "," + c.c, c.v);
  const col1 = [];
  for (let r = 3; at.has(r + ",1"); r++) col1.push(at.get(r + ",1"));
  assert.deepEqual(col1,
    ["SHED", "5S01", "5S02",
     "UPS", "5U01", "5U02",
     "DOWNS", "5D01", "", "5D02",
     "C/END & L/END", "5C01", "5L01",
     "OTHER", "5P01"],
    "the shed, the up sidings, the down sidings, the extensions, then the rest");
  // each heading is a band across the whole sheet
  const merges = Array.from(lay.merges);
  for (const r of [3, 6, 9, 13, 16])
    assert.ok(merges.includes("A" + r + ":P" + r), "row " + r + " spans the sheet");
  // and goes over a page break with its part's first formation, never
  // left on its own at the foot of a page
  assert.deepEqual(Array.from(lay.opts.blockRows), [3, 5, 6, 8, 9, 12, 13, 15, 16]);
  // the ROAD column still says which road, the extensions' part included
  assert.equal(at.get("14,8"), "C/END");
  assert.equal(at.get("15,8"), "L/END");

  // a part is headed by the roads it holds
  const only = M.layoutSection("GROVE PARK PM",
    [mk("5C02", 17 * 60, "GROVE PARK DPT CTRY ED EXT")], "MON 03/08");
  assert.equal(only.cells.find(c => c.r === 3 && c.c === 1).v, "C/END");
  // the prints' names for the roads are the same roads
  const prints = M.layoutSection("GROVE PARK AM",
    [mk("5U03", 6 * 60, "Gvpuphs"), mk("5S03", 6 * 60 + 30, "G Pk Dep")], "MON 03/08");
  assert.deepEqual(
    [3, 4, 5, 6].map(r => (prints.cells.find(c => c.r === r && c.c === 1) || {}).v),
    ["SHED", "5S03", "UPS", "5U03"]);

  // Slade Green is not asked for it, and stays one list in time order
  const sg = M.layoutSection("SLADE GREEN AM", [
    mk("5S04", 6 * 60, "SLADE GREEN T&R.S.M.D"),
    mk("5U04", 5 * 60, "SLADE GREEN UP C.H.S")], "MON 03/08");
  assert.deepEqual(
    [3, 4].map(r => sg.cells.find(c => c.r === r && c.c === 1).v), ["5U04", "5S04"]);
});

test("the AM and PM sheets split where the depot's own workbook splits them", () => {
  const N = built();
  const M = N.SHEETS_METRO;
  /* The split was PM_BREAK (20:00), which is not a morning and an
     afternoon: the AM sheet carried the whole PM peak and the PM sheet held
     only what left after eight in the evening. The boundary is read off the
     depot's May 2026 workbook — its AM sheets end 07+10 and 07+23, its PM
     sheets open 10+40 and 13+12 — so ten o'clock, not the berthing books'
     14:00, which would put Grove Park's own 13+12 back on the AM sheet. */
  const mk = time => ({ time, time_kind: "ecs", dest: "SEV", headcode: "5S08",
                        pub: { sheet: "GROVE PARK UP C.H.S" },
                        units: [{ diag: "203", code: "SG", pos: 1 }] });
  const times = { "06:00": 6 * 60, "09:30": 9 * 60 + 30, "13:12": 13 * 60 + 12,
                  "17:00": 17 * 60, "18:45": 18 * 60 + 45,
                  "21:10": 21 * 60 + 10, "00:30": 24 * 60 + 30 };
  const on = {};
  for (const [label, t] of Object.entries(times)) {
    const secs = { M: new Map([["GROVE PARK", [mk(t)]]]) };
    const sheets = M.sheetsFor(secs, { M: "MON 03/08" }, ["GROVE PARK"]);
    on[label] = Array.from(sheets)[0].name;
  }
  assert.equal(on["06:00"], "GROVE PARK AM");
  assert.equal(on["09:30"], "GROVE PARK AM", "the last of the morning is still AM");
  assert.equal(on["13:12"], "GROVE PARK PM",
    "the workbook's own first PM departure is on the PM sheet");
  assert.equal(on["17:00"], "GROVE PARK PM", "the PM peak is PM, not AM");
  assert.equal(on["18:45"], "GROVE PARK PM", "and so is the rest of the peak");
  assert.equal(on["21:10"], "GROVE PARK PM");
  assert.equal(on["00:30"], "GROVE PARK PM", "the back of last night's work");
  const at = t => {
    const secs = { M: new Map([["SLADE GREEN", [mk(t)]]]) };
    return Array.from(M.sheetsFor(secs, { M: "MON 03/08" }, ["SLADE GREEN"]))[0].name;
  };
  assert.equal(at(10 * 60 - 1), "SLADE GREEN AM", "the last minute of the morning");
  assert.equal(at(10 * 60), "SLADE GREEN PM", "and the first of the afternoon");
  assert.equal(at(10 * 60 + 40), "SLADE GREEN PM",
    "the workbook's own earliest PM departure, 10+40");
  // everywhere else is still one sheet, whatever the time
  const dart = { M: new Map([["DARTFORD", [mk(6 * 60), mk(21 * 60)]]]) };
  const ds = M.sheetsFor(dart, { M: "MON 03/08" }, ["DARTFORD"]);
  assert.deepEqual(Array.from(ds).map(s => s.name), ["DARTFORD"]);
});

test("MILES is the diagram's own total, not the running one added up", async () => {
  const N = built();
  /* The export carries the figure already running - 0.10, 6.72, 10.31 down
     the diagram, with the leg's own mileage in the next column - so the
     total is the last of them. Adding them up gave one Metro diagram 5,445
     miles for a day's work. */
  const { geniusSummaryCsv, geniusDetailCsv } = await import("./helpers/synth.mjs");
  const r = await N.GENIUS.build([geniusSummaryCsv(), geniusDetailCsv()]);
  const miles = [];
  for (const day of Object.keys(r.labels))
    for (const m of [r.secsByDay[day], r.metroSecs[day], r.hsSecs[day]]) {
      if (!m) continue;
      for (const [, list] of m)
        for (const e of list)
          for (const u of e.units) if (u.miles != null) miles.push(u.miles);
    }
  assert.ok(miles.length, "the CSV export carries a Miles column to read");
  const worst = Math.max(...miles);
  assert.ok(worst < 2000, "a day's diagram does not run thousands of miles: " + worst);
});

test("every Metro sheet ends with the dated, name and signature block", () => {
  const N = built();
  const M = N.SHEETS_METRO;
  const entry = { time: 5 * 60 + 56, time_kind: "ecs", dest: "VIC", headcode: "5B80",
                  units: [{ diag: "401", code: "SG", pos: 1, ends: "VIC PM", miles: 306 }] };
  const lay = M.layoutSection("BELLINGHAM", [entry], "MON 18/05", "18/05/26");
  const at = new Map();
  for (const c of lay.cells) at.set(c.r + "," + c.c, c.v);
  // a blank row after the work, then the block the real sheets carry
  assert.equal(at.get("4,1"), undefined, "a blank row under the last entry");
  assert.equal(at.get("5,1"), "DATED 18.05.26", "the issue date, as the sheets write it");
  assert.equal(at.get("5,5"), "NAME");
  assert.equal(at.get("5,11"), "SIGNATURE");
  assert.match(at.get("6,1"), /^PLEASE E-MAIL SHEETS TO /, "and where it goes back to");
});

test("a column is never narrower than what is in it", () => {
  const N = built();
  const M = N.SHEETS_METRO;
  /* Measured on a canvas against Excel's own width unit: in capitals, the
     body's bold Arial 11 runs about 1.40 to the character, so "CANNON
     STREET" wants 18.2 where the real workbook's DESTINATION column is 17.9.
     That last third of a character is the clipping that was reported. */
  const mk = dest => ({ time: 6 * 60, time_kind: "ecs", dest, headcode: "5A01",
                        units: [{ diag: "401", code: "SG", pos: 1, ends: "GP PM" }] });
  const wide = M.layoutSection("DARTFORD", [mk("CST")], "MON 03/08", "03/08/26");
  const dCol = Array.from(wide.opts.widths)[3];
  const at = new Map();
  for (const c of wide.cells) at.set(c.r + "," + c.c, c.v);
  assert.equal(at.get("3,4"), "CANNON STREET", "the destination in full");
  assert.ok(dCol >= 18.2, "wide enough for it: " + dCol);
  // and a short one is left at the workbook's own width, not shrunk
  const narrow = M.layoutSection("DARTFORD", [mk("VIC")], "MON 03/08", "03/08/26");
  assert.equal(Array.from(narrow.opts.widths)[3], Array.from(M.WIDTHS)[3],
    "a short destination leaves the column at the house width");
  assert.deepEqual(Array.from(M.fitWidths([])), Array.from(M.WIDTHS),
    "and an empty sheet is the house widths exactly");
});
