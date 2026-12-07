/* The shortages and variations road: the ported engine, and the plumbing
   that was changed on the way in (one PDF reader, and a Diagram Detail that
   can arrive as the CSV export as well as the PDF). */
import test from "node:test";
import assert from "node:assert/strict";
import { built, norm } from "./helpers/compare.mjs";
import { OPERATING_LINES, SHORTAGE_DETAIL_LINES, SHORTAGE_DETAIL_CSV,
         SHORTAGE_OPERATING_CSV, SHORTAGE_SUMMARY_LINES,
         SHORTAGE_SUMMARY_CSV, MIDNIGHT_OPERATING_LINES,
         MIDNIGHT_DETAIL_LINES } from "./helpers/shortage-synth.mjs";

const S = () => built().SHEETS_SHORTAGE;
const txt = lines => lines.join("\n");

test("a 3-car in the formation but the wrong place is a swap, not a length", () => {
  const res = S().run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES));
  const lines = res.text.split("\n").filter(Boolean);
  /* RM301 planned a 3-car and got a 4-car; RM901, on the same working, got
     the 3-car. Every car is there and the train is the right length - only
     the order is wrong - so it must NOT read as 4.375 V 3.375 against one
     and 3.375 V 4.375 against the other. */
  assert.match(lines[0],
    /^3 CAR WRONG END \(RM301\/RM901\) ENDS 2R02 05 22 AFK - DVP \(ARR 05 51\)$/,
    "the swap, as one line naming both: " + lines[0]);
  assert.ok(!/375 V 3\.375 \(RM301\)|375 V 4\.375 \(RM901\)/.test(res.text),
    "and neither half reads as a length difference: " + res.text);
  /* A swap says nothing about the services it runs on, because it does not
     change what turns up: the train is the length it was planned. */
  assert.ok(!/FOLLOWING[^\n]*2R02/.test(res.text),
    "nothing to trace through - the train is the right length");
});

test("a 3-car with nothing swapped back is still a length difference", () => {
  /* RM903 has the 3-car and no 4-car went the other way, so that train
     really is a car short. The swap rule must not swallow it. */
  const res = S().run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES));
  assert.match(res.text, /^3\.375 V 4\.375 \(RM903\) ENDS 2W14 06 36 RAM - CHX/m,
    "the real shortfall keeps its length label: " + res.text);
  assert.match(res.text, /FOLLOWING 3 V 4: 2W14 06 36 RAM - CHX/,
    "and what it leaves short is traced through");
});

test("the swap is read off the working, not the diagram’s last allocation", () => {
  /* The trap that hid this one. RM901 carries the 3-car on the morning
     working with RM301 and a 4-car from the afternoon; a check that looks
     only at a diagram’s effective (last) allocation never sees the 3-car at
     all, and the pair came out as two length differences against the depot.
     Its afternoon unit is a separate mismatch and still has its own line. */
  const res = S().run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES));
  assert.match(res.text, /3 CAR WRONG END \(RM301\/RM901\)/, "the morning swap is found");
  assert.match(res.text, /^375 V 375\/9 \(RM901\) ENDS 5F85 15\+49 DVP - CST/m,
    "and the afternoon unit is still reported on its own: " + res.text);
  assert.match(res.text, /^375\/9 V 375 \(RM002\)/m, "and the lower section still reads");
});

test("in the middle of a formation it is INTER VICE END, and that needs the Summary", async () => {
  const { SHORTAGE_SUMMARY_LINES } = await import("./helpers/shortage-synth.mjs");
  const s = S();
  /* RM302 planned a 3-car and got a 4-car; RM905, in the same formation of
     three, got the 3-car - and it stands at Position 2 of 3, so the 3-car is
     in the MIDDLE. That is the depot’s INTER VICE END, not WRONG END, and
     nothing but the Summary’s POS column can tell the two apart. */
  const withSum = s.run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES),
                        txt(SHORTAGE_SUMMARY_LINES));
  assert.equal(withSum.positions, true, "the Summary was read");
  assert.match(withSum.text, /^3 CAR INTER VICE END \(RM302\/RM905\) ENDS 2X01 07 10 RAM - CHX/m,
    "the middle case: " + withSum.text);
  /* The two-unit swap does not need it and must read the same either way. */
  assert.match(withSum.text, /3 CAR WRONG END \(RM301\/RM901\)/,
    "and a pair is still WRONG END, Summary or no Summary");
  assert.ok(!withSum.reviews.some(r => /formation of 3/.test(r)),
    "nothing left for review: " + withSum.reviews.join(" | "));
});

test("without the Summary the middle case is named, not guessed at", () => {
  /* The house rule: what cannot be resolved safely goes on the Review list.
     A formation of three with no POS column could be either label, so it
     stays a length difference and the review says what to drop in. */
  const res = S().run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES));
  assert.equal(res.positions, false, "no Summary was given");
  assert.ok(!/INTER VICE END/.test(res.text), "no label was guessed");
  const note = res.reviews.find(r => /RM302\/RM905/.test(r));
  assert.ok(note, "the pair is named: " + res.reviews.join(" | "));
  assert.match(note, /POS/, "and what would settle it is named too: " + note);
});

test("the Diagram Detail can be the CSV export or the PDF", () => {
  const s = S();
  const fromPdf = s.run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES));
  const fromCsv = s.run(txt(OPERATING_LINES), SHORTAGE_DETAIL_CSV);
  /* The prototype could only read the PDF. Both roads have to land on the
     same list, or the tab would answer differently depending on which
     export somebody happened to have. */
  assert.equal(fromCsv.text, fromPdf.text, "same list either way");
  assert.equal(fromCsv.detailDiagrams, fromPdf.detailDiagrams, "same diagrams");
});

