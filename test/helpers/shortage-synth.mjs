/* Synthetic reports for the shortages and variations road.

   A day of three diagrams, shaped like the real 18/09 pair:

     RM301  a 3-car diagram (375/3) carrying a 4-car - a LENGTH case
     RM901  a 375/9 diagram carrying the 3-car RM301 was planned to have,
            on the same working - so the cars are all there and only their
            order is wrong: the depot calls that 3 CAR WRONG END. It picks
            up a 4-car in the afternoon, which is the trap
     RM002  a plain 375 diagram carrying a 375/9 - a FLEET mismatch, on its
            own, so it lands in the lower section
     RM903  a 375/9 diagram carrying a 3-car with nothing swapped the other
            way, so the train really is a car short: that IS a length
            difference and has to keep reading as one
     RM302  a 3-car diagram carrying a 4-car, in a formation of THREE with
     RM905  which planned a 4-car and got the 3-car - and Position 2 of 3,
     RM906  so the 3-car is standing in the middle. That is INTER VICE END
            rather than WRONG END, and the POS column is the only place it
            can be read: RM906 has no mismatch of its own and so no
            Operating Report line at all, but it is still in the formation

   The Operating Report is written as the PDF's text comes out: columns
   split on runs of two spaces or more. The Diagram Detail is given twice,
   once in that shape and once as the CSV export, because the road reads
   either and the two have to land on the same list. */

export const OPERATING_LINES = [
  "Page:  Page 1 of 1",
  "GENIUS  Control  :SouthEastern Trains  OPERATING REPORT",
  "Print Date:September 18, 2026",
  "Controller:NA  Signon:DFINCH  Name:Declan Finch  Time:  05:30",
  "Operating Report for:Depot RM, Owning Ctrl NE, 18/09/26 to 19/09/26. ",
  "DIAGRAM  DATE  FROM  DEP.  ARR.  TO  TRAINID  DEPOT  PLANNED  ALLOCATED  RESOURCE  OWNING   DISCREPANCY",
  "CTRL",
  "RM301  18/09/26  ASHFDNS  04:45  05:10  ASHFKY  5R02BA  RM  375/3  375/7  375713  NE  Fleet mismatch.",
  "RM301  18/09/26  ASHFKY  05:22  05:51  DOVERP  2R02BA  RM  375/3  375/7  375713  NE  Fleet mismatch.",
  "RM901  18/09/26  ASHFDNS  04:45  05:10  ASHFKY  5R02BA  RM  375/9  375/3  375303  NE  Fleet mismatch.",
  "RM901  18/09/26  ASHFKY  05:22  05:51  DOVERP  2R02BA  RM  375/9  375/3  375303  NE  Fleet mismatch.",
  // and a different unit on it from the afternoon, which is the trap: the
  // diagram’s LAST allocation is a 4-car, so a check that looks only there
  // never sees the 3-car it had on the morning working with RM301
  "RM901  18/09/26  DOVERP  15:49  16:15  CANONST  5F85BA  RM  375/9  375/8  375801  NE  Fleet mismatch.",
  "RM002  18/09/26  ASHFDNS  05:23  05:46  ASHFKY  5R06BA  RM  375/6  375/9  375913  NE  Fleet mismatch.",
  "RM002  18/09/26  ASHFKY  05:55  07:08  RAMSGTE  2R06BA  RM  375/6  375/9  375913  NE  Fleet mismatch.",
  "RM903  18/09/26  RAMSGTD  06:05  06:25  RAMSGTE  5W14BA  RM  375/9  375/3  375309  NE  Fleet mismatch.",
  "RM903  18/09/26  RAMSGTE  06:36  08:54  CHRX  2W14BA  RM  375/9  375/3  375309  NE  Fleet mismatch.",
  "RM302  18/09/26  RAMSGTE  07:10  09:20  CHRX  2X01BA  RM  375/3  375/7  375714  NE  Fleet mismatch.",
  "RM905  18/09/26  RAMSGTE  07:10  09:20  CHRX  2X01BA  RM  375/9  375/3  375310  NE  Fleet mismatch.",
  /* A reciprocal pair: RM004 planned a plain 375 and has the 375/9 that
     RM904 was planned, and they are on the SAME working. One of each way
     round, swapped with each other, so the pair belongs to neither of the
     two one-way lists. */
  "RM004  18/09/26  TONBDG  08:10  09:30  CHRX  2T10BA  RM  375/6  375/9  375919  NE  Fleet mismatch.",
  "RM904  18/09/26  TONBDG  08:10  09:30  CHRX  2T10BA  RM  375/9  375/8  375819  NE  Fleet mismatch.",
];

