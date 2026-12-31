/* Regression tests for the weekday-pipeline fixes made in 2.7.x. Each one
   is the repro that found the fault, pinned. No legacy counterpart: every
   fault here is one the frozen build shares, so these pin stated behaviour
   rather than golden equivalence. Fixtures are inline. */
import test from "node:test";
import assert from "node:assert/strict";
import { built, norm } from "./helpers/compare.mjs";
import { makePdf, SUMMARY_LINES, DETAIL_LINES } from "./helpers/synth.mjs";

const N = built();
const G = N.GENIUS, C = N.SHEETS_CORE;
const fmt = e => C.fmtTime(e.time, e.time_kind);

/* ---- Integrale CSV shapes, as the repro wrote them ---- */
const HS = "Code,Cov,Type,Allocate Resource,Stock,Start Time,Position,First Train," +
  "Start Location,End Time,End Location,Distance,First Train Note,Start Stock," +
  "Last Train,Last Train Note,End Stock,Pre-assignment,Diagram Comments,Coverage Notes";
const HD = "Diagram Code,Diagram Date,Notes,Total Miles,Start Tiploc,Start Location Name," +
  "Start Time,Activity,Headcode,Cumulative Miles,Cumulative Fuel Miles,End Tiploc," +
  "End Location Name,End Time,Off Diagram,Works";
const srow = (d, fleet, pos, s, from, e, to) =>
  `${d},Covered,${fleet},,0,10/08/2026 ${s},${pos},0X00,${from},10/08/2026 ${e},${to},0,,,,,,${d},,`;
const leg = (d, a, an, at, hc, b, bn, bt) =>
  `${d},10/08/2026,,0,${a},${an},${at}:00,,${hc},0,,${b},${bn},${bt}:00,,`;

/* ---- Genius CSV shapes: every line repeats the header ---- */
const SHEAD = date => '"GENIUS","DIAGRAM SUMMARY REPORT",' +
  '"Diagram Summary for:"," ' + date + '","NOTES","NOTES",';
const gsum = (diag, fleet, pos, start, from, to, end, date = "03/08/26") =>
  SHEAD(date) + ['"' + diag + '"', "", '"' + fleet + '"', "0.00", pos,
    '"' + start + '"', '"' + from + '"', '"' + to + '"', '"' + end + '"',
    "0.00", "1.00", "1.00", "", ""].join(",");
const DHEAD = (d, date) => '"GENIUS","Diagram Detail Report",' +
  '"Diagram Details for:"," ' + date + '",' +
  '"Diagram","' + d + '","On","' + date + '","Notes",,"Miles","Fuel Miles",';
const gleg = (d, from, arr, dep, act, hc, to, toArr, date = "03/08/26") =>
  DHEAD(d, date) + ['"' + from + '"', '"' + from + '"',
    arr ? '"' + arr + '"' : "", dep ? '"' + dep + '"' : "",
    act ? '"' + act + '"' : "", '"' + hc + '"', "1.00", "1.00",
    '"' + to + '"', '"' + to + '"', '"' + toArr + '"'].join(",");

/* GT101/GT102 off the shared fixture, as a Genius CSV pair of their own */
const PAIR_SUM = [
  gsum("GT101", "375/6", 1, "05:30", "ASHFDNS", "DOVERPS", "23:50"),
  gsum("GT102", "375/6", 2, "05:30", "ASHFDNS", "ASHFEBS", "22:40"),
].join("\r\n");
const PAIR_DET = [
  gleg("GT101", "ASHFDNS", "", "05:30", "", "5A01", "ASHFKY", "05:35"),
  gleg("GT101", "ASHFKY", "05:35", "05:45", "", "2A01", "CHARX", "07:00"),
  gleg("GT101", "CHARX", "07:00", "09:00", "", "2A02", "ASHFKY", "10:30"),
  gleg("GT101", "ASHFKY", "10:30", "10:35", "", "5A03", "ASHFEBS", "10:40"),
  gleg("GT101", "ASHFEBS", "10:40", "14:00", "", "5A05", "ASHFKY", "14:05"),
  gleg("GT101", "ASHFKY", "14:05", "14:07", "", "2A06", "DOVERP", "15:30"),
  gleg("GT101", "DOVERP", "15:30", "15:40", "", "5A07", "DOVERPS", "23:50"),
  gleg("GT102", "ASHFDNS", "", "05:30", "", "5A01", "ASHFKY", "05:35"),
  gleg("GT102", "ASHFKY", "05:35", "05:45", "", "2A01", "CHARX", "07:00"),
  gleg("GT102", "CHARX", "07:00", "09:30", "", "2A04", "ASHFKY", "11:00"),
  gleg("GT102", "ASHFKY", "11:00", "11:05", "", "5A09", "ASHFEBS", "22:40"),
].join("\r\n");

const unitsOf = e => e.units.map(u => u.diag + "{am=" + u.am + ",pm=" + u.pm + "}").join(" ");

test("1. a Genius Detail CSV re-saved by Excel keeps its arrival stops", async () => {
  /* Excel drops the leading zero and appends seconds ("9:10:00"). The
     from-side already read that tolerantly; the to-side did not, so every
     arrival stop written that way was dropped without a word - GT102's day
     then ended at the Ashford platform instead of the East Sidings, and its
     AM/PM berths moved with it. */
  const mangle = s => s.replace(/"(\d\d):(\d\d)"/g, (m, h, mm) => '"' + (+h) + ":" + mm + ':00"');
  const clean = await G.build([PAIR_SUM, PAIR_DET]);
  const mangled = await G.build([mangle(PAIR_SUM), mangle(PAIR_DET)]);
  assert.deepEqual(norm(mangled.secsByDay), norm(clean.secsByDay),
    "the same books whichever way the cells are written");
  const ash = mangled.secsByDay.M.get("ASHFORD");
  const first = ash.find(e => e.headcode === "2A01");
  assert.ok(first, "the 05 45 off Ashford is there");
  assert.equal(unitsOf(first), "102{am=,pm=AFE} 101{am=AFE,pm=DVP}",
    "102 still ends in the East Sidings at 22 40");
});

test("2. a berth-to-berth shunt inside one section is not timed off the next stint", () => {
  /* AX001: down sidings 14:41 -> platform -> east sidings 14:50, out again
     16:27 for the 16 35. The stint walk ran to the stint's END boundary,
     which is the next stint's origin, so the shunt printed as "16+27 AFK"
     - the following departure's time and headcode - and the real 16 35 DVP
     entry sat under it. */
  const s = [HS, srow("AX001", "375/6", 1, "05:00", "ASHFDNS", "22:10", "DOVERPS")].join("\r\n");
  const d = [HD,
    leg("AX001", "ASHFDNS", "Ashford Down Sidings", "05:00", "5A20", "ASHFKY", "Ashford", "05:03"),
    leg("AX001", "ASHFKY", "Ashford", "05:05", "2A20", "DOVERP", "Dover Priory", "06:00"),
    leg("AX001", "DOVERP", "Dover Priory", "13:00", "2A40", "ASHFKY", "Ashford", "14:00"),
    leg("AX001", "ASHFKY", "Ashford", "14:10", "5A52", "ASHFDNS", "Ashford Down Sidings", "14:20"),
    leg("AX001", "ASHFDNS", "Ashford Down Sidings", "14:41", "5A60", "ASHFKY", "Ashford", "14:45"),
    leg("AX001", "ASHFKY", "Ashford", "14:47", "5A60", "ASHFEBS", "Ashford East Bth Sdgs", "14:50"),
    leg("AX001", "ASHFEBS", "Ashford East Bth Sdgs", "16:27", "5A70", "ASHFKY", "Ashford", "16:30"),
    leg("AX001", "ASHFKY", "Ashford", "16:35", "2A70", "DOVERP", "Dover Priory", "17:30"),
    leg("AX001", "DOVERP", "Dover Priory", "22:00", "5A80", "DOVERPS", "Dover Priory Sidings", "22:10")].join("\r\n");
  const r = G.buildIntegrale([s, d]);
  const ash = r.secsByDay.M.get("ASHFORD");
  const rows = ash.map(e => fmt(e) + " " + e.dest + " " + e.headcode);
  assert.equal(ash.length, 3, "three Ashford departures: " + rows.join(" | "));
  assert.equal(rows[0], "05 05 DVP 2A20");
  assert.equal(rows[2], "16 35 DVP 2A70", "the real 16 35 is the last row");
  /* the shunt: timed inside its own stint, under its own headcode. (Whether
     Ashford times it off the sidings at 14+41 or the platform call at 14+47
     is the clean-call rule's business, not this test's.) */
  const shunt = ash[1];
  assert.equal(shunt.headcode, "5A60", "the shunt's own headcode, not the 16+27's");
  assert.ok(shunt.time >= 14 * 60 + 41 && shunt.time < 16 * 60 + 27,
    "timed within the shunt's own stint: " + rows[1]);
  assert.ok(!ash.some(e => e.time === 16 * 60 + 27 || e.headcode === "5A70"),
    "no row carries the next stint's 16+27 / 5A70: " + rows.join(" | "));
});