test("a report it cannot use is named, not silently ignored", () => {
  const s = S();
  assert.equal(s.sniff(txt(OPERATING_LINES)), "op");
  assert.equal(s.sniff(txt(SHORTAGE_DETAIL_LINES)), "det");
  assert.equal(s.sniff(SHORTAGE_DETAIL_CSV), "det");
  assert.equal(s.sniff("GENIUS  DIAGRAM SUMMARY REPORT\nDiagram Summary for: 03/08/26"),
    "sum", "the weekday Summary is recognised so the panel can redirect it");
  assert.equal(s.sniff("nothing to do with any of this"), null);
});

test("a print time outside the windows says so rather than guessing", () => {
  /* The windows the depot supplied cover a report run between one and eight
     in the morning, and one run between eight and six. There is no rule yet
     for one run later than that, and a shortage list that quietly dropped
     every Not Allocated line would be worse than one that says why. */
  const late = OPERATING_LINES.map(l => l.replace("Time:  05:30", "Time:  20:25"));
  const res = S().run(txt(late), txt(SHORTAGE_DETAIL_LINES));
  assert.ok(res.reviews.some(r => /18:00/.test(r)),
    "the gap is on the review list: " + res.reviews.join(" | "));
});

test("the place codes are the roads, not the berthing books' stations", () => {
  /* A berthing sheet names the station a unit is put away at; a discrepancy
     is worked off a ROAD, so this list names the road. The two tables are
     deliberately apart, and this is the guard on anybody merging them. */
  const s = S(), D = built().SHEETS_DATA, C = built().SHEETS_CORE;
  const apart = [["ASHFDNS", "AFDS"], ["ASHFEBS", "AFES"], ["ASHFUPS", "AFUS"],
                 ["DOVERPS", "DVPS"], ["GRVPKUS", "GPUS"], ["VICTGCS", "VICS"]];
  for (const [code, road] of apart) {
    assert.equal(s.ABBR[code], road, code + " reads as the road");
    const name = D.CODE2NAME[code];
    const berth = name && C.BERTH_SHEETS[C.norm(name)];
    if (berth && berth[1])
      assert.notEqual(berth[1], road,
        code + " is the same in both tables now - was that meant?");
  }
  assert.ok(norm(s.MASTER_GROUPS).some(g => g.includes("AFDS")),
    "and the roads group back up for the list's own headings");
});

test("the Operating Report reads the same saved as printed", () => {
  /* Dropped as the .csv export the report read as nothing at all — the
     status line said "0 diagrams on the report" and the list came out
     empty, which reads exactly like a clean day. The export repeats the
     whole page header on every line and puts the data at the end, the same
     shape the Diagram Detail's export has, so it needs reading the same
     way. On the real 19/09 pair this was one length case and fifteen fleet
     mismatches being reported as none. */
  const s = S();
  const printed = s.run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES));
  const saved = s.run(SHORTAGE_OPERATING_CSV, txt(SHORTAGE_DETAIL_LINES));
  assert.equal(saved.rows, printed.rows, "same number of rows read");
  assert.equal(saved.diagrams, printed.diagrams, "over the same diagrams");
  assert.equal(saved.reportTime, printed.reportTime, "and the same print time");
  assert.equal(saved.text, printed.text, "so the list is the same list");
  assert.deepEqual(norm(saved.reviews), norm(printed.reviews));
  // blanks are real cells in the export, so an unallocated row keeps its shape
  const blank = SHORTAGE_OPERATING_CSV.split("\r\n")[0]
    .replace(/"375\/7","375713","NE"/, '"","","NE"');
  const [row] = s.parseOperatingCsv(blank).rows;
  assert.equal(row.allocated, null, "no unit allocated");
  assert.equal(row.resource, null);
  assert.equal(row.owning, "NE", "and the columns after it have not shifted left");
});

test("an unreadable Operating Report says so rather than showing a clean day", () => {
  const res = S().run("Page 1\nnothing that reads as a row\n", txt(SHORTAGE_DETAIL_LINES));
  assert.equal(res.rows, 0);
  assert.match(res.reviews[0],
    /No rows could be read from the Operating Report — the list below is empty because of that, not because the day was clean/,
    res.reviews.join(" | "));
});

test("two reports from different days are named as such", () => {
  const s = S();
  const otherDay = txt(SHORTAGE_DETAIL_LINES).replace(/18\/09\/26/g, "17/09/26");
  const res = s.run(txt(OPERATING_LINES), otherDay);
  assert.match(res.reviews[0],
    /The Operating Report is for 18\/09\/26 and the Diagram Detail for 17\/09\/26/,
    res.reviews.join(" | "));
  // and a matched pair says nothing of the sort
  assert.ok(!s.run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES)).reviews
    .some(r => /The Operating Report is for/.test(r)),
    "no false alarm on a matched pair");
});

test("the Diagram Summary reads the same saved as printed", () => {
  /* The optional third report, and the only one that carries POS. Asked
     after the Operating Report's export turned out not to read: this one
     always did, and a test keeps it that way. */
  const s = S();
  const op = txt(OPERATING_LINES), det = txt(SHORTAGE_DETAIL_LINES);
  const printed = s.run(op, det, txt(SHORTAGE_SUMMARY_LINES));
  const saved = s.run(op, det, SHORTAGE_SUMMARY_CSV);
  assert.equal(saved.positions, true, "the export's POS column is read");
  assert.equal(saved.text, printed.text, "so the list is the same list");
  // and the case that needs POS comes out of both
  assert.match(saved.text, /3 CAR INTER VICE END \(RM302\/RM905\)/);
});