/* Each diagram's own itinerary: one line per CALL, with the headcode of the
   working that leaves it. */
export const SHORTAGE_DETAIL_LINES = [
  "GENIUS  Diagram Detail Report",
  "Diagram RM 3 0 1 On 18/09/26",
  "ASHFDNS  Ashford Dn Sdgs  04:45  5R02BA",
  "ASHFKY  Ashford Kent  05:10  05:22  2R02BA",
  "DOVERP  Dover Priory  05:51",
  "Diagram RM 9 0 1 On 18/09/26",
  "ASHFDNS  Ashford Dn Sdgs  04:45  5R02BA",
  "ASHFKY  Ashford Kent  05:10  05:22  2R02BA",
  "DOVERP  Dover Priory  05:51  15:49  5F85BA",
  "CANONST  London Cannon St  16:15",
  "Diagram RM 0 0 2 On 18/09/26",
  "ASHFDNS  Ashford Dn Sdgs  05:23  5R06BA",
  "ASHFKY  Ashford Kent  05:46  05:55  2R06BA",
  "RAMSGTE  Ramsgate  07:08",
  "Diagram RM 9 0 3 On 18/09/26",
  "RAMSGTD  Ramsgate EMU Dep  06:05  5W14BA",
  "RAMSGTE  Ramsgate  06:25  06:36  2W14BA",
  "CHRX  London Charing X  08:54",
  ...["RM302", "RM905", "RM906"].flatMap(d => [
    "Diagram " + d.slice(0,2) + " " + d.slice(2).split("").join(" ") + " On 18/09/26",
    "RAMSGTD  Ramsgate EMU Dep  06:40  5X01BA",
    "RAMSGTE  Ramsgate  07:00  07:10  2X01BA",
    "CHRX  London Charing X  09:20",
  ]),
  ...["RM004", "RM904"].flatMap(d => [
    "Diagram " + d.slice(0,2) + " " + d.slice(2).split("").join(" ") + " On 18/09/26",
    "TONBDG  Tonbridge  08:10  2T10BA",
    "CHRX  London Charing X  09:30",
  ]),
];

/* The Diagram Summary, which carries the one column neither of the other two
   reports has: POS, a diagram’s place in its formation. Optional - without
   it a formation of three cannot be placed - so it is here to prove the case
   that needs it. */
export const SHORTAGE_SUMMARY_LINES = [
  "GENIUS  DIAGRAM SUMMARY REPORT",
  "Diagram Summary for: 18/09/26",
  // diagram  fleet  start fuel  POS  start  from  to  end
  "RM302  375/3  0.00  1  06:40  RAMSGTD  CHRX  09:20",
  "RM905  375/9  0.00  2  06:40  RAMSGTD  CHRX  09:20",
  "RM906  375/9  0.00  3  06:40  RAMSGTD  CHRX  09:20",
  "RM301  375/3  0.00  1  04:45  ASHFDNS  DOVERP  05:51",
  "RM901  375/9  0.00  2  04:45  ASHFDNS  DOVERP  05:51",
];

/* The same itineraries as the CSV export writes them: one line per LEG,
   with the whole report header repeated in front of every one. */
const HEAD = '"GENIUS","Diagram Detail Report","Page:","Page -1 of 1",,,,,' +
  '"Control:","SouthEastern Trains","Print Date:","September 18, 2026",' +
  '"Controller:","NA","Signon:","DFINCH","Name:","DECLAN FINCH","Time:",' +
  '"05:30","Diagram Details for:"," 18/09/26","Diagram",';
const TAIL = '"Off Diagram","  000","Works","  000"';
const leg = (diag, code, name, arr, dep, hc, endCode, endName, endTime) =>
  HEAD + '"' + diag + '","On","18/09/26","Notes",,"Miles","Fuel Miles",' +
  '"' + code + '","' + name + '","' + arr + '","' + dep + '",,"' + hc + '",' +
  '0.50,0.50,"' + endCode + '","' + endName + '","' + endTime + '",' + TAIL;