test("3. Folkestone East pairs the LATEST arrival with the earliest departure, past midnight too", () => {
  /* The Train Roads work last-in-first-out. Arrivals were keyed on the
     wall clock, so a 00 20 arrival sorted EARLIEST and the pairing came
     out backwards: the 05+00 got the 23 50 and the 06+00 the 00 20. */
  const S = [HS], D = [HD];
  for (const [i, d] of ["FK001", "FK002", "FK003"].entries()) {
    S.push(srow(d, "375/6", i + 1, "05:00", "FLKSETR", "23:50", "FLKSETR"));
    D.push(leg(d, "FLKSETR", "Folkestone ETR", "05:00", "5F01", "ASHFKY", "Ashford", "05:20"),
           leg(d, "ASHFKY", "Ashford", "05:30", "2F01", "CHARX", "Charing Cross", "06:40"),
           leg(d, "CHARX", "Charing Cross", "22:00", "2F90", "ASHFKY", "Ashford", "23:20"),
           leg(d, "ASHFKY", "Ashford", "23:30", "5F90", "FLKSETR", "Folkestone ETR", "23:50"));
  }
  for (const [i, d] of ["FK004", "FK005", "FK006"].entries()) {
    S.push(srow(d, "375/6", i + 1, "06:00", "FLKSETR", "00:20", "FLKSETR"));
    D.push(leg(d, "FLKSETR", "Folkestone ETR", "06:00", "5F02", "ASHFKY", "Ashford", "06:20"),
           leg(d, "ASHFKY", "Ashford", "06:30", "2F02", "CHARX", "Charing Cross", "07:40"),
           leg(d, "CHARX", "Charing Cross", "22:30", "2F92", "ASHFKY", "Ashford", "23:50"),
           leg(d, "ASHFKY", "Ashford", "00:00", "5F92", "FLKSETR", "Folkestone ETR", "00:20"));
  }
  const r = G.buildIntegrale([S.join("\r\n"), D.join("\r\n")]);
  const fke = r.secsByDay.M.get("FOLKESTONE EAST");
  const mid = t => fke.find(e => fmt(e) === t).units[1].end;
  assert.equal(mid("05+00"), "EX 00+20 ARR", "first out is formed by the last in");
  assert.equal(mid("06+00"), "EX 23+50 ARR", "second out by the one before it");
  const note = r.reviews.main.find(x => /EX 00\+20 ARR/.test(x.msg));
  assert.ok(note && !/ - /.test(note.msg), "the note is worded with an em dash: " + (note && note.msg));
});

test("4. a headshunt or depot extension berth prints the berth table's code", () => {
  /* Grove Park's headshunt and country-end extension and Slade Green's
     east headshunt are stabling places to the Genius engine but sit in
     NON_BERTH_VISIT, so amPm gave nothing for them and the resolver
     truncated the name to GRO / SLA - plus a cryptic "nocode" line. The
     berth table has a code for each; that is what prints. */
  const S = [HS, srow("GP001", "375/6", 1, "05:00", "GRVPKUS", "17:10", "GRVPUHS"),
                 srow("GP002", "375/6", 1, "05:30", "GRVPKUS", "17:40", "GRVPDCE"),
                 srow("SG003", "375/6", 1, "05:00", "SLADEGD", "17:10", "SLADGEH")].join("\r\n");
  const gp = (d, t0, home) => [
    leg(d, "GRVPKUS", "Grove Park Up C.H.S", t0, "5S0" + d[4], "GRVPK", "Grove Park", t0.replace(/:\d\d$/, ":05")),
    leg(d, "GRVPK", "Grove Park", t0.replace(/:\d\d$/, ":10"), "2S0" + d[4], "CANONST", "Cannon Street", "06:30"),
    leg(d, "CANONST", "Cannon Street", "16:00", "2S1" + d[4], "GRVPK", "Grove Park", "17:00"),
    leg(d, "GRVPK", "Grove Park", "17:05", "5S1" + d[4], home[0], home[1], "17:10")];
  const D = [HD,
    ...gp("GP001", "05:00", ["GRVPUHS", "Grove Park Up H"]),
    ...gp("GP002", "05:30", ["GRVPDCE", "Grove Park Dpt C"]),
    leg("SG003", "SLADEGD", "Slade Green T&R.S.M.D", "05:00", "5S03", "SLADEGN", "Slade Green", "05:05"),
    leg("SG003", "SLADEGN", "Slade Green", "05:10", "2S03", "CANONST", "Cannon Street", "06:00"),
    leg("SG003", "CANONST", "Cannon Street", "16:00", "2S13", "SLADEGN", "Slade Green", "17:00"),
    leg("SG003", "SLADEGN", "Slade Green", "17:05", "5S13", "SLADGEH", "Slade Green Dpt", "17:10")].join("\r\n");
  const r = G.buildIntegrale([S, D]);
  const pmOf = diag => {
    for (const [, list] of r.secsByDay.M)
      for (const e of list) for (const u of e.units) if (u.diag === diag) return u.pm;
    return "(not built)";
  };
  assert.equal(pmOf("001"), "GP", "the Up Headshunt is a Grove Park berth");
  assert.equal(pmOf("002"), "GP", "so is the country-end extension");
  assert.equal(pmOf("003"), "SG", "and the east headshunt a Slade Green one");
  const stray = r.review.filter(m => /nocode|No code known|\bGRO\b|\bSLA\b/.test(m));
  assert.deepEqual(Array.from(stray), [], "and nothing on the review list about it");
});

test("5. a Summary and a Detail for different dates say so, naming both", async () => {
  const sum = PAIR_SUM;
  const det = PAIR_DET.replace(/03\/08\/26/g, "04/08/26");
  await assert.rejects(() => G.build([sum, det]),
    /Diagram Summary is for 03\/08\/26[\s\S]*Diagram Detail for 04\/08\/26[\s\S]*same date/,
    "names the Summary's date, the Detail's date, and the rule");
  await assert.rejects(() => G.build([sum, det]), e => !/No weekday dates/.test(e.message),
    "and does not send anybody checking the calendar");
});

test("6. the platform turn reaches the first-move books, and inverts the section's direction", () => {
  /* Ramsgate New Sidings -> platform -> Margate turns (same side in and
     out); -> Minster runs straight. The rule never fired on the Metro and
     High Speed books, whose entries are timed off the first move: the
     platform search stopped at that move, which is the berth itself. And
     "turned" always sorted descending, which is only the inverse of a
     section that lists lowest Position first. */
  const S = [HS], D = [HD];
  const mk = (a, b, fleet, dest, dn, hcs) => {
    for (const [i, d] of [a, b].entries()) {
      S.push(srow(d, fleet, i + 1, "05:00", "RAMSNEW", "06:00", dest));
      D.push(leg(d, "RAMSNEW", "Ramsgate New Sidings", hcs[0], "5" + hcs[2], "RAMSGTE", "Ramsgate", hcs[1]),
             leg(d, "RAMSGTE", "Ramsgate", hcs[3], "1" + hcs[2], dest, dn, hcs[4]));
    }
  };
  mk("HT001", "HT002", "395/0", "MARGATE", "Margate", ["05:00", "05:05", "D01", "05:10", "05:30"]);
  mk("HT003", "HT004", "395/0", "MINSTER", "Minster", ["06:00", "06:05", "D03", "06:10", "06:30"]);
  mk("MT001", "MT002", "375/6", "MARGATE", "Margate", ["07:00", "07:05", "D05", "07:10", "07:30"]);
  mk("MT003", "MT004", "375/6", "MINSTER", "Minster", ["08:00", "08:05", "D07", "08:10", "08:30"]);
  const r = G.buildIntegrale([S.join("\r\n"), D.join("\r\n")]);
  const ord = book => [...r[book].M.get("RAMSGATE")].map(e =>
    fmt(e) + " " + e.dest + " -> " + e.units.map(u => u.diag).join(","));
  // mainline Ramsgate lists lowest Position first; turned, the other way up
  assert.deepEqual(ord("secsByDay"), ["07 10 MAR -> 002,001", "08 10 MSR -> 003,004"]);
  // the High Speed book lists highest first; turned, the other way up from THAT
  assert.deepEqual(ord("hsSecs"), ["05+00 MAR -> 001,002", "06+00 MSR -> 004,003"]);
  /* copied out of the sandbox realm: a strict deep-equal on its arrays
     fails on the prototype alone */
  const hsTurn = Array.from(r.rules.coupled).filter(c => c.bucket === "hs")
    .map(c => c.timeText + ":" + Array.from(c.ev).map(x => x.turn).join(","));
  assert.deepEqual(hsTurn, ["05+00:true,true", "06+00:false,false"],
    "the rule is seen to fire on the High Speed book");
});

test("7. a Summary PDF row with the POS cell blank is position 1, said out loud", () => {
  /* With POS blank the token before the start time is START FUEL, and
     parseInt("0.00") is 0 - a Position nothing has. Only a whole number is
     a Position; anything else is 1 with a note, as the CSV readers do. */
  const txt = "GENIUS  DIAGRAM SUMMARY REPORT\nDiagram Summary for: 03/08/26\n" +
    "GT101  375/6  MF  0.00  05:30  ASHFDNS  DOVERPS  23:50\n" +
    "GT102  375/6  MF  2  05:30  ASHFDNS  ASHFEBS  22:40\n";
  const notes = [];
  const rows = G.parseSummary(txt, notes);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].pos, 1, "blank POS reads as 1");
  assert.equal(rows[1].pos, 2, "a real POS is untouched");
  assert.ok(rows.every(r => Number.isInteger(r.pos)), "never NaN");
  assert.equal(notes.length, 1, "one note, for the one row");
  assert.match(notes[0], /03\/08\/26 GT101/, "naming the row");
  assert.match(notes[0], /no Position .* — taken as 1/, "and what was done about it");
  assert.equal(G.parseSummary(txt)[0].pos, 1, "and the notes list is optional");
});

test("8. whether the report carries the shunt column is settled once per date, over every fleet", async () => {
  /* A metro unit pausing at Dartford on the way home to the depot, never
     shunted there, and a mainline diagram elsewhere in the same report
     carrying the "#" that proves the column exists. The pause exception
     is gated on the column being there at all, and that used to be asked
     per fleet - so the metro book, whose own diagrams had no "#", printed
     the pause as a Dartford berthing. */
  const sum = [gsum("MN810", "465/9", 1, "22:38", "SLADEGN", "SLADEGD", "23:39"),
               gsum("GT811", "375/6", 1, "06:00", "ASHFDNS", "ASHFDNS", "08:25")].join("\r\n");
  const det = [
    gleg("MN810", "SLADEGN", "", "22:38", "", "2E73", "DARTFD", "22:45"),
    gleg("MN810", "DARTFD", "22:45", "22:50", "", "5E73", "DARTFDS", "22:53"),
    gleg("MN810", "DARTFDS", "22:53", "23:30", "", "5A73", "DARTFD", "23:33"),
    gleg("MN810", "DARTFD", "23:33", "23:33", "", "5A73", "SLADEGD", "23:39"),
    gleg("GT811", "ASHFDNS", "", "06:00", "", "5X01", "ASHFKY", "06:05"),
    gleg("GT811", "ASHFKY", "06:05", "06:10", "", "2X01", "CHARX", "07:00"),
    gleg("GT811", "CHARX", "07:00", "07:30", "", "5X02", "ASHFDNS", "08:20"),
    gleg("GT811", "ASHFDNS", "08:20", "08:25", "#", "", "ASHFDNS", "08:25"),
  ].join("\r\n");
  const res = await G.build([sum, det]);
  const dart = res.metroSecs.M.get("DARTFORD") || [];
  assert.deepEqual(dart.map(fmt), [], "no Dartford line for the pause");
  const note = res.reviews.metro.find(x => /Left off — DARTFORD/.test(x.msg));
  assert.ok(note, "the metro list says why: " + res.reviews.metro.map(x => x.msg).join(" | "));
  assert.match(note.msg, /only stood here on the way to the depot/);
});