test("the lettered layout gives every case its own letter and the fleet one", () => {
  /* The depot's own hand, and what it refers to on the telephone: "B" is
     one train, the last letter is the whole fleet list. */
  const res = S().run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES),
                      txt(SHORTAGE_SUMMARY_LINES));
  const heads = res.lettered.split("\n").filter(l => /^[A-Z]+\)    /.test(l));
  assert.deepEqual(norm(heads.map(l => l.split(")")[0])), ["A", "B", "C", "D"],
    "three cases and then the fleet block: " + heads.join(" | "));
  assert.match(heads[0], /^A\)    3 CAR WRONG END \(RM301\/RM901\)/);
  assert.match(heads[1], /^B\)    3\.375 V 4\.375 \(RM903\)/);
  assert.match(heads[2], /^C\)    3 CAR INTER VICE END \(RM302\/RM905\)/);
  assert.match(heads[3], /^D\)    375 V 375\/9 \(RM905\)/, "the fleet list shares the last letter");
  // a case's own note is set off by a blank line and sits seven spaces in
  const lines = res.lettered.split("\n");
  const at = lines.findIndex(l => /FOLLOWING 3 V 4/.test(l));
  assert.equal(lines[at], "       FOLLOWING 3 V 4: 2W14 06 36 RAM - CHX");
  assert.equal(lines[at - 1], "", "a blank line above it");
  // every fleet line sits under D, starting where D's own text starts
  assert.ok(res.lettered.split("\n").every(l => l === "" || /^[A-Z]+\)    \S|^ +\S/.test(l)),
    "every line is either a letter or indented under one");
  const dAt = lines.findIndex(l => /^D\)/.test(l));
  const under = lines.slice(dAt + 1).filter(Boolean);
  assert.ok(under.length >= 1 && under.every(l => /^ {6,9}\S/.test(l)), "the other variations start where D's text does: " + JSON.stringify(under));
  // the same lines as the plain layout, just laid out differently
  const strip = t => t.split("\n").map(l => l.replace(/^[A-Z]+\)\s+|^\s+/, "").trim())
    .filter(Boolean).join("\n");
  assert.equal(strip(res.lettered), strip(res.text), "one list, two layouts");
});

test("past Z the letters carry rather than starting again", () => {
  const S2 = S();
  const many = Array.from({ length: 28 }, (_, i) => ["x" + i]);
  // exercised through the only door there is: a list built from 28 blocks
  assert.equal(S2.letterList(many).split("\n\n")[26].split(")")[0], "AA");
  assert.equal(S2.letterList(many).split("\n\n")[27].split(")")[0], "AB");
});

test("the fleet block can be gathered by which way round instead of by place", () => {
  /* Two ways of reading one block. By place is how you read it standing at
     a depot — these are the ones coming to me. By which way round is how
     you read it looking for a unit — the 9s that are out, then the 9s that
     are missing, each in diagram order. */
  const s = S();
  const args = [txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES), txt(SHORTAGE_SUMMARY_LINES)];
  const place = s.run(...args);
  const family = s.run(...args, { fleetOrder: "family" });
  const fleetOf = r => r.text.split("\n\n").filter(b => /^375/.test(b))
    .flatMap(b => b.split("\n"));
  assert.deepEqual(norm(fleetOf(family)), norm([
    "375/9 V 375 (RM002) ENDS 2R06 05 55 AFK - RAM (ARR 07 08)",
    // the working that carries one of each keeps a block of its own
    "375/9 V 375 (RM004) ENDS 2T10 08 10 TON - CHX (ARR 09 30)",
    "375 V 375/9 (RM904) ENDS 2T10 08 10 TON - CHX (ARR 09 30)",
    "375 V 375/9 (RM901) ENDS 5F85 15+49 DVP - CST (ARR 16+15)",
    "375 V 375/9 (RM905) ENDS 2X01 07 10 RAM - CHX (ARR 09 20)",
  ]), "one way round, the swapped pair, then the other, each in diagram order");
  const blockOf = r => r.text.split("\n\n").filter(b => /^375/.test(b))
    .map(b => b.split("\n").map(l => (/\((RM\d+)\)/.exec(l) || [])[1]));
  assert.deepEqual(norm(blockOf(family)),
    norm([["RM002"], ["RM004", "RM904"], ["RM901", "RM905"]]),
    "the pair is together, not filed one under each way round");
  // the same lines either way — only their order and grouping differ
  assert.deepEqual(norm(fleetOf(family).slice().sort()),
                   norm(fleetOf(place).slice().sort()),
                   "no line is gained or lost by the grouping");
  // and the top cases are untouched by it
  assert.equal(family.counts.top, place.counts.top);
});

test("arrival times can be kept for Ramsgate and dropped everywhere else", () => {
  const s = S();
  const args = [txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES), txt(SHORTAGE_SUMMARY_LINES)];
  const all = s.run(...args), ram = s.run(...args, { arr: "ram" });
  const arrLines = t => t.split("\n").filter(l => /\(ARR /.test(l));
  assert.ok(arrLines(all.text).length > arrLines(ram.text).length, "some go");
  /* What is left is every line that ENDS at Ramsgate — station or depot —
     and nothing else. "RAM - CHX" ends at Charing Cross, so it loses its
     arrival; "AFK - RAM" keeps it. */
  for (const l of arrLines(ram.text))
    assert.match(l, / - RA[MS]?\w* \(ARR | - RE \(ARR /, "kept only into Ramsgate: " + l);
  assert.match(ram.text, /375\/9 V 375 \(RM002\) ENDS 2R06 05 55 AFK - RAM \(ARR 07 08\)/);
  assert.match(ram.text, /375 V 375\/9 \(RM901\) ENDS 5F85 15\+49 DVP - CST$/m,
    "and dropped off the rest: " + ram.text);
  // every other word of the line is untouched
  assert.deepEqual(norm(ram.text.split("\n").map(l => l.replace(/ \(ARR [^)]*\)/, ""))),
                   norm(all.text.split("\n").map(l => l.replace(/ \(ARR [^)]*\)/, ""))),
                   "only the arrival goes");
});

test("a reciprocal 375 / 375-9 swap on one working is listed, both halves", () => {
  /* RM004 has the 375/9 RM904 was planned and RM904 has RM004's plain 375,
     on the same working. These used to cancel each other out on the
     reasoning that every car is there and only the badges are crossed —
     but the swap still has to be undone, and a sheet that says nothing
     about it cannot be worked from. The depot's own list carries both
     halves (RM035 and RM920 on the 5H04 19+17 HGS - XSE), so this does. */
  const res = S().run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES));
  assert.match(res.text, /^375\/9 V 375 \(RM004\) ENDS 2T10 08 10 TON - CHX/m,
    "the one carrying the 9: " + res.text);
  assert.match(res.text, /^375 V 375\/9 \(RM904\) ENDS 2T10 08 10 TON - CHX/m,
    "and the one missing it");
  assert.equal(res.swapsLeftOff, 0);
});