export const SHORTAGE_DETAIL_CSV = [
  ...["RM301", "RM901"].flatMap(d => [
    leg(d, "ASHFDNS", "Ashford Dn Sdgs", "", "04:45", "5R02BA", "ASHFKY", "Ashford Kent", "05:10"),
    leg(d, "ASHFKY", "Ashford Kent", "05:10", "05:22", "2R02BA", "DOVERP", "Dover Priory", "05:51"),
  ]),
  leg("RM901", "DOVERP", "Dover Priory", "05:51", "15:49", "5F85BA", "CANONST", "London Cannon St", "16:15"),
  leg("RM002", "ASHFDNS", "Ashford Dn Sdgs", "", "05:23", "5R06BA", "ASHFKY", "Ashford Kent", "05:46"),
  leg("RM002", "ASHFKY", "Ashford Kent", "05:46", "05:55", "2R06BA", "RAMSGTE", "Ramsgate", "07:08"),
  leg("RM903", "RAMSGTD", "Ramsgate EMU Dep", "", "06:05", "5W14BA", "RAMSGTE", "Ramsgate", "06:25"),
  leg("RM903", "RAMSGTE", "Ramsgate", "06:25", "06:36", "2W14BA", "CHRX", "London Charing X", "08:54"),
  ...["RM302", "RM905", "RM906"].flatMap(d => [
    leg(d, "RAMSGTD", "Ramsgate EMU Dep", "", "06:40", "5X01BA", "RAMSGTE", "Ramsgate", "07:00"),
    leg(d, "RAMSGTE", "Ramsgate", "07:00", "07:10", "2X01BA", "CHRX", "London Charing X", "09:20"),
  ]),
  ...["RM004", "RM904"].flatMap(d => [
    leg(d, "TONBDG", "Tonbridge", "", "08:10", "2T10BA", "CHRX", "London Charing X", "09:30"),
  ]),
].join("\r\n");

/* The same Operating Report as the CSV export writes it: the whole page
   header in front of every row, the thirteen data fields at the end, and
   the print time in the cell after "Time:" rather than after a run of
   spaces. Built FROM the lines above, so the two shapes cannot drift into
   being different reports. */
const OP_HEAD = '"Page:","Page -1 of 1","GENIUS","Control:",' +
  '"SouthEastern Trains","OPERATING REPORT","Print Date:",' +
  '"September 18, 2026","Controller:","NA","Signon:","DFINCH","Name:",' +
  '"Declan Finch","Time:",05:30,"Operating Report for:",' +
  '"Depot RM, Owning Ctrl NE, 18/09/26 to 19/09/26. ","DIAGRAM","DATE",' +
  '"FROM","DEP.","ARR.","TO","TRAINID","DEPOT","PLANNED","ALLOCATED",' +
  '"RESOURCE","OWNING CTRL","DISCREPANCY",';
export const SHORTAGE_OPERATING_CSV = OPERATING_LINES
  .filter(l => /^(?:RM|GT)\d{3}\s/.test(l))
  .map(l => OP_HEAD + l.split(/\s{2,}/).filter(Boolean).slice(0, 13)
    .map(x => '"' + x + '"').join(","))
  .join("\r\n");

/* The Diagram Summary as the CSV export writes it — the one report of the
   three that is optional, and the only place POS is written down. Built
   FROM the printed lines above, same as the Operating Report's export. */
const SUM_HEAD = '"GENIUS","DIAGRAM SUMMARY REPORT","Page:","Page -1 of 1",,' +
  '"Control:","SouthEastern Trains","Print Date:","September 18, 2026",' +
  '"Controller:","NA","Signon:","DFINCH","Name:","DECLAN FINCH","Time:",' +
  '"05:30","Diagram Summary for:"," 18/09/26","DIAGRAM","UNITS","FLEET",' +
  '"OFF","START FUEL","POS","AT","FROM","TO","AT","WORKS","END FUEL",' +
  '"MILES","TOT. FUEL  MILES","NOTES","NOTES",';
export const SHORTAGE_SUMMARY_CSV = SHORTAGE_SUMMARY_LINES
  .filter(l => /^RM\d{3}\s/.test(l))
  .map(l => {
    // diagram  fleet  start fuel  POS  start  from  to  end
    const [diag, fleet, fuel, pos, start, from, to, end] = l.split(/\s{2,}/);
    return SUM_HEAD + ['"' + diag + '"', "", '"' + fleet + '"', fuel, pos,
      '"' + start + '"', '"' + from + '"', '"' + to + '"', '"' + end + '"',
      "0.00", "0.00", "0.00", "", ""].join(",");
  }).join("\r\n");