test("9a. resolver guesses and misses are sentences", () => {
  const S = [HS, srow("GT901", "375/6", 1, "05:00", "ASHFDNS", "07:00", "LNDBR"),
                 srow("GT902", "375/6", 1, "05:00", "DOVERPS", "07:00", "ZZYZXH")].join("\r\n");
  const D = [HD,
    leg("GT901", "ASHFDNS", "Ashford Down Sidings", "05:00", "5A01", "ASHFKY", "Ashford", "05:05"),
    leg("GT901", "ASHFKY", "Ashford", "05:10", "2A01", "LNDBR", "Lond Br", "07:00"),
    leg("GT902", "DOVERPS", "Dover Priory Sidings", "05:00", "5B01", "DOVERP", "Dover Priory", "05:05"),
    leg("GT902", "DOVERP", "Dover Priory", "05:10", "2B01", "ZZYZXH", "Zzyzx Halt", "07:00")].join("\r\n");
  const r = G.buildIntegrale([S, D]);
  const look = r.review.find(m => /Location look-up/.test(m));
  assert.ok(look, "a low-confidence read is on the list: " + r.review.join(" | "));
  assert.match(look,
    /^Location look-up: “Lond Br” read as [A-Za-z ]+ \([A-Z]{3}\) — low confidence — at GT901\. Check it\./);
  const none = r.review.find(m => /No code known/.test(m));
  assert.ok(none, "a name nothing knows is on the list: " + r.review.join(" | "));
  assert.equal(none, "No code known for “Zzyzx Halt” at GT902 — printed as ZZY. Check it.");
  assert.ok(!r.review.some(m => /^resolved |^nocode /.test(m)), "and no raw tuples");
});

test("9b. an end-marker miss and a look-up place are timed in HH MM, not raw minutes", () => {
  /* Dover Priory pair to London Bridge, which no end-marker rule covers:
     the note read "DOVER PRIORY 390 to LBG". */
  const S = [HS, srow("DP001", "375/6", 1, "06:00", "DOVERPS", "08:00", "LNDNBDE"),
                 srow("DP002", "375/6", 2, "06:00", "DOVERPS", "08:00", "LNDNBDE")].join("\r\n");
  const D = [HD, ...["DP001", "DP002"].flatMap(d => [
    leg(d, "DOVERPS", "Dover Priory Sidings", "06:00", "5W05", "DOVERP", "Dover Priory", "06:05"),
    leg(d, "DOVERP", "Dover Priory", "06:30", "2W05", "LNDNBDE", "London Bridge", "08:00")])].join("\r\n");
  const r = G.buildIntegrale([S, D]);
  const note = r.reviews.main.find(x => /no rule for which end leads/.test(x.msg));
  assert.ok(note, "the miss is on the list: " + r.reviews.main.map(x => x.msg).join(" | "));
  assert.equal(note.msg, "DOVER PRIORY 06 30 to LBG — no rule for which end leads");
  assert.ok(!r.review.some(m => /\b390\b/.test(m)), "no raw minute count anywhere");
});

test("9c. the AM-only Summary note names the setting, briefly, with a › menu path", async () => {
  // five diagrams each working twice, one Summary line apiece
  const sum = [], det = [];
  for (let i = 1; i <= 5; i++) {
    const d = "GT10" + i;
    sum.push(gsum(d, "375/6", 1, "05:00", "ASHFDNS", "ASHFDNS", "14:10"));
    det.push(gleg(d, "ASHFDNS", "", "05:00", "", "5A0" + i, "ASHFKY", "05:05"),
             gleg(d, "ASHFKY", "05:05", "05:10", "", "2A0" + i, "DOVERP", "06:00"),
             gleg(d, "DOVERP", "06:00", "13:00", "", "2A1" + i, "ASHFKY", "14:00"),
             gleg(d, "ASHFKY", "14:00", "14:05", "", "5A2" + i, "ASHFDNS", "14:10"));
  }
  const res = await G.build([sum.join("\r\n"), det.join("\r\n")]);
  const note = res.review.find(m => /Show diagram sections/.test(m));
  assert.equal(note,
    "This Diagram Summary was exported without “Show diagram sections” ticked, " +
    "so it carries only the morning unit positions. Afternoon formations " +
    "were worked out from the morning ones; any that could not be are named under " +
    "Order to check and may print the wrong way round. In Genius: File › Session " +
    "Settings, tick it, and run the Summary again — or put those right with " +
    "Reverse on the Unit order tab.");
});

test("9d. local order corrections are described as what they are, singular and plural", async () => {
  const one = await G.build([PAIR_SUM, PAIR_DET],
    { orderFix: { "ASHFORD|101,102": ["101", "102"] } });
  assert.ok(one.review.includes(
    "1 order correction made on this computer was used for these books. It is " +
    "listed on the Unit order tab — tell us what it says so it can be built in for everyone."),
    one.review.join(" | "));
  const two = await G.build([PAIR_SUM, PAIR_DET],
    { orderFix: { "ASHFORD|101,102": ["101", "102"], "VICTORIA|901,902": ["902", "901"] } });
  assert.ok(two.review.includes(
    "2 order corrections made on this computer were used for these books. They are " +
    "listed on the Unit order tab — tell us what it says so they can be built in for everyone."),
    two.review.join(" | "));
  assert.ok(two.review.some(m => /^The order correction VICTORIA\|901,902 made on this computer matched nothing/.test(m)),
    "and the one that reached nothing is named: " + two.review.join(" | "));
  assert.ok(!two.review.some(m => /Export from the Rules tab|baked in/.test(m)),
    "nothing sends anybody to an export that does not exist");
});

test("9e. a formation short of its pin takes the order from it", () => {
  const S = [HS, srow("AD951", "375/6", 1, "06:00", "ASHFDNS", "07:20", "DOVERP"),
                 srow("AD952", "375/6", 2, "06:00", "ASHFDNS", "07:20", "DOVERP")].join("\r\n");
  const D = [HD, ...["AD951", "AD952"].flatMap(d => [
    leg(d, "ASHFDNS", "Ashford Down Sidings", "06:00", "5A60", "ASHFKY", "Ashford", "06:10"),
    leg(d, "ASHFKY", "Ashford", "06:20", "2A60", "DOVERP", "Dover Priory", "07:20")])].join("\r\n");
  const r = G.buildIntegrale([S, D],
    { orderFix: { "ASHFORD|951,952,953": ["951", "952", "953"] } });
  /* The pin names one unit more than turned up. It used to be reported as a
     near miss and the order left to the reports; it is used now - somebody
     wrote down which of these leads, and the one that did not run does not
     change that. Ashford reads highest Position first, so the pin is doing
     real work here: unpinned this pair prints 952 first. */
  const secs = r.secsByDay[Object.keys(r.labels)[0]].get("ASHFORD");
  assert.deepEqual(norm(secs[0].units.map(u => u.diag)), ["951", "952"],
    "ordered from the larger formation’s correction");
  const note = r.reviews.main.find(x => /short of the formation/.test(x.msg));
  assert.ok(note, r.reviews.main.map(x => x.msg).join(" | "));
  assert.match(note.msg,
    /^ASHFORD 06 20 \(951\+952\): short of the formation an order was written down for \(951, 952, 953\), so the order of the ones that ARE here is taken from it rather than from the report\.$/);
});

test("9f. Integrale notes pluralise properly and every review item uses an em dash", () => {
  const S = [HS,
    "QQ901,Covered,375/6,,0,10/08/2026 06:00,1,2E05,ASHFDNS,10/08/2026 06:05,ASHFKY,1,,,,,,QQ901,,",
    "QQ902,Covered,465/9,,0,11/08/2026 00:01,,,GRVPKUS,11/08/2026 23:59,GRVPKUS,0,,,,,,QQ902,,",
    "QQ903,Uncovered,395/0,,0,10/08/2026 07:00,1,5D01,RAMSGTD,10/08/2026 07:05,RAMSGTE,2,,,,,,QQ903,,",
    "QQ904,Covered,375/6,,0,10/08/2026 07:00,1,5D02,ASHFDNS,10/08/2026 07:05,ASHFKY,2,,,,,,QQ904,,"].join("\r\n");
  const D = [HD,
    "QQ901,10/08/2026,,1,ASHFDNS,Ashford Down Sidings,06:00:00,,2.00E+05,0,,ASHFKY,Ashford,06:05:00,,",
    "QQ902,11/08/2026,,0,GRVPKUS,Grove Park Up C.H.S.,00:01:00,STABLD,,0,,GRVPKUS,Grove Park Up C.H.S.,00:01:00,,",
    "QQ903,10/08/2026,,2,RAMSGTD,Ramsgate E.M.U.D.,07:00:00,,5D01,0,,RAMSGTE,Ramsgate,07:05:00,,",
    "QQ904,10/08/2026,,2,ASHFDNS,Ashford Down Sidings,,,5D02,0,,ASHFKY,Ashford,07:05:00,,"].join("\r\n");
  const r = G.buildIntegrale([S, D]);
  assert.ok(r.review.includes("1 stable-all-day diagram with no movements left out: QQ902"), r.review.join(" | "));
  /* QQ904's only leg has no start time: it is unreadable, not stable, and
     the note says so by name rather than calling it a diagram that stood
     still all day */
  assert.ok(r.review.some(m =>
    /^1 leg left out — the Start or End Time cell .* \(QQ904 has no readable leg at all, so it is left out\)$/.test(m)),
    r.review.join(" | "));
  assert.ok(r.review.some(m => /^1 headcode recovered from spreadsheet number formatting .* — re-export/.test(m)), r.review.join(" | "));
  assert.ok(r.review.includes("1 of 2 diagrams is marked Uncovered in the plan"), r.review.join(" | "));
  const hyphenated = r.review.filter(m => / - /.test(m) || /\(s\)/.test(m));
  assert.deepEqual(Array.from(hyphenated), [], "no ' - ' and no '(s)' anywhere");
});