test("swaps that cancel out can be left off, and are counted", () => {
  /* the other reading - RM047 and RM913 on the 1G87, as a reader who wants
     only what is short of a 375/9 sees them: one train, both units there */
  const opts = { hideSwaps: true };
  const res = S().run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES), undefined, opts);
  assert.ok(!/RM004|RM904/.test(res.text), "the pair is left off: " + res.text);
  assert.match(res.text, /^375\/9 V 375 \(RM002\)/m, "a variation with no partner stays");
  assert.equal(res.swapsLeftOff, 1);
  const all = S().run(txt(OPERATING_LINES), txt(SHORTAGE_DETAIL_LINES));
  assert.equal(res.counts.fleet, all.counts.fleet - 2, "the fleet count is what is shown");
  // paired one for one: a second 375/9 on the 2T10 has no partner, and stays
  const third = OPERATING_LINES.concat(
    "RM005  18/09/26  TONBDG  08:10  09:30  CHRX  2T10BA  RM  375/6  375/9  375920  NE  Fleet mismatch.");
  const det = SHORTAGE_DETAIL_LINES.concat("Diagram RM 0 0 5 On 18/09/26",
    "TONBDG  Tonbridge  08:10  2T10BA", "CHRX  London Charing X  09:30");
  const odd = S().run(txt(third), txt(det), undefined, opts);
  assert.equal(odd.swapsLeftOff, 1);
  assert.match(odd.text, /^375\/9 V 375 \(RM005\) ENDS 2T10/m, odd.text);
  assert.ok(!/RM004|RM904/.test(odd.text), "the first pair, in diagram order, still goes");
});

test("a diagram that runs past midnight ends where it really ends", () => {
  /* The Operating Report writes plain times of day, so the last working of
     a diagram that finishes in the small hours carries the SMALLEST numbers
     on its list and sorted to the top of the morning — and was therefore
     never picked as the ending. On the Saturday 19/09 report RM020 came out
     "ENDS 1H82 22 30 HGS - CHX" when it really finishes at 01+27 into
     Tonbridge, and RM027 at 23 44 when it goes on to the DM siding at
     00+51. Ten diagrams of forty-one were wrong that way. */
  const res = S().run(txt(MIDNIGHT_OPERATING_LINES), txt(MIDNIGHT_DETAIL_LINES));
  assert.match(res.text, /^375\/9 V 375 \(RM007\) ENDS 5R94 00\+20 DVP - DVPS \(ARR 00\+45\)$/m,
    "the 00:20 off Dover is the ending, not the 22:10 off the sidings: " + res.text);
});

test("a diagram worked by two units is not carried into the next day", () => {
  /* The report groups a diagram's rows by the UNIT that worked them and not
     in one time order: RM008 lists 375931's midday-to-night block first and
     375932's morning block after it. Rolling the clock over the whole
     diagram would push that morning past midnight and make the 10:30 its
     latest working — which is what a first attempt at the rule above did to
     RM919 and RM921 on the real 18/09 report. Each run of rows sharing a
     unit keeps its own clock. */
  const res = S().run(txt(MIDNIGHT_OPERATING_LINES), txt(MIDNIGHT_DETAIL_LINES));
  assert.match(res.text, /^375\/9 V 375 \(RM008\) ENDS 5H16 22\+03 HGS - XSE \(ARR 22\+30\)$/m,
    "the night working, not the morning one carried forward: " + res.text);
  assert.ok(!/RM008\) ENDS 1H74/.test(res.text), "the 10:30 is not its ending");
});

/* ---- the Excel text box: measured lines, whole services ---- */
test("a service never breaks across two lines: the next whole one goes onto the next line, under the first", () => {
  const S2 = S();
  const mono = t => t.length;          // one unit per character, so the widths can be counted
  const blocks = [["4.375 V 3.375 (RM308) ENDS 5T73 23+01 SOO - GI",
    "    FOLLOWING 4 V 3: 5T09 05+47 TONJS - TON, 2T09 05 55 TON - SOO, 2T12 07 03 SOO - PDW, 2T17 08 03 PDW - SOO"]];
  const lines = S2.letterList(blocks, mono, 80).split("\n");
  assert.equal(lines[0], "A)    4.375 V 3.375 (RM308) ENDS 5T73 23+01 SOO - GI");
  assert.equal(lines[1], "");
  assert.equal(lines[2], "       FOLLOWING 4 V 3: 5T09 05+47 TONJS - TON, 2T09 05 55 TON - SOO,");
  assert.equal(lines[3], " ".repeat(7 + "FOLLOWING 4 V 3: ".length) + "2T12 07 03 SOO - PDW, 2T17 08 03 PDW - SOO",
    "the continuation starts directly under the first service");
  assert.ok(lines.every(l => mono(l) <= 80), "nothing over the width: " + JSON.stringify(lines));
  // a service too long for the width still goes whole onto a line of its own
  const tight = S2.letterList(blocks, mono, 40).split("\n");
  for (const l of tight.slice(2)) assert.match(l, /^ +(\S.*?)?(\d[A-Z]\d\d \d\d[ +]\d\d [A-Z]+ - [A-Z]+,?)$/, "whole services only: " + l);
  // the ordinary variations: the letter on the first, the rest start where its text starts
  const vars = S2.letterList([["375 V 375/9 (RM001) ENDS X", "375/9 V 375 (RM002) ENDS Y", "", "375 V 375/9 (RM003) ENDS Z"]], mono, 80).split("\n");
  assert.deepEqual(norm(vars), ["A)    375 V 375/9 (RM001) ENDS X", "      375/9 V 375 (RM002) ENDS Y", "", "      375 V 375/9 (RM003) ENDS Z"]);
  // and the rich text carries the same breaks and indents, as non-breaking spaces
  const html = S2.letterHtml(blocks, mono, 80);
  assert.match(html, /Calibri/); assert.match(html, /font-weight:700/);
  assert.match(html, /<p style="margin:0">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;FOLLOWING 4 V 3: 5T09 05\+47 TONJS - TON, 2T09 05 55 TON - SOO,<\/p>/);
  assert.match(html, /<p style="margin:0">(&nbsp;){24}2T12 07 03 SOO - PDW, 2T17 08 03 PDW - SOO<\/p>/);
  // without a browser to measure, Calibri Bold 11 is estimated: a real line of the list fits the box
  assert.ok(S2.measureCalibri("       FOLLOWING 4 V 3: 5T09 05+47 TONJS - TON, 2T09 05 55 TON - SOO, 2T12 07 03 SOO - PDW,") < S2.BOX_WIDTH_PT);
});