/* ---- the small hours ----
   Two shapes the clock puts in the way.

   RM007 runs past midnight: its last working leaves Dover at 00:20 and its
   times are written as plain times of day, so read as minutes they are the
   SMALLEST on its list and sort to the top of the morning.

   RM008 does not. It has two units on it, and the report groups a
   diagram's rows by the unit that worked them rather than in one time
   order - 375931's midday-to-night block first, 375932's morning block
   after it. Nothing here has crossed midnight and nothing must be carried
   into the next day. */
export const MIDNIGHT_OPERATING_LINES = [
  "Page:  Page 1 of 1",
  "GENIUS  Control  :SouthEastern Trains  OPERATING REPORT",
  "Controller:NA  Signon:DFINCH  Name:Declan Finch  Time:  05:30",
  "Operating Report for:Depot RM, Owning Ctrl NE, 18/09/26 to 19/09/26. ",
  "DIAGRAM  DATE  FROM  DEP.  ARR.  TO  TRAINID  DEPOT  PLANNED  ALLOCATED  RESOURCE  OWNING   DISCREPANCY",
  "RM007  18/09/26  ASHFDNS  22:10  22:30  ASHFKY  5R90BA  RM  375/6  375/9  375930  NE  Fleet mismatch.",
  "RM007  18/09/26  ASHFKY  22:40  23:50  DOVERP  2R90BA  RM  375/6  375/9  375930  NE  Fleet mismatch.",
  "RM007  18/09/26  DOVERP  00:20  00:45  DOVERPS  5R94BA  RM  375/6  375/9  375930  NE  Fleet mismatch.",
  "RM008  18/09/26  CHRX  12:15  13:47  HASTING  1H32BA  RM  375/6  375/9  375931  NE  Fleet mismatch.",
  "RM008  18/09/26  HASTING  22:03  22:30  STLNWCS  5H16BD  RM  375/6  375/9  375931  NE  Fleet mismatch.",
  "RM008  18/09/26  STLNWCS  05:27  06:07  HASTING  5H58BA  RM  375/6  375/9  375932  NE  Fleet mismatch.",
  "RM008  18/09/26  HASTING  10:30  12:03  CHRX  1H74BA  RM  375/6  375/9  375932  NE  Fleet mismatch.",
];
export const MIDNIGHT_DETAIL_LINES = [
  "GENIUS  Diagram Detail Report",
  "Diagram RM 0 0 7 On 18/09/26",
  "ASHFDNS  Ashford Dn Sdgs  22:10  5R90BA",
  "ASHFKY  Ashford Kent  22:30  22:40  2R90BA",
  "DOVERP  Dover Priory  23:50  00:20  5R94BA",
  "DOVERPS  Dover Priory Sdgs  00:45",
  "Diagram RM 0 0 8 On 18/09/26",
  "STLNWCS  St Leonards WM  05:27  5H58BA",
  "HASTING  Hastings  06:07  10:30  1H74BA",
  "CHRX  London Charing X  12:03  12:15  1H32BA",
  "HASTING  Hastings  13:47  22:03  5H16BD",
  "STLNWCS  St Leonards WM  22:30",
];

/* ---- the Metro ----
   A made-up Slade Green day, one case to a working, the Operating Report
   pulled for depot SG at 05 30 (a morning list):

     SG201/SG202  a 465 diagram carrying the 466 and the 466 diagram the
                  465, on one 6-car: every car there, on each other's
                  diagrams - 2 CAR WRONG END
     SG301/SG302  two 466 diagrams (2+2), one carrying a 465 and the other
                  not allocated: the 465 is the whole train - 4 V 2+2, and
                  SG302 is short of nothing
     SG401        a 465 diagram carrying two 466s - 2+2 V 4
     SG501        a 707 on a 465/9 diagram - 5.707 V 4.465
     SG511/SG512  707s on both halves of an 8-car of 465s - 10.707 V 8.465
     SG601/SG602  the depot's own example: SG602 carries two 466s where its
                  465 was booked, beside SG601's 465, which is as booked and
                  so on the Summary only - 4.465 + 2 x 466 V 8.465
     SG701/SG702  a 466 on SG701's 465 diagram, nothing swapped back: the
                  train is short - 4.465 + 466 V 8.465
     SG801/SG802  SG801 not allocated, its partner as booked: a shortage,
                  4.465 V 8.465
     SG901        a 465/9 on a plain 465 diagram - not listed
     SG211-SG213  a 10-car, 465 + 465 + 466; the 466 and the 465 at
                  Position 2 have swapped, so the 466 is in the middle -
                  2 CAR INTER VICE END, which only the Summary can say */