test("9g. the whole review list of the shared fixture is free of ' - ' and '(s)'", async () => {
  const res = await G.build([makePdf(SUMMARY_LINES, N.fflate), makePdf(DETAIL_LINES, N.fflate)]);
  const bad = res.review.filter(m => / - /.test(m) || /\(s\)/.test(m));
  assert.deepEqual(Array.from(bad), [], "every item is worded with an em dash");
});

test("10. build() takes a PDF's text already extracted, and builds the same books", async () => {
  const pdfs = [makePdf(SUMMARY_LINES, N.fflate), makePdf(DETAIL_LINES, N.fflate)];
  const fromBytes = await G.build(pdfs);
  const fromText = await G.build(pdfs.map(u8 => ({ pdfText: G.pdfText(u8) })));
  const mixed = await G.build([{ pdfText: G.pdfText(pdfs[0]) }, pdfs[1]]);
  for (const [what, r] of [["text", fromText], ["mixed", mixed]]) {
    assert.deepEqual(norm(r.secsByDay), norm(fromBytes.secsByDay), what + ": mainline");
    assert.deepEqual(norm(r.metroSecs), norm(fromBytes.metroSecs), what + ": metro");
    assert.deepEqual(norm(r.hsSecs), norm(fromBytes.hsSecs), what + ": high speed");
    assert.deepEqual(norm(r.review), norm(fromBytes.review), what + ": review list");
    assert.equal(r.tag, fromBytes.tag, what + ": tag");
  }
  // an object that is not a PDF's text is still refused as a report
  await assert.rejects(() => G.build([{ pdfText: "nothing here" }, pdfs[1]]), /Summary/);
});

test("11. an unallocated working is left blank, not given the diagram's other unit", () => {
  /* A diagram allocated in the morning and not yet in the evening had the
     morning's unit carried down its whole day, so evening departures nobody
     had allocated came out with a unit against them. The rulebook says the
     tool does not invent a unit number and leaves the cell for the depot;
     it is only ever read off the row covering the working being printed. */
  const S = [HS,
    // two workings of one diagram: the morning allocated 465609, the
    // evening left for the planner
    "GT024,Covered,375/6,,0,10/08/2026 06:00,1,2A01,ASHFDNS,10/08/2026 09:00,VICTRIE,10,,465609,,,,GT024,,",
    "GT024,Covered,375/6,,0,10/08/2026 17:12,1,2A40,VICTGCS,10/08/2026 19:00,ASHFDNS,10,,,,,,GT024,,"].join("\r\n");
  const D = [HD,
    leg("GT024", "ASHFDNS", "Ashford Down Sidings", "06:00", "5A01", "ASHFKY", "Ashford", "06:05"),
    leg("GT024", "ASHFKY", "Ashford", "06:10", "2A01", "VICTRIE", "Victoria", "09:00"),
    leg("GT024", "VICTRIE", "Victoria", "09:10", "5A02", "VICTGCS", "Victoria Grosvenor Shed", "09:20"),
    leg("GT024", "VICTGCS", "Victoria Grosvenor Shed", "17:12", "5A40", "VICTRIE", "Victoria", "17:20"),
    leg("GT024", "VICTRIE", "Victoria", "17:30", "2A40", "ASHFKY", "Ashford", "18:50"),
    leg("GT024", "ASHFKY", "Ashford", "18:55", "5A41", "ASHFDNS", "Ashford Down Sidings", "19:00")].join("\r\n");
  const r = G.buildIntegrale([S, D]);
  const unitsAt = () => {
    const out = [];
    for (const [sec, list] of r.secsByDay.M)
      for (const e of list)
        for (const u of e.units)
          out.push(sec + " " + fmt(e) + " = " + JSON.stringify(u.unit || ""));
    return out.sort();
  };
  const rows = Array.from(unitsAt());
  assert.ok(rows.length >= 2, "the fixture built both workings: " + rows.join(" | "));
  const morning = rows.filter(x => /ASHFORD 06/.test(x));
  const evening = rows.filter(x => /VICTORIA 17/.test(x));
  assert.ok(morning.length, "the morning working is on the book: " + rows.join(" | "));
  assert.ok(evening.length, "and so is the evening one: " + rows.join(" | "));
  // the books print the last three digits of the unit number, as 465609 -> 609
  assert.ok(morning.every(x => x.endsWith('"609"')),
    "the allocated morning keeps its unit: " + morning.join(" | "));
  assert.ok(evening.every(x => x.endsWith('""')),
    "the unallocated evening is left blank for the depot: " + evening.join(" | "));
});

test("12. a unit that attaches and stays out carries the rest of the day's miles", () => {
  /* GT116 leaves Ashford at 05+31, is back on the sidings at 06 59 and goes
     out again at 07 46 attached to GT117 - and that departure prints as
     GT117's row, with GT116 named in the attachment note. So the 39 miles of
     the first stint were all the book ever showed of a 455-mile day. A
     working's miles now run to wherever the unit next berths ON THE SHEET,
     and where nothing later of that diagram prints, to the end of its day. */
  const mleg = (d, a, an, at, hc, b, bn, bt, cum) =>
    `${d},10/08/2026,,0,${a},${an},${at}:00,,${hc},${cum},,${b},${bn},${bt}:00,,`;
  const S = [HS,
    srow("GT116", "375/6", 1, "05:31", "ASHFDNS", "06:59", "ASHFDNS"),
    srow("GT116", "375/6", 1, "07:46", "ASHFDNS", "14:05", "VICTGCS"),
    srow("GT117", "375/6", 2, "07:45", "ASHFDNS", "10:10", "VICTGCS")].join("\r\n");
  const D = [HD,
    // out to Maidstone and back to the sidings: 39 miles
    mleg("GT116", "ASHFDNS", "Ashford Down Sidings", "05:31", "5A05", "ASHFKY", "Ashford", "05:35", 2),
    mleg("GT116", "ASHFKY", "Ashford", "05:36", "5A05", "MDSTE", "Maidstone East", "06:04", 20),
    mleg("GT116", "MDSTE", "Maidstone East", "06:18", "2N06", "ASHFKY", "Ashford", "06:49", 38),
    mleg("GT116", "ASHFKY", "Ashford", "06:55", "5N06", "ASHFDNS", "Ashford Down Sidings", "06:59", 39),
    // …then out again on GT117's 07 55 and never berthing again: 246 more
    mleg("GT116", "ASHFDNS", "Ashford Down Sidings", "07:46", "5A18", "ASHFKY", "Ashford", "07:50", 41),
    mleg("GT116", "ASHFKY", "Ashford", "07:55", "2A18", "VICTRIE", "Victoria", "09:36", 120),
    mleg("GT116", "VICTRIE", "Victoria", "09:55", "2N24", "ASHFKY", "Ashford", "11:32", 200),
    mleg("GT116", "ASHFKY", "Ashford", "11:56", "2A34", "VICTRIE", "Victoria", "13:36", 280),
    mleg("GT116", "VICTRIE", "Victoria", "13:55", "5F07", "VICTGCS", "Victoria Grosvenor Shed", "14:05", 285),
    // GT117's day opens by arriving on the sidings to be joined
    mleg("GT117", "ASHFDNS", "Ashford Down Sidings", "07:45", "", "ASHFDNS", "Ashford Down Sidings", "07:45", 0),
    mleg("GT117", "ASHFDNS", "Ashford Down Sidings", "07:46", "5A18", "ASHFKY", "Ashford", "07:50", 2),
    mleg("GT117", "ASHFKY", "Ashford", "07:55", "2A18", "VICTRIE", "Victoria", "09:36", 81),
    mleg("GT117", "VICTRIE", "Victoria", "10:00", "5F09", "VICTGCS", "Victoria Grosvenor Shed", "10:10", 84)]
    .join("\r\n");
  const r = G.buildIntegrale([S, D]);
  const rows = [];
  for (const [sec, list] of r.secsByDay.M)
    for (const e of list)
      for (const u of e.units)
        rows.push({ where: sec + " " + fmt(e), diag: u.diag, mg: u.mg, miles: u.miles });
  const shown = rows.map(x => x.where + " " + x.diag + " mg=" + x.mg).join(" | ");
  const g116 = rows.filter(x => x.diag === "116");
  assert.equal(g116.length, 1,
    "116 prints once, its second departure being GT117's row: " + shown);
  assert.equal(g116[0].mg, 285,
    "and carries the whole day, not the 39 miles of its first stint: " + shown);
  // the diagram that DOES print both halves is untouched: a unit stands
  // still between two stints, so each row still shows its own working
  const g117 = rows.filter(x => x.diag === "117");
  assert.equal(g117.length, 1, "117 prints its one departure: " + shown);
  assert.equal(g117[0].mg, 84, "117 runs its own day: " + shown);
});