/* ---- a shortage that moves between diagrams is one shortage ---- */
const CHAIN_OP = [
  "GENIUS  Control  :SouthEastern Trains  OPERATING REPORT",
  // printed at 16:30: the 12 04 is in the Not Allocated window, nothing is omitted as finished
  "Controller:NA  Signon:X  Name:Y  Time:  16:30",
  "Operating Report for:Depot RM, Owning Ctrl NE, 18/09/26 to 19/09/26. ",
  "DIAGRAM  DATE  FROM  DEP.  ARR.  TO  TRAINID  DEPOT  PLANNED  ALLOCATED  RESOURCE  OWNING   DISCREPANCY",
  // the missing 4-car is RM023's portion of the 1H13 and RM056's of the 1R32 - one shortage
  "RM023  18/09/26  HASTING  10:00  11:30  CHRX  1H13BA  RM  375/6  NE  Not allocated.",
  "RM024  18/09/26  HASTING  10:00  11:30  CHRX  1H13BA  RM  375/6  375/6  375601  NE  ok",
  "RM056  18/09/26  CHRX  12:04  13:09  RAMSGTE  1R32BA  RM  375/6  NE  Not allocated.",
  "RM057  18/09/26  CHRX  12:04  13:09  RAMSGTE  1R32BA  RM  375/6  375/6  375602  NE  ok",
];
const CHAIN_DET = [
  "GENIUS  Diagram Detail Report",
  "Diagram RM 0 2 3 On 18/09/26", "HASTING  Hastings  10:00  1H13BA", "CHRX  Charing Cross  11:30",
  "Diagram RM 0 2 4 On 18/09/26", "HASTING  Hastings  10:00  1H13BA", "CHRX  Charing Cross  11:30",
  "Diagram RM 0 5 6 On 18/09/26", "CHRX  Charing Cross  12:04  1R32BA", "RAMSGTE  Ramsgate  13:09",
  "Diagram RM 0 5 7 On 18/09/26", "CHRX  Charing Cross  12:04  1R32BA", "RAMSGTE  Ramsgate  13:09",
];
test("a shortage that passes from one diagram to the next is one lettered item, ending on its final working", () => {
  /* Only the 12 04 is in the report-time window, so the shortage is raised
     on it as before; the 10 00 it grew out of is the same missing portion
     and is shown under it, the diagrams in the order it passed through. */
  const res = S().run(txt(CHAIN_OP), txt(CHAIN_DET));
  const lines = res.text.split("\n");
  assert.equal(lines[0], "4.375 V 8.375 (RM023/RM056) ENDS 1R32 12 04 CHX - RAM (ARR 13 09)", res.text);
  assert.equal(lines[1].trim(), "FOLLOWING 4 V 8: 1H13 10 00 HGS - CHX, 1R32 12 04 CHX - RAM");
  assert.equal(res.counts.top, 1, "one item, not two");
  assert.match(res.lettered, /^A\)    4\.375 V 8\.375 \(RM023\/RM056\)/);
});
test("when the effect changes during the shortage's life the heading is SHORTAGE, with a FOLLOWING per effect", () => {
  /* the same missing portion goes on from Ramsgate on the 2R40, which is
     booked a 12-car: 8 V 12 there, 4 V 8 before, so the heading cannot name
     one formation */
  const op = CHAIN_OP.concat([
    "RM056  18/09/26  RAMSGTE  14:00  15:00  MARGATE  2R40BA  RM  375/6  NE  Not allocated.",
    "RM057  18/09/26  RAMSGTE  14:00  15:00  MARGATE  2R40BA  RM  375/6  375/6  375602  NE  ok",
    "RM058  18/09/26  RAMSGTE  14:00  15:00  MARGATE  2R40BA  RM  375/6  375/6  375603  NE  ok",
  ]);
  const det = CHAIN_DET.map(l => l).concat(["Diagram RM 0 5 8 On 18/09/26", "RAMSGTE  Ramsgate  14:00  2R40BA", "MARGATE  Margate  15:00"]);
  // RM056 and RM057 carry on from Ramsgate
  const i56 = det.indexOf("Diagram RM 0 5 6 On 18/09/26"), i57 = det.indexOf("Diagram RM 0 5 7 On 18/09/26");
  det.splice(i57 + 2, 1, "RAMSGTE  Ramsgate  13:09  14:00  2R40BA", "MARGATE  Margate  15:00");
  det.splice(i56 + 2, 1, "RAMSGTE  Ramsgate  13:09  14:00  2R40BA", "MARGATE  Margate  15:00");
  const res = S().run(txt(op), txt(det));
  const lines = res.text.split("\n").map(l => l.trim());
  assert.equal(lines[0], "4.375 SHORTAGE (RM023/RM056) ENDS 2R40 14 00 RAM - MAR (ARR 15 00)", res.text);
  assert.equal(lines[1], "FOLLOWING 4 V 8: 1H13 10 00 HGS - CHX, 1R32 12 04 CHX - RAM");
  assert.equal(lines[2], "FOLLOWING 8 V 12: 2R40 14 00 RAM - MAR");
  assert.equal(res.counts.top, 1);
});