export const METRO_OP_LINES = [
  "Page:  Page 1 of 1",
  "GENIUS  Control  :SouthEastern Trains  OPERATING REPORT",
  "Controller:NA  Signon:DFINCH  Name:Declan Finch  Time:  05:30",
  "Operating Report for:Depot SG, Owning Ctrl NE, 18/09/26 to 19/09/26. ",
  "DIAGRAM  DATE  FROM  DEP.  ARR.  TO  TRAINID  DEPOT  PLANNED  ALLOCATED  RESOURCE  OWNING   DISCREPANCY",
  "SG201  18/09/26  SLADEGD  06:30  06:50  DARTFD  5X01BA  SG  465/0  466/0  466012  NE  Fleet mismatch.",
  "SG201  18/09/26  DARTFD  07:10  08:05  CHRX  2X01BA  SG  465/0  466/0  466012  NE  Fleet mismatch.",
  "SG202  18/09/26  SLADEGD  06:30  06:50  DARTFD  5X01BA  SG  466/0  465/0  465150  NE  Fleet mismatch.",
  "SG202  18/09/26  DARTFD  07:10  08:05  CHRX  2X01BA  SG  466/0  465/0  465150  NE  Fleet mismatch.",
  "SG301  18/09/26  DARTFD  07:40  08:30  CANONST  2Y10BA  SG  466/0  465/0  465100  NE  Fleet mismatch.",
  "SG302  18/09/26  DARTFD  07:40  08:30  CANONST  2Y10BA  SG  466/0  NE  Not allocated.",
  "SG401  18/09/26  ORPNGTN  08:10  08:45  CHRX  2Z20BA  SG  465/0  466/0  466020  NE  Fleet mismatch.",
  "SG401  18/09/26  ORPNGTN  08:10  08:45  CHRX  2Z20BA  SG  465/0  466/0  466021  NE  Fleet mismatch.",
  "SG501  18/09/26  SVNOAKS  06:30  07:10  CHRX  2A30BA  SG  465/9  707/0  707010  NE  Fleet mismatch.",
  "SG511  18/09/26  CHRX  09:30  10:15  DARTFD  2B40BA  SG  465/0  707/0  707011  NE  Fleet mismatch.",
  "SG512  18/09/26  CHRX  09:30  10:15  DARTFD  2B40BA  SG  465/0  707/0  707012  NE  Fleet mismatch.",
  "SG602  18/09/26  CHRX  10:20  11:00  ORPNGTN  2C50BA  SG  465/0  466/0  466030  NE  Fleet mismatch.",
  "SG602  18/09/26  CHRX  10:20  11:00  ORPNGTN  2C50BA  SG  465/0  466/0  466031  NE  Fleet mismatch.",
  "SG701  18/09/26  CHRX  11:30  12:20  SVNOAKS  2D60BA  SG  465/0  466/0  466040  NE  Fleet mismatch.",
  "SG801  18/09/26  DARTFD  06:00  06:45  CHRX  2E70BA  SG  465/0  NE  Not allocated.",
  "SG901  18/09/26  CHRX  12:00  12:45  DARTFD  2F80BA  SG  465/0  465/9  465910  NE  Fleet mismatch.",
  "SG212  18/09/26  ORPNGTN  08:20  09:00  CANONST  2G90BA  SG  466/0  465/0  465160  NE  Fleet mismatch.",
  "SG213  18/09/26  ORPNGTN  08:20  09:00  CANONST  2G90BA  SG  465/0  466/0  466050  NE  Fleet mismatch.",
];
const mdiag = (d, calls) => ["Diagram " + d.slice(0, 2) + " " + d.slice(2).split("").join(" ") + " On 18/09/26", ...calls];
const pair = (ds, calls) => ds.flatMap(d => mdiag(d, calls));
export const METRO_DETAIL_LINES = [
  "GENIUS  Diagram Detail Report",
  ...pair(["SG201", "SG202"], ["SLADEGD  Slade Green T&RSMD  06:30  5X01BA",
    "DARTFD  Dartford  06:50  07:10  2X01BA", "CHRX  London Charing X  08:05"]),
  ...pair(["SG301", "SG302"], ["DARTFD  Dartford  07:40  2Y10BA", "CANONST  London Cannon St  08:30"]),
  ...mdiag("SG401", ["ORPNGTN  Orpington  08:10  2Z20BA", "CHRX  London Charing X  08:45"]),
  ...mdiag("SG501", ["SVNOAKS  Sevenoaks  06:30  2A30BA", "CHRX  London Charing X  07:10"]),
  ...pair(["SG511", "SG512"], ["CHRX  London Charing X  09:30  2B40BA", "DARTFD  Dartford  10:15"]),
  ...pair(["SG601", "SG602"], ["CHRX  London Charing X  10:20  2C50BA", "ORPNGTN  Orpington  11:00"]),
  ...pair(["SG701", "SG702"], ["CHRX  London Charing X  11:30  2D60BA", "SVNOAKS  Sevenoaks  12:20"]),
  ...pair(["SG801", "SG802"], ["DARTFD  Dartford  06:00  2E70BA", "CHRX  London Charing X  06:45"]),
  ...mdiag("SG901", ["CHRX  London Charing X  12:00  2F80BA", "DARTFD  Dartford  12:45"]),
  ...pair(["SG211", "SG212", "SG213"], ["ORPNGTN  Orpington  08:20  2G90BA", "CANONST  London Cannon St  09:00"]),
];
/* The Summary: the fleet each diagram is booked for - the only report that
   says it for a diagram that is as booked - and where each stands. */