test("a unit put away at Grove Park depot reads GP in column D, though its shunt across does not print", async () => {
  /* RM021/022 on the 05/10 reports: out of Faversham at 06 13, into
     Grove Park CSD at 10 21, shunted across to the Up sidings at 14 10 -
     inside the depot fence, so that move is left off - and out on the 5F34
     at 15 18. Column D on the Faversham row was blank; the depot's sheet
     says GP, where the unit is put away. The miles still run to the row
     that prints. */
  const { geniusPairCsv } = await import("./helpers/synth.mjs");
  const st = (code, arr, dep, hc, ev) => ({ code, arr, dep, hc, ev });
  const day = ["RM021", "RM022"].map((code, i) => ({ code, units: "37560" + (i + 1) + ".", pos: i + 1,
    stops: [st("FAVRUPS", "", "06:02", "5G65"), st("FAVRSHM", "06:04", "06:13", "1G65"),
            st("CANONST", "09:36", "09:59", "5J73"), st("GRVPCSD", "10:21", "14:10", "5J01", "#"),
            st("GRVPKUS", "14:34", "15:18", "5F34", "#"), st("CHRX", "15:48", "15:59", "1U38"),
            st("ASHFEBS", "17:30", "", "")] }));
  const p = geniusPairCsv(day);
  const r = await built().GENIUS.build([p.summary, p.detail]);
  const secs = r.secsByDay[Object.keys(r.labels)[0]];
  const fav = (secs.get("FAVERSHAM") || [])[0];
  assert.ok(fav, "the Faversham departure prints: " + [...secs.keys()].join(", "));
  assert.equal(fav.units.map(u => u.am).join(","), "GP,GP", "column D says where it is put away");
  const gp = (secs.get("GROVE PARK") || []).map(e => e.headcode);
  assert.ok(gp.some(h => h && h.startsWith("5F34")), "the 15 18 prints: " + gp.join(", "));
  assert.ok(!gp.some(h => h && h.startsWith("5J01")), "the shunt across the depot does not: " + gp.join(", "));
});

test("a turnround in the Plumstead sidings is not a berthing; a stand there still is", async () => {
  /* SG829 on 21/10: a 376 on a run of 5Z empty moves, in off the 5Z81 at
     09 52 and straight back out on the 5Z82 at 10 02. The mainline book
     carried a Plumstead line for it. SG470 stands in the same sidings from
     10 49 to 17 14 and keeps its line. */
  const { geniusPairCsv } = await import("./helpers/synth.mjs");
  const st = (code, arr, dep, hc, ev) => ({ code, arr, dep, hc, ev });
  const day = [
    { code: "SG829", fleet: "376/0", units: "376001.", pos: 1, stops: [
      st("SLADGUS", "", "06:01", "5B09"), st("CANONST", "08:45", "09:13", "5Z81"),
      st("PLMSTCS", "09:52", "10:02", "5Z82"), st("BRNHRST", "10:21", "10:31", "5Z83"),
      st("SLADGUS", "10:55", "", "")] },
    { code: "SG470", fleet: "465/9", units: "465901.", pos: 1, stops: [
      st("CANONST", "", "10:13", "5E19"), st("PLMSTCS", "10:48", "10:49", "", "#"),
      st("PLMSTCS", "10:49", "17:14", "5B95"), st("CANONST", "17:48", "", "")] },
  ];
  const p = geniusPairCsv(day);
  const r = await built().GENIUS.build([p.summary, p.detail]);
  const k = Object.keys(r.labels)[0];
  const at = (secs, name) => [...(secs[k] || new Map())].filter(([s]) => /PLUMSTEAD/.test(s))
    .flatMap(([, l]) => l.map(e => e.headcode || ""));
  assert.equal(at(r.secsByDay, "PLUMSTEAD").length, 0,
    "no Plumstead line for the 10-minute turnround: " + at(r.secsByDay).join(", "));
  assert.ok(at(r.metroSecs).some(h => h.startsWith("5B95")),
    "the day-long stand still has its departure: " + at(r.metroSecs).join(", "));
});

test("two units on one Position: the number given at this berth stands, the old one takes the other place", async () => {
  /* RM308 and RM917 on 21/10 go into Victoria Grosvenor sidings together
     and come out together. RM308 is put away ('#') and Genius gives it
     Position 1 of a new section as it leaves; RM917's section runs on from
     Ramsgate, still saying Position 1. The order fell to the diagram number
     (308 first); one train of two has one Position 1, so 917 is 2, and
     Victoria reads highest first: 917, then 308. */
  const { geniusPairCsv } = await import("./helpers/synth.mjs");
  const st = (code, arr, dep, hc, ev) => ({ code, arr, dep, hc, ev });
  const run = hash => [
    st("RAMSGTD", "", "08:18", "5W24"), st("VICTRIE", "11:21", "11:29", "5P24"),
    ...(hash ? [st("VICTGCS", "11:35", "11:36", "", "#"), st("VICTGCS", "11:36", "12:32", "5N36")]
             : [st("VICTGCS", "11:35", "12:32", "5N36")]),
    st("VICTRIE", "12:38", "12:55", "2N36"), st("ASHFKY", "14:32", "", "")];
  const day = [
    { code: "RM917", fleet: "375/9", stops: run(false),
      rows: [{ units: "375917.", pos: 1, start: "08:18", from: "RAMSGTD", to: "ASHFKY", end: "14:32" }] },
    { code: "RM308", fleet: "375/3", stops: run(true),
      rows: [{ units: "375308.", pos: 2, start: "08:18", from: "RAMSGTD", to: "VICTGCS", end: "11:35" },
             { units: "375308.", pos: 1, start: "12:32", from: "VICTGCS", to: "ASHFKY", end: "14:32" }] },
  ];
  const p = geniusPairCsv(day);
  const r = await built().GENIUS.build([p.summary, p.detail]);
  const secs = r.secsByDay[Object.keys(r.labels)[0]];
  const vic = (secs.get("VICTORIA") || []).find(e => e.units.length === 2);
  assert.ok(vic, "the Victoria departure prints: " + [...secs.keys()].join(", "));
  assert.equal(vic.units.map(u => u.diag).join(","), "917,308", "917 leads out of Victoria");
  const notes = [];
  const seen = new Set();
  const walk = (o, d) => { if (!o || typeof o !== "object" || seen.has(o) || d > 6) return; seen.add(o);
    if (typeof o.msg === "string") notes.push(o.msg);
    for (const v of (o instanceof Map ? o.values() : Object.values(o))) walk(v, d + 1); };
  walk(r, 0);
  assert.ok(notes.some(m => /917 is taken as Position 2/.test(m)),
    "and the Review list says how it was settled: " + notes.filter(m => /VICTORIA/.test(m)).join(" | "));
  assert.ok(!notes.some(m => /VICTORIA .*same place in the formation/.test(m)),
    "rather than calling it a guess");
});

test("a berth reached in the evening is the PM column's, even when the unit goes out and comes back to it", async () => {
  /* RM013 on 26/10: out of Dover Priory sidings at 06 17 and working all
     day, put away in Ramsgate depot at 22 17 (its first '#'), out again at
     01 08 to Herne Bay and back, finishing in the same depot at 03 05. The
     Dover 06 45 row read RE in the AM column, and the 01+08 row read RE in
     the AM column too: 03 05 is five minutes past the 03 00 start of day,
     and read off the clock face it looked like a morning. Both are the
     night's: RE in the PM column. */
  const { geniusPairCsv } = await import("./helpers/synth.mjs");
  const st = (code, arr, dep, hc, ev) => ({ code, arr, dep, hc, ev });
  const day = [{ code: "RM013", units: "375613.", pos: 1, stops: [
    st("DOVERPS", "", "06:17", "5P14"), st("DOVERP", "06:26", "06:45", "1P14"),
    st("VICTRIE", "08:56", "09:10", "1S14"), st("DOVERP", "11:17", "12:11", "1P36"),
    st("VICTRIE", "14:21", "14:40", "1S36"), st("RAMSGTE", "16:41", "16:46", "2W77"),
    st("CHRX", "19:24", "19:34", "2R62"), st("RAMSGTE", "21:47", "21:54", "5R62"),
    st("RAMSGTD", "22:16", "22:17", "", "#"), st("RAMSGTD", "22:17", "01:08", "5U72"),
    st("HRNEBAY", "01:43", "02:10", "2S72"), st("RAMSGTE", "02:38", "02:43", "5S72"),
    st("RAMSGTD", "03:05", "", "")] }];
  const p = geniusPairCsv(day);
  const r = await built().GENIUS.build([p.summary, p.detail]);
  const secs = r.secsByDay[Object.keys(r.labels)[0]];
  const row = (sec, hc) => (secs.get(sec) || []).find(e => (e.headcode || "").startsWith(hc));
  const dover = row("DOVER PRIORY", "1P14"), late = row("RAMSGATE", "5U72");
  assert.ok(dover && late, "both rows print: " + [...secs.keys()].join(", "));
  const cols = e => e.units.map(u => (u.am || "-") + "/" + (u.pm || "-") + "/" + u.ends).join(",");
  assert.equal(cols(dover), "-/RE/RE PM", "the morning row: no AM berth, RE at night");
  assert.equal(cols(late), "-/RE/RE PM", "and the 01+08 back to the depot ends the night, not a morning");
});

test("the Metro sheet's ENDS is each row's own: back in for the morning is AM, the night's is PM", async () => {
  /* ENDS was read off the whole diagram - where it finished, and in which
     half of the day - so a unit that came back into a depot after the
     morning peak and went out again for the evening read PM on its morning
     row too, and the Metro sheets showed nothing but PM. Each row now says
     where the unit goes in next: before 14:00 is its morning arrival (GPU
     AM), and a row whose next berth is later than that reads where the unit
     finishes the night (SG PM) - the AM and PM columns of the berthing
     books, written the depot's way. */
  const { geniusPairCsv } = await import("./helpers/synth.mjs");
  const st = (code, arr, dep, hc, ev) => ({ code, arr, dep, hc, ev });
  const day = [
    { code: "SG203", fleet: "465/9", units: "465901.", pos: 1, stops: [
      st("SLADEGD", "", "06:01", "5B09"), st("CHRX", "06:50", "07:00", "2B09"),
      st("GRVPKUS", "08:40", "16:20", "5F34", "#"), st("CHRX", "16:50", "17:00", "2F34"),
      st("SLADEGD", "18:30", "", "")] },
    { code: "SG204", fleet: "465/9", units: "465902.", pos: 1, stops: [
      st("SLADEGD", "", "06:11", "5B11"), st("CHRX", "07:00", "07:10", "2B11"),
      st("GRVPCSD", "14:30", "17:10", "5F36", "#"), st("CHRX", "17:40", "17:50", "2F36"),
      st("SLADGUS", "20:05", "", "")] },
  ];
  const p = geniusPairCsv(day);
  const r = await built().GENIUS.build([p.summary, p.detail]);
  const secs = r.metroSecs[Object.keys(r.labels)[0]] || new Map();
  const row = (sec, hc) => (secs.get(sec) || []).find(e => (e.headcode || "").startsWith(hc));
  const ends = (sec, hc) => { const e = row(sec, hc); return e ? e.units.map(u => u.ends).join(",") : "(no row)"; };
  assert.equal(ends("SLADE GREEN", "5B09"), "GPU AM",
    "203 is back in the Grove Park up sidings at 08 40: its morning row ends GPU AM");
  assert.equal(ends("GROVE PARK", "5F34"), "SG PM", "and its evening row ends the night at Slade Green");
  assert.equal(ends("SLADE GREEN", "5B11"), "SGU PM",
    "204 is not back in until 14 30, so its morning row reads where it finishes the night");
  assert.equal(ends("GROVE PARK", "5F36"), "SGU PM");
});