/* ---- which shortages a list is for: the 05/10 report, in small ----
   Printed at 03:31, so it is the morning list. RM029 and RM920 are this
   morning's shortages. RM910 comes out of the Grove Park sidings RM029 went
   into, and RM060 out of the ones RM920 went into - both simply not
   allocated YET. RM033 is going to bed at 00 27 tonight. */
const dg = d => "Diagram " + d.slice(0, 2) + " " + d.slice(2).split("").join(" ") + " On 05/10/26";
const AM_OP = [
  "GENIUS  Control  :SouthEastern Trains  OPERATING REPORT",
  "Controller:NA  Signon:X  Name:Y  Time:  03:31",
  "Operating Report for:Depot RM, Owning Ctrl NE, 05/10/26 to 06/10/26. ",
  "DIAGRAM  DATE  FROM  DEP.  ARR.  TO  TRAINID  DEPOT  PLANNED  ALLOCATED  RESOURCE  OWNING   DISCREPANCY",
  "RM029  05/10/26  CANONST  07:18  08:05  TONBDG  3R95BA  RM  375/6  NE  Not allocated.",
  "RM029  05/10/26  TONBDG  08:24  09:08  CANONST  2W95BA  RM  375/6  NE  Not allocated.",
  "RM029  05/10/26  CANONST  09:30  09:52  GRVPKDS  5J95BA  RM  375/6  NE  Not allocated.",
  "RM030  05/10/26  CANONST  07:18  08:05  TONBDG  3R95BA  RM  375/6  375/6  375601  NE  ok",
  "RM030  05/10/26  TONBDG  08:24  09:08  CANONST  2W95BA  RM  375/6  375/6  375601  NE  ok",
  "RM030  05/10/26  CANONST  09:30  09:52  GRVPKDS  5J95BA  RM  375/6  375/6  375601  NE  ok",
  "RM920  05/10/26  CANONST  08:28  08:52  GRVPKDS  5J91BA  RM  375/9  NE  Not allocated.",
  "RM921  05/10/26  CANONST  08:28  08:52  GRVPKDS  5J91BA  RM  375/9  375/9  375901  NE  ok",
  "RM060  05/10/26  GRVPKDS  09:07  09:50  TONBDG  5Y60BA  RM  375/6  NE  Not allocated.",
  "RM910  05/10/26  GRVPKDS  12:36  13:20  VICTRIE  5U32BA  RM  375/9  NE  Not allocated.",
  "RM033  05/10/26  DOVERP  00:20  00:45  DOVERPS  5R94BA  RM  375/6  NE  Not allocated.",
];
const AM_DET = [
  "GENIUS  Diagram Detail Report",
  ...["RM029", "RM030"].flatMap(d => [dg(d),
    "CANONST  London Cannon St  07:18  3R95BA",
    "TONBDG  Tonbridge  08:05  08:24  2W95BA",
    "CANONST  London Cannon St  09:08  09:30  5J95BA",
    "GRVPKDS  Grove Park Dn Sdgs  09:52"]),
  ...["RM920", "RM921"].flatMap(d => [dg(d),
    "CANONST  London Cannon St  08:28  5J91BA", "GRVPKDS  Grove Park Dn Sdgs  08:52"]),
  dg("RM060"), "GRVPKDS  Grove Park Dn Sdgs  09:07  5Y60BA", "TONBDG  Tonbridge  09:50",
  dg("RM910"), "GRVPKDS  Grove Park Dn Sdgs  12:36  5U32BA", "VICTRIE  London Victoria  13:20",
  dg("RM033"), "ASHFKY  Ashford Kent  22:40  2R90BA",
    "DOVERP  Dover Priory  23:50  00:20  5R94BA", "DOVERPS  Dover Priory Sdgs  00:45",
];
test("a morning list is this morning's shortages, each ending where it is put away", () => {
  // as the depot writes it: arrival times on Ramsgate only
  const res = S().run(txt(AM_OP), txt(AM_DET), undefined, { arr: "ram" });
  assert.equal(res.window, "am");
  const heads = res.text.split("\n").filter(l => /^\S/.test(l));
  assert.deepEqual(heads, ["4.375 V 8.375 (RM029) ENDS 5J95 09+30 CST - GPD",
                           "4.375 V 8.375 (RM920) ENDS 5J91 08+28 CST - GPD"], res.text);
  assert.match(res.text, /FOLLOWING 4 V 8: 3R95 07 18 CST - TON, 2W95 08 24 TON - CST, 5J95 09\+30 CST - GPD$/m);
  /* the 00 27 is tonight, read off the Diagram Detail's own day; and past
     09 00 a shortage only runs on along its own diagram, so neither sidings
     carries it into the next diagram out of them */
  assert.ok(!/RM033|RM910|RM060/.test(res.text), res.text);
});
test("Morning or Afternoon can be picked whatever time the report was printed", () => {
  const pm = S().run(txt(AM_OP), txt(AM_DET), undefined, { window: "pm" });
  assert.equal(pm.window, "pm");
  assert.match(pm.text, /RM910/, "the afternoon list has the 12 36: " + pm.text);
  assert.ok(!/RM033/.test(pm.text), "and tonight's 00 27 is on neither list");
  // printed at 20:25: no list is assumed, and the Review says why
  const late = AM_OP.map(l => l.replace("Time:  03:31", "Time:  20:25"));
  const none = S().run(txt(late), txt(AM_DET));
  assert.equal(none.window, null);
  assert.equal(none.counts.top, 0);
  assert.ok(none.reviews.some(r => /morning or afternoon under Shortage list/.test(r)), none.reviews.join(" | "));
  // picked Morning on a print at 08:10: RM920 is done by 08 52, and that is the morning's shortage
  const am = S().run(txt(AM_OP.map(l => l.replace("Time:  03:31", "Time:  08:10"))), txt(AM_DET),
                     undefined, { window: "am" });
  assert.equal(am.window, "am");
  assert.match(am.text, /^4\.375 V 8\.375 \(RM920\)/m, am.text);
});