export const METRO_SUMMARY_LINES = [
  "GENIUS  DIAGRAM SUMMARY REPORT",
  "Diagram Summary for: 18/09/26",
  "SG201  465/0  0.00  1  06:30  SLADEGD  CHRX  08:05",
  "SG202  466/0  0.00  2  06:30  SLADEGD  CHRX  08:05",
  "SG301  466/0  0.00  1  07:40  DARTFD  CANONST  08:30",
  "SG302  466/0  0.00  2  07:40  DARTFD  CANONST  08:30",
  "SG401  465/0  0.00  1  08:10  ORPNGTN  CHRX  08:45",
  "SG501  465/9  0.00  1  06:30  SVNOAKS  CHRX  07:10",
  "SG511  465/0  0.00  1  09:30  CHRX  DARTFD  10:15",
  "SG512  465/0  0.00  2  09:30  CHRX  DARTFD  10:15",
  "SG601  465/0  0.00  1  10:20  CHRX  ORPNGTN  11:00",
  "SG602  465/0  0.00  2  10:20  CHRX  ORPNGTN  11:00",
  "SG701  465/0  0.00  1  11:30  CHRX  SVNOAKS  12:20",
  "SG702  465/0  0.00  2  11:30  CHRX  SVNOAKS  12:20",
  "SG801  465/0  0.00  1  06:00  DARTFD  CHRX  06:45",
  "SG802  465/0  0.00  2  06:00  DARTFD  CHRX  06:45",
  "SG901  465/0  0.00  1  12:00  CHRX  DARTFD  12:45",
  "SG211  465/0  0.00  1  08:20  ORPNGTN  CANONST  09:00",
  "SG213  465/0  0.00  2  08:20  ORPNGTN  CANONST  09:00",
  "SG212  466/0  0.00  3  08:20  ORPNGTN  CANONST  09:00",
];
/* The Operating Report as the CSV export writes it. A Not allocated row has
   empty ALLOCATED and RESOURCE cells, where the print simply leaves them
   out. */
export const METRO_OP_CSV = METRO_OP_LINES
  .filter(l => /^SG\d{3}\s/.test(l))
  .map(l => {
    const t = l.split(/\s{2,}/).filter(Boolean);
    const cells = /Not allocated/.test(l) ? [...t.slice(0, 9), "", "", ...t.slice(9)] : t.slice(0, 13);
    return OP_HEAD.replace("Depot RM,", "Depot SG,") + cells.map(x => '"' + x + '"').join(",");
  })
  .join("\r\n");