/* ---- the first week of the December 2026 timetable ----
   What the depot marked up on the 14-18/12 sheets. The diagram numbers were
   given to different work on Sunday 13/12, so what holds has to be a rule of
   the road the train takes and not a list of numbers. */
const st5 = (code, arr, dep, hc, ev) => ({ code, arr, dep, hc, ev });
const built5 = async (day, date = "15/12/26") => {
  const { geniusPairCsv } = await import("./helpers/synth.mjs");
  const p = geniusPairCsv(day), on = s => s.replaceAll("03/08/26", date);
  return G.build([on(p.summary), on(p.detail)]);
};
const order5 = (r, sec, hc) => {
  const e = (r.secsByDay[Object.keys(r.labels)[0]].get(sec) || []).find(x => (x.headcode || "").startsWith(hc) || fmt(x) === hc);
  return e ? e.units.map(u => u.diag).join("/") : "(no row)";
};
const DVP_0522 = [st5("ASHFDNS", "", "04:45", "5R02"), st5("ASHFDYW", "04:56", "05:05", "5R02"),
  st5("ASHFKY", "05:10", "05:22", "2R02"), st5("DOVERP", "05:51", "06:08", "2W89"),
  st5("ASHFKY", "06:40", "06:46", "2W89"), st5("CANONST", "08:08", "08:30", "5J89"),
  st5("GRVPCSD", "08:57", "15:55", "5F85", "#"), st5("CANONST", "16:17", "16:41", "1G85"),
  st5("DOVERP", "18:41", "", "")];
const secs2 = (am, pm) => [
  { units: "", pos: am, start: "04:45", from: "ASHFDNS", to: "GRVPCSD", end: "08:57" },
  { units: "", pos: pm, start: "15:55", from: "GRVPCSD", to: "DOVERP", end: "18:41" }];

test("Ashford Down Sidings to Dover reads lowest Position first, and to London highest", async () => {
  /* RM301 leads RM901 to Dover on a Friday and RM901 leads the three of them
     the rest of the week: Position 1 both times. A correction from the summer
     timetable covered the pair as two of its three and printed 901 first. */
  const fri = await built5([{ code: "RM301", fleet: "375/3", stops: DVP_0522, rows: secs2(1, 2) },
                            { code: "RM901", fleet: "375/9", stops: DVP_0522, rows: secs2(2, 1) }], "18/12/26");
  assert.equal(order5(fri, "ASHFORD", "05 22"), "301/901", "901 is the rear unit to Dover");
  assert.equal(order5(fri, "GROVE PARK", "15+55"), "901/301", "and leads out of Grove Park, as it was put right by hand");
  const tue = await built5([{ code: "RM901", fleet: "375/9", stops: DVP_0522, rows: secs2(1, 3) },
                            { code: "RM902", fleet: "375/9", stops: DVP_0522, rows: secs2(2, 2) },
                            { code: "RM301", fleet: "375/3", stops: DVP_0522, rows: secs2(3, 1) }]);
  assert.equal(order5(tue, "ASHFORD", "05 22"), "901/902/301");
  assert.equal(order5(tue, "GROVE PARK", "15+55"), "301/902/901");
  const up = ["GT107", "GT108"].map((code, i) => ({ code, fleet: "377/5", pos: i + 1, stops: [
    st5("ASHFDNS", "", "06:20", "5A10"), st5("ASHFKY", "06:30", "06:40", "2A10"), st5("CHRX", "08:10", "", "")] }));
  assert.equal(order5(await built5(up), "ASHFORD", "06 40"), "108/107", "for London the section's rule stands");
});

test("the corrections for the old timetable stop with it", async () => {
  const day = [{ code: "RM301", fleet: "375/3", stops: DVP_0522, rows: secs2(1, 2) },
               { code: "RM901", fleet: "375/9", stops: DVP_0522, rows: secs2(2, 1) }];
  const before = await built5(day, "11/12/26"), after = await built5(day, "18/12/26");
  assert.equal(order5(before, "GROVE PARK", "15+55"), "301/901", "a date in the old one still has them");
  assert.equal(order5(after, "GROVE PARK", "15+55"), "901/301", "one in the new one goes by the reports");
  assert.deepEqual(Object.keys(after.rules.shipped), [], "and the Rules tab lists none in force");
  // a correction made on this computer is somebody's own, whatever the date
  const { geniusPairCsv } = await import("./helpers/synth.mjs");
  const p = geniusPairCsv(day), on = s => s.replaceAll("03/08/26", "18/12/26");
  const mine = await G.build([on(p.summary), on(p.detail)], { orderFix: { "GROVE PARK|301,901": ["301", "901"] } });
  assert.equal(order5(mine, "GROVE PARK", "15+55"), "301/901");
});

test("out through the Grove Park Up Headshunt the formation leaves the other way round", async () => {
  // SG814/815 on the 5S07: SG815 leads to Orpington. Straight out of the same road, Position 1 leads.
  const via = ["SG814", "SG815"].map((code, i) => ({ code, fleet: "376/0", pos: i + 1, stops: [
    st5("GRVPKUS", "", "05:12", "5S07"), st5("GRVPUHS", "05:16", "05:25", "5S07"), st5("GRVPK", "05:31", "05:31", "5S07"),
    st5("ORPNGTN", "05:40", "05:54", "2F07"), st5("CANONST", "06:29", "", "")] }));
  assert.equal(order5(await built5(via), "GROVE PARK", "5S07"), "815/814");
  const straight = ["SG816", "SG817"].map((code, i) => ({ code, fleet: "376/0", pos: i + 1, stops: [
    st5("GRVPKUS", "", "05:22", "5V12"), st5("NWCROSS", "05:36", "05:50", "5V13"), st5("HAYS", "06:20", "", "")] }));
  assert.equal(order5(await built5(straight), "GROVE PARK", "5V12"), "816/817");
});

test("over Bramdean Crossover, or through the country end extension, the unit leading to Orpington is first", async () => {
  /* SG803/804 and SG817/818: the unit leading to Orpington was in position 2.
     The 5S02 on 15/12 is the shape: off the shed at 05 06, 05 11 to 05 20 on
     the crossover, back through Grove Park. */
  const pair = (a, b, stops) => [a, b].map((code, i) => ({ code, fleet: "376/0", pos: i + 1, stops }));
  const orp = [st5("ORPNGTN", "05:30", "05:45", "2F02"), st5("CANONST", "06:20", "", "")];
  const bram = [st5("GRVPCSD", "", "05:06", "5S02"), st5("BRAMCRX", "05:11", "05:20", "5S02")];
  const platform = st5("GRVPK", "05:24", "05:24", "5S02");
  const r = await built5(pair("SG803", "SG804", [...bram, platform, ...orp]));
  assert.equal(order5(r, "GROVE PARK", "5S02"), "804/803");
  const row = r.secsByDay[Object.keys(r.labels)[0]].get("GROVE PARK")[0];
  assert.equal(fmt(row), "05+06", "still timed off the shed");
  assert.equal(order5(await built5(pair("SG817", "SG818", [...bram, ...orp])), "GROVE PARK", "5S02"), "818/817",
    "and when the report leaves out the pass through the platform");
  assert.equal(order5(await built5(pair("SG803", "SG804", [st5("GRVPCSD", "", "05:06", "5S02"),
    st5("GRVPDCE", "05:11", "05:20", "5S02"), platform, ...orp])), "GROVE PARK", "5S02"), "804/803");
  // the Metro sheet the same: the leading unit first, turned or straight out
  const metro = async stops => {
    const m = await built5(pair("SG717", "SG718", stops).map(d => ({ ...d, fleet: "707/0" })));
    return m.metroSecs[Object.keys(m.labels)[0]].get("GROVE PARK")[0].units.map(u => u.diag).join("/");
  };
  assert.equal(await metro([...bram, platform, ...orp]), "718/717");
  assert.equal(await metro([st5("GRVPCSD", "", "04:55", "5F91"), st5("HTHRGRN", "05:16", "05:20", "2F91"),
    st5("CANONST", "05:40", "", "")]), "717/718", "straight out to London, Position 1 leads");
});

test("out of Slade Green the unit leading the way the train is heading is first, headshunt allowed for", async () => {
  /* Position 1 leads off the depot to London and to Dartford, and through the
     platform: 713(1) all the way on Sunday 20/12's prints. Only the East
     Headshunt turns a train: 421(1)\422(2) in, 422(1)\421(2) out. */
  const ways = {
    "5C05": [[st5("SLADGEH", "05:27", "05:34", "5C05"), st5("BRNHRST", "05:41", "05:46", "2C05")], "2/1"],
    "5B07": [[st5("SLADEGN", "05:30", "05:36", "2B07"), st5("WOLWCHA", "05:50", "05:51", "2B07")], "1/2"],
    "5L14": [[st5("DARTFD", "05:36", "05:45", "2D14")], "1/2"] };
  for (const [fleet, a, b] of [["465/9", "SG466", "SG467"], ["376/0", "SG821", "SG822"]])
    for (const [hc, [stops, want]] of Object.entries(ways)) {
      const r = await built5([a, b].map((code, i) => ({ code, fleet, pos: i + 1, stops: [
        st5("SLADEGD", "", "05:25", hc), ...stops, st5("CANONST", "06:40", "", "")] })), "30/12/26");
      const k = Object.keys(r.labels)[0], book = fleet === "376/0" ? r.secsByDay[k] : r.metroSecs[k];
      const got = book.get("SLADE GREEN")[0].units.map(u => "SG" + u.diag);
      assert.equal(got.map(d => d === a ? 1 : 2).join("/"), want, fleet + " " + hc);
    }
});