test("a report pulled for the wrong depot, or without Unallocated legs, says so", () => {
  const pulledRight = S().run(txt(AM_OP), txt(AM_DET));
  assert.ok(!pulledRight.reviews.some(r => /pulled for depot|Unallocated legs/.test(r)),
    "RM with Not allocated lines is as it should be: " + pulledRight.reviews.join(" | "));
  const metro = AM_OP.map(l => l.replace("Depot RM,", "Depot SG,"));
  assert.ok(!S().run(txt(metro), txt(AM_DET)).reviews.some(r => /pulled for depot/.test(r)),
    "SG is the Metro fleet's depot");
  const other = AM_OP.map(l => l.replace("Depot RM,", "Depot GI,"));
  assert.ok(S().run(txt(other), txt(AM_DET)).reviews
    .some(r => /pulled for depot GI\. .*RM for the Mainline fleet, or SG for the Metro fleet/.test(r)));
  // no Not allocated lines at all: the box was not ticked, or the morning is clean
  const noLegs = AM_OP.filter(l => !/Not allocated/.test(l));
  const res = S().run(txt(noLegs), txt(AM_DET));
  assert.equal(res.counts.top, 0);
  assert.ok(res.reviews.some(r => /no Not allocated lines.*Unallocated legs ticked/.test(r)),
    res.reviews.join(" | "));
});

test("a station the road table has no code for is named by its CRS code, a siding never is", () => {
  /* Deal printed "???": the variations list names places off a table of the
     depot's own road codes, and a plain station that was not on it had no
     name at all. A station is now named off the tool's station table by the
     report's own name for it; a siding or a signal named after a station is
     not the station, and stays "???" with the Review saying which. */
  const swap = (op, det, to) => [
    op.map(l => /^RM903 .*2W14BA/.test(l) ? l.replace("CHRX", to[0]) : l),
    det.map(l => l === "CHRX  London Charing X  08:54" && det.indexOf(l) === det.findIndex(x => x === l)
      ? to[0] + "  " + to[1] + "  08:54" : l)];
  for (const [to, want] of [[["DEAL", "Deal"], "DEA"],
                            [["SWCH", "Sandwich"], "SDW"],
                            [["BCKNHMJ", "Beckenham Juncti"], "BKJ"]]) {
    const [op, det] = swap(OPERATING_LINES, SHORTAGE_DETAIL_LINES, to);
    const res = S().run(txt(op), txt(det));
    assert.match(res.text, new RegExp("\\(RM903\\) ENDS 2W14 06 36 RAM - " + want),
      to[1] + " reads " + want + ": " + res.text);
  }
  const [op, det] = swap(OPERATING_LINES, SHORTAGE_DETAIL_LINES, ["DARTFDS", "Dartford Dn Sdg"]);
  const res = S().run(txt(op), txt(det));
  assert.match(res.text, /\(RM903\) ENDS 2W14 06 36 RAM - \?\?\?/, "a siding is not Dartford station");
  assert.ok(res.reviews.some(r => /DARTFDS \(Dartford Dn Sdg\)/.test(r)),
    "and the Review names it in full: " + res.reviews.join(" / "));
});

test("a Diagram Detail with no diagrams in it is refused, not built against", () => {
  /* It used to build: the list came out against nothing, with "could not
     determine ending working" for every diagram on the report. */
  assert.throws(() => S().run(txt(OPERATING_LINES), "GENIUS  Diagram Detail Report"),
    /the Diagram Detail has no diagrams in it/);
});

/* ---- the Metro ----
   The list read nothing but RM and GT diagrams, so an Operating Report
   pulled for depot SG came out empty. The Metro list writes the whole train
   the way its controllers do - cars and class with a dot, a lone 466 as
   466, two as 2 x 466 - and has the Networkers' own swaps. */
const metro = async (withSum = true) => {
  const M = await import("./helpers/shortage-synth.mjs");
  return S().run(txt(M.METRO_OP_LINES), txt(M.METRO_DETAIL_LINES),
                 withSum ? txt(M.METRO_SUMMARY_LINES) : undefined);
};

test("the Metro's Operating Report is read: SG diagrams and the Metro fleets", async () => {
  const res = await metro();
  assert.equal(res.rows, 18, "every SG row is read");
  assert.ok(!res.reviews.some(r => /No rows could be read/.test(r)), res.reviews.join(" | "));
  const M = await import("./helpers/shortage-synth.mjs");
  const csv = S().run(M.METRO_OP_CSV, txt(M.METRO_DETAIL_LINES), txt(M.METRO_SUMMARY_LINES));
  assert.equal(csv.text, res.text, "and the CSV export reads the same list as the print");
});

test("a 466 and a 465 on each other's diagrams are 2 CAR WRONG END", async () => {
  /* SG201 is booked the 465 and has the 466; SG202 is booked the 466 and
     has the 465. Every car is there and the train is the 6-car booked -
     the Mainline's 3 CAR WRONG END, for the Networkers' 2-car. Found on the
     empty move out of the depot, it ends where the unit last runs. */
  const res = await metro();
  assert.match(res.text, /^2 CAR WRONG END \(SG202\/SG201\) ENDS 2X01 07 10 DFD - CHX \(ARR 08 05\)$/m, res.text);
  assert.ok(!/FOLLOWING[^\n]*2X01/.test(res.text), "the train is the length booked: nothing follows");
  assert.equal(res.text.match(/SG202\/SG201/g).length, 1, "one line for the two workings it is on");
});

test("a 466 in the middle of a 10-car is INTER VICE END, and that needs the Summary", async () => {
  const res = await metro();
  assert.match(res.text, /^2 CAR INTER VICE END \(SG212\/SG213\) ENDS 2G90 08 20 ORP - CST/m, res.text);
  const bare = await metro(false);
  assert.ok(!/SG212\/SG213\)/.test(bare.text), "not labelled on a guess: " + bare.text);
  assert.ok(bare.reviews.some(r => /SG212\/SG213: a 466 is in the 2G90BA .* formation of 3/.test(r)),
    "named for review instead: " + bare.reviews.join(" | "));
});

test("a 465 for a pair of 466s is 4 V 2+2, and the empty 466 diagram is short of nothing", async () => {
  const res = await metro();
  assert.match(res.text, /^4 V 2\+2 \(SG301\/SG302\) ENDS 2Y10 07 40 DFD - CST \(ARR 08 30\)$/m, res.text);
  assert.equal((res.text.match(/SG302/g) || []).length, 1,
    "SG302 is not allocated, but the 465 is the whole train: no shortage line of its own");
  assert.match(res.text, /^2\+2 V 4 \(SG401\) ENDS 2Z20 08 10 ORP - CHX/m,
    "and two 466s on a 465 diagram the other way round");
});

test("another fleet is written as the whole train: 5.707 V 4.465, 10.707 V 8.465", async () => {
  const res = await metro();
  assert.match(res.text, /^5\.707 V 4\.465 \(SG501\) ENDS 2A30 06 30 SEV - CHX \(ARR 07 10\)\n    FOLLOWING 5\.707 V 4\.465: 2A30 06 30 SEV - CHX$/m,
    "a 707 on a 465/9 diagram, a car longer, with the service it runs: " + res.text);
  assert.match(res.text, /^10\.707 V 8\.465 \(SG511\/SG512\) ENDS 2B40 09 30 CHX - DFD/m,
    "two 707s that start one working together are one train, one line");
});

test("the depot's own example: 4.465 + 2 x 466 V 8.465, named whole off the Summary", async () => {
  /* SG602 has two 466s where its 465 was booked, beside SG601's 465, which
     is as booked - and so on the Operating Report nowhere. The Summary is
     the only report that says SG601 is a 465. */
  const res = await metro();
  assert.match(res.text, /^4\.465 \+ 2 x 466 V 8\.465 \(SG602\) ENDS 2C50 10 20 CHX - ORP \(ARR 11 00\)$/m, res.text);
  assert.match(res.text, /^4\.465 \+ 466 V 8\.465 \(SG701\) ENDS 2D60 11 30 CHX - SEV \(ARR 12 20\)\n    FOLLOWING 4\.465 \+ 466 V 8\.465: 2D60 11 30 CHX - SEV$/m,
    "and a 466 with nothing swapped back is a short train, with what it runs: " + res.text);
  const bare = await metro(false);
  assert.match(bare.text, /^2 x 466 V 4\.465 \(SG602\)/m,
    "without the Summary, the part of the train the reports name: " + bare.text);
  assert.ok(!/2\+2 V 4 \(SG602\)/.test(bare.text), "and never the 4-car shorthand off half a train");
  assert.ok(bare.reviews.some(r => /Drop the Diagram Summary in as well.*SG602/.test(r)),
    "the Review list says what to drop: " + bare.reviews.join(" | "));
});

test("a Metro shortage writes the whole train too", async () => {
  const res = await metro();
  assert.match(res.text, /^4\.465 V 8\.465 \(SG801\) ENDS 2E70 06 00 DFD - CHX \(ARR 06 45\)\n    FOLLOWING 4\.465 V 8\.465: 2E70 06 00 DFD - CHX$/m, res.text);
  const bare = await metro(false);
  assert.match(bare.text, /^4\.465 SHORTAGE \(SG801\)[^\n]*\n    FOLLOWING: 2E70 06 00 DFD - CHX$/m,
    "the partner's fleet unknown, it says what is short and which services: " + bare.text);
});

test("a 465/9 on a plain 465 diagram is not listed", async () => {
  const res = await metro();
  assert.ok(!/SG901/.test(res.text), "a 465 is a 465 to the Metro list: " + res.text);
});

test("a unit wrong across several workings is one line, its lengths FOLLOWING", () => {
  /* SG231 has a 466 all morning where a 465 was booked: an 8-car that runs
     as 4.465 + 466, then on its own as a 466 where a 465 was booked. */
  const op = ["Controller:NA  Signon:DFINCH  Name:Declan Finch  Time:  05:30",
    "Operating Report for:Depot SG, Owning Ctrl NE, 18/09/26 to 19/09/26. ",
    "SG231  18/09/26  DARTFD  06:10  06:55  CHRX  2H10BA  SG  465/0  466/0  466070  NE  Fleet mismatch.",
    "SG231  18/09/26  CHRX  07:30  08:15  DARTFD  2H21BA  SG  465/0  466/0  466070  NE  Fleet mismatch."];
  const det = ["Diagram SG 2 3 1 On 18/09/26",
    "DARTFD  Dartford  06:10  2H10BA", "CHRX  London Charing X  06:55  07:30  2H21BA", "DARTFD  Dartford  08:15",
    "Diagram SG 2 3 2 On 18/09/26",
    "DARTFD  Dartford  06:10  2H10BA", "CHRX  London Charing X  06:55  07:40  5H99BA", "GRVPCSD  Grove Park CSD  08:05"];
  const sum = ["Diagram Summary for: 18/09/26",
    "SG231  465/0  0.00  1  06:10  DARTFD  DARTFD  08:15",
    "SG232  465/0  0.00  2  06:10  DARTFD  GRVPCSD  08:05"];
  const res = S().run(txt(op), txt(det), txt(sum));
  assert.equal(res.text,
    "4.465 + 466 V 8.465 (SG231) ENDS 2H21 07 30 CHX - DFD (ARR 08 15)\n" +
    "    FOLLOWING 466 V 4.465: 2H21 07 30 CHX - DFD\n" +
    "    FOLLOWING 4.465 + 466 V 8.465: 2H10 06 10 DFD - CHX");
});