test("an empty run home prints where the unit was put away, and not where it only waited", async () => {
  const run = async (fleet, code, stops) => {
    const r = await built5([{ code, fleet, pos: 1, stops }], "30/12/26");
    const k = Object.keys(r.labels)[0], secs = fleet === "395/0" ? r.hsSecs[k] : r.secsByDay[k];
    return [...secs].flatMap(([s, l]) => l.map(e => s + " " + (e.headcode || "").slice(0, 4)));
  };
  // SG803 on 30/12: the 2E77 into Dartford, 18 minutes in the Up Sidings with a "#", home on the 5D77
  const dart = await run("376/0", "SG803", [st5("GRVPCSD", "", "07:19", "5S15"), st5("CANONST", "08:32", "22:52", "2E77"),
    st5("DARTFD", "23:46", "23:50", "5E77"), st5("DARTFUS", "23:53", "23:53", "", "#"), st5("DARTFUS", "23:53", "00:11", "5D77"),
    st5("SIDCUP", "00:23", "00:23", "5D77"), st5("GRVPCSD", "00:48", "", "")]);
  assert.ok(!dart.some(x => x.startsWith("DARTFORD")), dart.join(", "));
  // Ramsgate depot, then the 5W31 to Ashford
  const ram = (arr, dep, ev) => run("395/0", "AZ907", [st5("RAMSGTD", "", "05:49", "5J11"), st5("STPANCI", "08:00", "19:00", "1J58"),
    st5("RAMSGTE", "20:55", "21:00", "5J58"), ...(ev ? [st5("RAMSGTD", arr, arr, "", ev)] : []), st5("RAMSGTD", arr, dep, "5W31"),
    st5("ASHFDYW", "23:02", "23:02", "5W31"), st5("ASHFDNS", "23:17", "", "")]);
  const five = l => l.filter(x => x === "RAMSGATE 5W31").length;
  assert.equal(five(await ram("21:13", "22:25", "#")), 1, "72 minutes");
  // AZ906 on 30/12: a marked stand in a DEPOT is put away at 57 minutes.
  // The unmarked long stand (AZ907 on 18/12) is genius.test.mjs's.
  assert.equal(five(await ram("21:28", "22:25", "#")), 1, "57 minutes, marked");
});

test("a unit that starts its day in a siding and only runs home empty is listed", async () => {
  /* RM054 on 30/12: the Tonbridge Jubilee sidings, then the 21+40 to Ashford.
     SG721/722 the same at Orpington. The marked diagram is there so the
     report carries the activity column, which the rule needs. */
  const marked = { code: "RM001", pos: 1, stops: [st5("RAMSGTD", "", "05:10", "5R01"), st5("VICTRIE", "07:10", "18:10", "1S50"),
    st5("RAMSGTD", "20:45", "20:46", "", "#"), st5("RAMSGTD", "20:46", "21:30", "5R02"), st5("RAMSGTE", "21:40", "", "")] };
  const r = await built5([marked, { code: "RM054", pos: 1, stops: [st5("TONBPMY", "", "21:36", "5R96"),
    { ...st5("TONBDG", "21:40", "21:40", "5R96"), name: "Tonbridge" }, st5("ASHFKY", "22:03", "22:10", "5R96"), st5("ASHFDNS", "22:33", "", "")] },
    ...["SG721", "SG722"].map((code, i) => ({ code, fleet: "707/0", pos: i + 1, stops: [st5("ORPNDSG", "", "16:59", "5F77"),
      st5("GRVPK", "17:24", "17:24", "5F77"), st5("GRVPCSD", "17:39", "", "")] }))], "30/12/26");
  const k = Object.keys(r.labels)[0], ton = r.secsByDay[k].get("TONBRIDGE");
  assert.ok(ton, "a Tonbridge page: " + [...r.secsByDay[k].keys()].join(", "));
  assert.equal(ton.map(e => fmt(e) + " " + e.dest + " " + e.units.map(u => u.diag + "/" + u.pm)).join(), "21+40 AFK 054/AFK");
  const N = built(), sheet = N.SHEETS_METRO.sheetsFor(r.metroSecs, r.labels, ["ORPINGTON"]).find(s => s.name === "ORPINGTON");
  const cells = Array.from(sheet.layout.cells).map(c => String(c.v));
  assert.ok(cells.includes("SG721") && cells.includes("16+59"), cells.join(" | "));
  assert.ok(cells.includes("GROVE PARK") && !cells.includes("GPD"), "the destination in full: " + cells.join(" | "));
});

test("the front unit is worked out from the Positions and the changes of ends since", async () => {
  /* The depot's list for 31/12, on that day's reports. Every one is a train
     the location's own direction had the wrong way round: it was going the
     other way, came off other sidings, or had been out and back first. */
  const lead = async (sec, hc, a, b, stops, rows) => {
    const r = await built5([a, b].map((code, i) => ({ code, pos: i + 1, stops, ...(rows ? { rows: rows(i) } : {}) })), "31/12/26");
    return order5(r, sec, hc);
  };
  const cst = st5("CANONST", "10:30", "", "");
  assert.equal(await lead("ASHFORD", "5A70", "GT117", "GT118", [st5("ASHFEBS", "", "09:34", "5A70"),
    st5("ASHFKY", "09:38", "09:42", "5A70"), st5("MSTONEE", "10:09", "10:14", "1U70"), cst]), "117/118", "East Sidings to London, straight through");
  assert.equal(await lead("ASHFORD", "2R04", "RM010", "RM011", [st5("ASHFUPS", "", "06:16", "5W05"),
    st5("ASHFKY", "06:18", "06:25", "2R04"), st5("DOVERP", "06:55", "07:28", "2W18"), cst]), "011/010", "Up Sidings to Dover, turns in the platform");
  assert.equal(await lead("TONBRIDGE", "2E07", "RM053", "RM054", [st5("TONBDMS", "", "05:24", "5E07"),
    st5("TONBDG", "05:26", "05:31", "2E07"), st5("TUNWELL", "05:40", "05:50", "5H07"), cst]), "053/054", "Tonbridge sidings to the coast, straight through");
  assert.equal(await lead("VICTORIA", "2K06", "RM056", "RM057", [st5("VICTRIE", "", "05:42", "2K06"),
    st5("NUNHEAD", "05:55", "05:55", "2K06"), st5("FAVRSHM", "07:25", "07:26", "2K06"), cst]), "056/057", "starts in the platform");
  assert.equal(await lead("HASTINGS", "1H64", "RM027", "RM028", [st5("HASTING", "", "07:28", "5H64"), st5("HASTPSD", "07:32", "07:39", "5H64"),
    st5("HASTING", "07:43", "07:46", "1H64"), st5("BATTLE", "08:06", "08:07", "1H64"), cst]), "028/027", "out to the Park Sidings and back");
  // not on the list: the empty to Ramsgate that runs through the yard without stopping
  assert.equal(await lead("ASHFORD", "5R16", "RM003", "RM004", [st5("ASHFDNS", "", "05:43", "5R16"), st5("ASHFDYW", "05:54", "05:54", "5R16"),
    st5("CNTBW", "06:11", "06:11", "5R16"), st5("RAMSGTE", "06:29", "06:42", "2W16"), cst]), "003/004");
  // Victoria's sidings still turn in the terminus
  assert.equal(await lead("VICTORIA", "5K08", "RM056", "RM057", [st5("VICTGCS", "", "05:30", "5K08"), st5("VICTRIE", "05:36", "05:42", "2K08"),
    st5("NUNHEAD", "05:55", "05:55", "2K08"), st5("FAVRSHM", "07:25", "07:26", "2K08"), cst]), "057/056");
});

test("the Metro sheet works out the front unit the same way", async () => {
  const lead = async (sec, hc, a, b, stops) => {
    const r = await built5([a, b].map((code, i) => ({ code, fleet: "465/9", pos: i + 1, stops })), "31/12/26");
    const e = (r.metroSecs[Object.keys(r.labels)[0]].get(sec) || []).find(x => (x.headcode || "").startsWith(hc));
    return e ? e.units.map(u => u.diag).join("/") : "(no row)";
  };
  const end = st5("CANONST", "10:30", "", "");
  assert.equal(await lead("CHARING CROSS", "2N10", "SG703", "SG704", [st5("CHRX", "", "05:50", "2N10"),
    st5("SIDCUP", "06:25", "06:26", "2N10"), st5("GRVSEND", "07:03", "07:20", "1D10"), end]), "703/704", "starts its day there");
  assert.equal(await lead("DARTFORD", "5U52", "SG405", "SG406", [st5("DARTFUS", "", "05:26", "5U52"), st5("DARTFD", "05:29", "05:31", "2U52"),
    st5("SLADEGN", "05:36", "05:37", "2U52"), end]), "405/406", "off the Dartford sidings to London, straight through");
  assert.equal(await lead("ORPINGTON", "5F91", "SG453", "SG454", [st5("ORPNDSG", "", "05:08", "5F91"), st5("ORPNGTN", "05:12", "05:22", "2F91"),
    st5("GRVPK", "05:34", "05:35", "2F91"), end]), "454/453", "off the Orpington sidings to London, turns in the platform");
  assert.equal(await lead("VICTORIA", "2D20", "SG425", "SG426", [st5("VICTGCS", "", "05:10", "5V20"), st5("VICTRIE", "05:16", "05:27", "2D20"),
    st5("BCKNHMJ", "05:50", "05:51", "2D20"), end]), "426/425", "Victoria's sidings turn in the terminus");
});

test("Positions given in the morning are carried through Grove Park, whichever end the train leaves by", async () => {
  /* RM908/909 on 31/12: Positions given at Ramsgate at 05 33 and not again at
     Grove Park. On 30/12 the same train got fresh ones there, swapped. */
  const run = async (from, on) => {
    const r = await built5(["RM908", "RM909"].map((code, i) => ({ code, fleet: "375/9", pos: i + 1, stops: [
      st5("ASHFEBS", "", "05:33", "5G69"), st5("ASHFKY", "05:38", "05:45", "1G69"), ...from,
      st5("GRVPCSD", "08:33", "09:02", on[0].hc), ...on] })), "31/12/26");
    return order5(r, "GROVE PARK", on[0].hc);
  };
  const london = [st5("TONBDG", "06:20", "06:21", "1G69"), st5("CANONST", "07:58", "08:10", "5J69")];
  const north = [st5("NUNHEAD", "09:31", "09:31", "5Y70"), st5("VICTRIE", "09:45", "", "")];
  const south = [st5("ORPNGTN", "09:15", "09:15", "5Y71"), st5("TONBDG", "09:40", "", "")];
  assert.equal(await run(london, north), "908/909", "in from London and out to London: Cannon Street and the shed, two turns");
  assert.equal(await run(london, south), "909/908", "in from London and out to Orpington: straight through the shed, one turn");
});

test("off the Faversham Up Sidings to Margate the pair turns in the platform", async () => {
  /* RM018/019 on the 06 30 of 30/12. Saturday 19/12's prints have the same
     train: 8(1)\9(2) out of the sidings, 9(1)\8(2) out of the platform. */
  const to = async (...rest) => built5(["RM018", "RM019"].map((code, i) => ({ code, pos: i + 1, stops: [
    st5("FAVRUPS", "", "06:18", "5U02"), { ...st5("FAVRSHM", "06:20", "06:30", "2U02"), name: "Faversham" }, ...rest] })), "30/12/26");
  const r = await to(st5("MARGATE", "07:02", "07:03", "2U02"), st5("RAMSGTE", "07:16", "07:53", "1P18"), st5("VICTRIE", "09:51", "", ""));
  assert.equal(order5(r, "FAVERSHAM", "2U02"), "019/018");
  assert.doesNotMatch(JSON.stringify(r.reviews), /does not have a side for/, "and it is not a question for review any more");
  // the other way, towards Gillingham, runs straight through
  assert.equal(order5(await to(st5("GLNGHMK", "06:55", "06:56", "2U02"), st5("VICTRIE", "08:01", "", "")), "FAVERSHAM", "2U02"), "018/019");
});

test("Tonbridge to Hastings reads lowest Position first", async () => {
  // RM035/036 on the 05+08: both days' sheets were put right to 036 first
  const day = [["RM035", 2], ["RM036", 1]].map(([code, pos]) => ({ code, pos, stops: [
    st5("TONBDG", "", "05:08", "5H59"), st5("TUNWELL", "05:15", "05:15", "5H59"), st5("HASTING", "05:52", "06:45", "1H60"),
    st5("CHRX", "08:36", "", "")] }));
  assert.equal(order5(await built5(day), "TONBRIDGE", "5H59"), "036/035");
});

test("a unit into Victoria for the morning and out again late finishes where the late working leaves it", async () => {
  /* Still on the berth at 20 00, so it was taken for the night's and the PM
     column said VIC. It is the morning's berth, and the AM column says so. */
  const late = [{ code: "RM045", pos: 1, stops: [
    st5("RAMSGTE", "", "06:20", "1P20"), st5("VICTRIE", "08:40", "08:55", "5P20"),
    st5("VICTGCS", "09:20", "21:50", "5S90", "#"), st5("VICTRIE", "21:56", "22:10", "2S90"),
    st5("FAVRSHM", "23:40", "23:45", "5S90"), st5("FAVRUPS", "23:48", "", "")] }];
  const r = await built5(late), secs = r.secsByDay[Object.keys(r.labels)[0]];
  const u = sec => (secs.get(sec) || []).map(e => (e.units[0].am || "-") + "/" + (e.units[0].pm || "-")).join();
  assert.equal(u("RAMSGATE"), "VIC/FAV", "AM Victoria, PM Faversham");
  assert.equal(u("VICTORIA"), "-/FAV");
});

test("a unit waiting at Victoria in the evening for a late train finishes where the train leaves it", async () => {
  /* GT123/124 on Saturday 19/12: into the sidings at 20+36, out at 22+17 for
     the 22 40 to Ramsgate, and the depot changed the VIC by hand. */
  const night = async stops => {
    const r = await built5([{ code: "RM045", pos: 1, stops }]);
    const u = r.secsByDay[Object.keys(r.labels)[0]].get("DOVER PRIORY")[0].units[0];
    return (u.am || "-") + "/" + (u.pm || "-");
  };
  const toVic = [st5("DOVERP", "", "06:20", "1P20"), st5("VICTRIE", "20:20", "20:28", "5P20")];
  const home = [st5("RAMSGTE", "00:40", "00:50", "5S90"), st5("RAMSGTD", "01:04", "", "")];
  assert.equal(await night([...toVic, st5("VICTGCS", "20:36", "22:17", "5S68", "#"),
    st5("VICTRIE", "22:23", "22:40", "1S68"), ...home]), "-/RE",
    "it works the 22 40, so the night is Ramsgate's, and VIC is not its morning berth either");
  // Ramsgate depot is not Victoria: RM301 stands there from 20 32, works the
  // 22 42 to Gillingham, and the depot's own sheets read RE
  assert.equal(await night([st5("DOVERP", "", "06:20", "1P20"), st5("RAMSGTE", "20:20", "20:25", "5P20"),
    st5("RAMSGTD", "20:32", "22:20", "5U80", "#"), st5("RAMSGTE", "22:30", "22:42", "2U80"),
    st5("GLNGHMK", "00:20", "00:25", "5U80"), st5("GLNGDEP", "00:30", "", "")]), "-/RE");
});

test("put away at Ramsgate depot and run home empty: RE until it goes, AFK on that line", async () => {
  /* RM901 on Friday 18/12: off Grove Park at 15+55, in Ramsgate depot from
     20 34, out empty to Ashford on the 23+10. The depot's ruling: RE on the
     Grove Park sheet, AFK on the Ramsgate one. */
  const day = async (depot, home) => {
    const r = await built5([{ code: "RM901", pos: 1, stops: [
      st5("GRVPKUS", "", "15:55", "5F85"), st5("CANONST", "16:25", "16:40", "1R85"),
      st5("RAMSGTE", "19:00", "20:25", "5R85"), st5(depot, "20:34", "23:10", "5W54", "#"),
      st5("ASHFDYW", "23:48", "23:50", "5W54"), st5(home, "23:59", "", "")] }]);
    const secs = r.secsByDay[Object.keys(r.labels)[0]];
    return [...secs].flatMap(([sec, list]) => list.map(e =>
      sec + " " + (e.units[0].am || "-") + "/" + (e.units[0].pm || "-")));
  };
  const ram = await day("RAMSGTD", "ASHFDNS");
  assert.ok(ram.includes("GROVE PARK -/RE"), ram.join(", "));
  assert.ok(ram.includes("RAMSGATE -/AFK"), ram.join(", "));
  // anywhere else, an empty run out of the area is the unit going home
  const east = await day("ASHFEBS", "FLKSETR");
  assert.ok(east.includes("GROVE PARK -/FKE"), east.join(", "));
});

test("a Summary without diagram sections: the afternoon is worked out from the morning, or named", async () => {
  /* Wednesday 16/12 and Friday 18/12 were exported without "Show diagram
     sections", so every unit had its morning Position all day and most of
     Grove Park's afternoon printed the wrong way round. GT111/112: into
     Cannon Street, out to the depot, back out to Cannon Street - two turns,
     so the order they left Ashford in. RM301/901 go by Dover as well: three. */
  const run = (hc1, hc2, out) => [st5("ASHFDNS", "", out, hc1), st5("ASHFKY", "06:50", "07:10", hc2),
    st5("TONBDG", "07:44", "07:46", hc2), st5("GRVPK", "08:11", "08:11", hc2), st5("CANONST", "08:31", "08:42", "5J61"),
    st5("GRVPCSD", "09:16", "17:30", "5F81", "#"), st5("CANONST", "17:57", "18:11", "1G91"), st5("RAMSGTE", "20:15", "", "")];
  const one = (code, pos, stops, fleet) => ({ code, pos, stops, fleet });
  const mixed = (hc, from) => [st5(from, "", "05:30", hc), st5("CHRX", "08:00", "08:30", "5J70"),
    st5("GRVPKDS", "09:00", "16:59", "5F95", "#"), st5("CANONST", "17:20", "17:40", "1H95"), st5("TONBDG", "18:30", "", "")];
  const r = await built5([
    one("GT111", 1, run("5W91", "1W91", "06:42"), "377/5"), one("GT112", 2, run("5W91", "1W91", "06:42"), "377/5"),
    one("RM301", 1, DVP_0522, "375/3"), one("RM901", 2, DVP_0522, "375/9"),
    one("RM014", 1, mixed("2X14", "DOVERP")), one("RM911", 1, mixed("2X11", "RAMSGTE"), "375/9")], "18/12/26");
  assert.equal(r.amOnly, true, "the page is told, so the status line can say it");
  assert.equal(order5(r, "ASHFORD", "07 10"), "112/111");
  assert.equal(order5(r, "GROVE PARK", "17+30"), "112/111", "two turns: as they left Ashford");
  assert.equal(order5(r, "ASHFORD", "05 22"), "301/901");
  assert.equal(order5(r, "GROVE PARK", "15+55"), "901/301", "three turns: the other way up");
  // two units that were never one train until now: nothing to work it out from
  const unsure = r.review.filter(m => /cannot be worked out/.test(m));
  assert.equal(unsure.length, 1, unsure.join(" | "));
  assert.match(unsure[0], /^GROVE PARK 16\+59 \((014\+911|911\+014)\)/);
});
