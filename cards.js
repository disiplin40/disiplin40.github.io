// The ten shareable image templates. Each one draws the same reportStats figures its own way, on 1080 x 1350.
const CARD_W = 1080, CARD_H = 1350;

// ---------- colours: read from the theme variables in styles.css ----------
const hexParts = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function mixColor(from, to, share){
  const a = hexParts(from), b = hexParts(to);
  return "#" + a.map((n, i) => Math.round(n + (b[i] - n)*share).toString(16).padStart(2, "0")).join("");
}
function luminance(hex){
  const [r, g, b] = hexParts(hex).map(n => { const v = n/255; return v <= .04045 ? v/12.92 : ((v + .055)/1.055)**2.4; });
  return .2126*r + .7152*g + .0722*b;
}
function contrastOf(a, b){ const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + .05)/(low + .05); }
const TEXT_CONTRAST = 4.5;
// The quietest mix of text and ground that still reads well.
function softInk(ground, ink){
  let share = .66;
  while(share < 1 && contrastOf(mixColor(ground, ink, share), ground) < TEXT_CONTRAST + .1) share += .02;
  return mixColor(ground, ink, Math.min(1, share));
}
function readableOn(ground, options){ return options.reduce((best, color) => contrastOf(color, ground) > contrastOf(best, ground) ? color : best); }

// Four steps for a partly done day. A step in the middle, where neither ink reads well, moves towards the background.
function tintSteps(bg, ink, accent, onAccent){
  return [.16, .32, .5, .7].map(share => {
    const text = tint => contrastOf(readableOn(tint, [bg, ink, onAccent]), tint);
    let tint = mixColor(bg, accent, share);
    for(let step = share; step > .05 && text(tint) < TEXT_CONTRAST; step -= .01) tint = mixColor(bg, accent, step);
    return tint;
  });
}
function cardPalette(themeId){
  const probe = document.createElement("i"); probe.dataset.theme = themeId; probe.hidden = true; document.body.append(probe);
  const css = getComputedStyle(probe), read = name => css.getPropertyValue(`--${name}`).trim();
  const c = {bg:read("bg"), panel:read("surface2"), line:read("line"), ink:read("ink"), muted:read("muted"),
    accent:read("accent"), onAccent:read("accent-ink"), today:read("warn"), miss:read("miss")};
  probe.remove();
  c.tints = tintSteps(c.bg, c.ink, c.accent, c.onAccent);
  c.softOnAccent = softInk(c.accent, c.onAccent);
  c.logo = {four:c.ink, ring:c.accent, dot:c.today};
  c.logoOnAccent = {four:c.onAccent, ring:c.onAccent, dot:c.onAccent};
  return c;
}
const dayFill = (c, day) => day.status === "done" ? c.accent : day.status === "partial" ? c.tints[shadeOf(day)] : null;
const dayInkOn = (c, day) => readableOn(dayFill(c, day), [c.ink, c.bg, c.onAccent]);

// ---------- fonts ----------
const FACES = {poster:["D40 Poster", "archivo-poster"], narrow:["D40 Narrow", "archivo-narrow"], wide:["D40 Wide", "archivo-wide"],
  display:["D40 Display", "newsreader-display"], serif:["D40 Serif", "newsreader-text"], sans:["D40 Sans", "public-sans"],
  mono:["D40 Mono", "martian-mono"], slab:["D40 Slab", "besley"], round:["D40 Round", "jost"],
  black:["D40 Black", "franklin-black"], park:["D40 Park", "national-park"]};
const POSTER = "'D40 Poster', 'Arial Narrow', system-ui, sans-serif", NARROW = "'D40 Narrow', 'Arial Narrow', system-ui, sans-serif";
const WIDE = "'D40 Wide', system-ui, sans-serif", DISPLAY = "'D40 Display', Georgia, serif", SERIF = "'D40 Serif', Georgia, serif";
const SANS = "'D40 Sans', system-ui, sans-serif", MONO = "'D40 Mono', ui-monospace, Consolas, monospace", SLAB = "'D40 Slab', Georgia, serif";
const ROUND = "'D40 Round', system-ui, sans-serif", BLACK = "'D40 Black', 'Arial Black', system-ui, sans-serif", PARK = "'D40 Park', system-ui, sans-serif";
const FONT_WAIT_MS = 4000;
const faceLoads = {};
function loadFace(key){
  const [family, file] = FACES[key];
  faceLoads[key] ||= new FontFace(family, `url(fonts/${file}.woff2)`).load().then(face => { document.fonts.add(face); })
    .catch(() => { delete faceLoads[key]; });   // the system font takes over; the next drawing tries again
  return faceLoads[key];
}
function cardFonts(template){
  if(!window.FontFace) return Promise.resolve();
  return Promise.race([Promise.all(template.faces.map(loadFace)), new Promise(resolve => setTimeout(resolve, FONT_WAIT_MS))]);
}

// ---------- drawing helpers ----------
function cardText(ctx, value, x, y, size, font, color, align = "left"){
  ctx.font = `${size}px ${font}`; ctx.fillStyle = color; ctx.textAlign = align;
  ctx.direction = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(value) ? "rtl" : "ltr";
  ctx.fillText(value, x, y);
  return ctx.measureText(value).width;
}
// Large type has visible side space; shift it so that the ink itself starts at x.
function flushText(ctx, value, x, y, size, font, color){
  ctx.font = `${size}px ${font}`; ctx.textAlign = "left"; ctx.direction = "ltr";
  return cardText(ctx, value, x + ctx.measureText(value).actualBoundingBoxLeft, y, size, font, color);
}
// The largest size, up to `size`, at which the text stays inside maxWidth.
function sizeToFit(ctx, value, maxWidth, size, font){
  ctx.font = `${size}px ${font}`;
  return Math.min(size, Math.floor(size*maxWidth/ctx.measureText(value).width));
}
function wrapText(ctx, value, maxWidth){
  const lines = []; let line = "";
  const chars = text => Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(text), s => s.segment) : Array.from(text);
  const fits = text => ctx.measureText(text).width <= maxWidth;
  String(value).trim().split(/\s+/).forEach(word => {
    const joined = line ? `${line} ${word}` : word;
    if(fits(joined)){ line = joined; return; }
    if(line) lines.push(line);
    line = "";
    chars(word).forEach(char => { if(line && !fits(line + char)){ lines.push(line); line = ""; } line += char; });
  });
  return [...lines, line];
}
const NAME_LEADING = 1.08;
// A long name first gets more lines inside the row height, then smaller type. "…" is the last resort.
function habitName(ctx, value, x, middle, box, size, smallest, font, color){
  const leading = box.leading || NAME_LEADING; let lines, room;
  for(;; size--){
    ctx.font = `${size}px ${font}`; lines = wrapText(ctx, value, box.w);
    room = Math.max(1, Math.floor(box.h/(size*leading)));
    if(lines.length <= room || size <= smallest) break;
  }
  if(lines.length > room) lines = [...lines.slice(0, room - 1), fittedText(ctx, lines.slice(room - 1).join(" "), box.w)];
  const height = size*leading, first = middle + size*.34 - (lines.length - 1)*height/2;
  lines.forEach((line, i) => cardText(ctx, line, x, first + i*height, size, font, color));
}
function cardRule(ctx, x, y, w, color, height = 2){ ctx.fillStyle = color; ctx.fillRect(x, y, w, height); }
function cardDisc(ctx, x, y, radius, color){ ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, radius, 0, 2*Math.PI); ctx.fill(); }
function cardArc(ctx, x, y, radius, width, color, share = 1){
  if(share <= 0) return;
  ctx.lineWidth = width; ctx.lineCap = "butt"; ctx.setLineDash([]); ctx.strokeStyle = color;
  ctx.beginPath(); ctx.arc(x, y, radius, -Math.PI/2, -Math.PI/2 + share*2*Math.PI); ctx.stroke();
}
function cardCross(ctx, x, y, size, width, color){ [1, -1].forEach(n => strokeLine(ctx, [[x, y - n*size/2], [x + size, y + n*size/2]], color, width)); }

// ---------- figures and phrases shared by the templates ----------
const rateShare = stats => stats.due ? stats.done/stats.due : 0;
const dayShare = day => day.status === "done" || day.status === "partial" ? day.ok/day.due : 0;
const cardDates = stats => [reportDate(startDate), reportDate(stats.daily[CHALLENGE_DAYS-1].date)];
const topHabits = (stats, count) => rankedHabits(stats).filter(h => h.due).slice(0, count);
const checkinLine = stats => stats.due ? `${stats.done} of ${stats.due} check-ins done` : stats.elapsed ? "No check-ins yet" : "Not started yet";
const streakLine = stats => `Current streak ${countDays(stats.current)}, best ${countDays(stats.best)}`;
const hasStatus = (stats, ...names) => stats.daily.some(day => names.includes(day.status));
// One short line that explains the drawing; it names only the marks that are on the card.
function cardNote(stats, used, empty){
  return [hasStatus(stats, "done", "partial") ? used : empty, hasStatus(stats, "missed") && "× nothing done", hasStatus(stats, "unmarked") && "– no check-in"]
    .filter(Boolean).join("     ");
}
const NO_HABITS = "Your strongest habits will show up here.";

// ---------- 1 Poster: print poster on an eight-column grid ----------
function posterDay(ctx, c, day, number, x, y, w, h, today){
  const fill = dayFill(c, day);
  if(fill){ ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
  else { ctx.strokeStyle = c.line; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
  cardText(ctx, String(number), x + 12, y + 36, 32, POSTER, fill ? dayInkOn(c, day) : day.status === "missed" ? c.ink : c.muted);
  if(day.status === "missed") cardCross(ctx, x + 14, y + h - 23, 18, 5, c.miss);
  if(day.status === "unmarked") cardRule(ctx, x + 13, y + h - 25, 20, c.muted, 4);
  if(today) cardRule(ctx, x, y + h - 8, w, c.today, 8);
}
const POSTER_GRID = (() => { const x = 60, w = 960, gap = 6, tile = (w - gap*7)/8; return {x, w, gap, tile, pair:tile*2 + gap, col:n => x + n*(tile + gap)}; })();
// The head and the top part are also used by the PDF report.
function posterHead(ctx, c, stats){
  const {x, col} = POSTER_GRID, [first, last] = cardDates(stats);
  reportLogo(ctx, x, 54, .4, c.logo);
  cardText(ctx, "Discipline", col(4), 80, 30, NARROW, c.ink);
  cardText(ctx, "40 Days", col(4), 114, 30, NARROW, c.muted);
  cardText(ctx, first, col(6), 80, 30, NARROW, c.ink);
  cardText(ctx, `to ${last}`, col(6), 114, 30, NARROW, c.muted);
}
function posterTop(ctx, c, stats){
  const {x, gap, tile, col, pair} = POSTER_GRID;
  posterHead(ctx, c, stats);
  const base = 464, streakWidth = pair - 26, left = CHALLENGE_DAYS - stats.elapsed;
  flushText(ctx, String(stats.elapsed), x, base, 424, POSTER, c.ink);
  cardText(ctx, "of 40 days", col(4), 211, 56, POSTER, c.ink);
  cardText(ctx, !stats.elapsed ? "Not started yet" : left ? `${left} to go` : "The last day", col(4), 252, 30, NARROW, c.muted);
  [["Current streak", stats.current, base - 52], ["Best streak", stats.best, base]].forEach(([label, days, y]) => {
    cardRule(ctx, col(4), y - 40, streakWidth, c.line);
    cardText(ctx, label, col(4), y, 28, NARROW, c.ink);
    cardText(ctx, String(days), col(4) + streakWidth, y, 38, POSTER, c.ink, "right");
  });
  const cx = col(6) + pair/2, cy = 173 + pair/2, full = stats.rate === 100;
  cardArc(ctx, cx, cy, pair/2 - 14, 28, c.line); cardArc(ctx, cx, cy, pair/2 - 14, 28, c.accent, rateShare(stats));
  cardText(ctx, `${stats.rate}%`, cx, cy + (full ? 24 : 28), full ? 68 : 82, POSTER, c.ink, "center");
  const total = stats.due ? `${stats.done} of ${stats.due} check-ins` : "No check-ins yet";
  cardText(ctx, total, col(6), base, sizeToFit(ctx, total, pair, 30, NARROW), NARROW, c.ink);

  const top = 504, height = 84;
  stats.daily.forEach((day, i) => posterDay(ctx, c, day, i + 1, col(i % 8), top + Math.floor(i/8)*(height + gap), tile, height, i === stats.elapsed - 1));
  cardText(ctx, cardNote(stats, "Stronger color, more done", "Days fill in as you check in"), x, 982, 24, NARROW, c.muted);
}
function drawPoster(ctx, c, stats){
  const {x, w, gap, tile, col, pair} = POSTER_GRID;
  posterTop(ctx, c, stats);
  const habitsTop = topHabits(stats, 5), start = 1064, row = 49;
  cardText(ctx, "Top habits", x, 1050, 34, POSTER, c.ink);
  habitsTop.forEach((h, i) => {
    const y = start + i*row, middle = y + row/2 + 1;
    cardRule(ctx, x, y, w, c.line);
    cardText(ctx, `${percentOf(h.done, h.due)}%`, x, middle + 12, 34, POSTER, c.ink);
    habitName(ctx, h.name, col(1), middle, {w:tile*5 + gap*3, h:row - 6}, 28, 18, NARROW, c.ink);
    cardRule(ctx, col(6), middle - 6, pair, c.line, 12);
    cardRule(ctx, col(6), middle - 6, pair*h.done/h.due, c.accent, 12);
  });
  if(!habitsTop.length){
    cardRule(ctx, x, start, w, c.line);
    cardText(ctx, NO_HABITS, x, start + 40, 28, NARROW, c.muted);
  }
}

// ---------- 2 Journal: an editorial page, days as lines ----------
const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty"];
function dayWords(n){
  const words = n < 20 ? ONES[n] : TENS[Math.floor(n/10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
function journalDay(ctx, c, day, number, x, y, w, today){
  const quiet = day.status === "future" || day.status === "unmarked";
  const used = cardText(ctx, String(number), x, y, 30, SERIF, quiet ? c.muted : c.ink);
  if(today) cardDisc(ctx, x + w - 6, y - 10, 6, c.today);
  if(day.status === "missed") cardCross(ctx, x + used + 10, y - 10, 14, 3.5, c.miss);
  if(day.status === "unmarked") cardRule(ctx, x + used + 9, y - 11, 16, c.muted, 3);
  cardRule(ctx, x, y + 17, w, c.line);
  cardRule(ctx, x, y + 14, w*dayShare(day), c.accent, 8);
}
function drawJournal(ctx, c, stats){
  const x = 72, w = 936, side = 778, [first, last] = cardDates(stats), full = stats.rate === 100;
  reportLogo(ctx, x, 68, .4, c.logo);
  cardText(ctx, "Discipline · 40 Days", side, 92, 24, SANS, c.ink);
  cardText(ctx, first, side, 124, 24, SANS, c.muted);
  cardText(ctx, `to ${last}`, side, 156, 24, SANS, c.muted);

  flushText(ctx, stats.elapsed ? dayWords(stats.elapsed) : "Ready", x, 300, 110, DISPLAY, c.ink);
  flushText(ctx, stats.elapsed ? "of forty days" : "for forty days", x, 418, 110, DISPLAY, c.ink);
  cardText(ctx, stats.elapsed ? `${checkinLine(stats)}.` : `Starts ${first}.`, x, 506, 34, SERIF, c.ink);
  cardText(ctx, `${streakLine(stats)}.`, x, 550, 34, SERIF, c.muted);
  cardArc(ctx, side + 115, 341, 108, 14, c.line); cardArc(ctx, side + 115, 341, 108, 14, c.accent, rateShare(stats));
  cardText(ctx, `${stats.rate}%`, side + 115, full ? 362 : 367, full ? 64 : 80, DISPLAY, c.ink, "center");

  const pitch = w/10 + 1.6, width = pitch - 16;
  stats.daily.forEach((day, i) => journalDay(ctx, c, day, i + 1, x + (i % 10)*pitch, 652 + Math.floor(i/10)*78, width, i === stats.elapsed - 1));
  cardText(ctx, cardNote(stats, "Longer line, more done", "Lines fill in as you check in"), x, 952, 22, SANS, c.muted);

  const list = x + pitch*2, listWidth = x + w - list, top = 1000, row = 58, habitsTop = topHabits(stats, 5);
  cardText(ctx, "Best", x, top + 40, 40, SERIF, c.ink);
  cardText(ctx, "kept", x, top + 82, 40, SERIF, c.ink);
  habitsTop.forEach((h, i) => {
    const y = top + i*row;
    habitName(ctx, h.name, list, y + 26, {w:listWidth - 100, h:row - 12}, 30, 19, SERIF, c.ink);
    cardText(ctx, `${percentOf(h.done, h.due)}%`, x + w, y + 37, 30, SERIF, c.ink, "right");
    cardRule(ctx, list, y + row - 3, listWidth, c.line);
    cardRule(ctx, list, y + row - 4, listWidth*h.done/h.due, c.accent, 4);
  });
  if(!habitsTop.length) cardText(ctx, NO_HABITS, list, top + 40, 30, SERIF, c.muted);
}

// ---------- 3 Receipt: a till roll with one bar of the barcode per day ----------
const RECEIPT_ITEMS = 8;
function receiptPaper(ctx, color, x, w, bottom){
  const teeth = 30, tooth = w/teeth;
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w, 0); ctx.lineTo(x + w, bottom);
  for(let i = teeth - 1; i >= 0; i--){ ctx.lineTo(x + (i + .5)*tooth, bottom + 20); ctx.lineTo(x + i*tooth, bottom); }
  ctx.closePath(); ctx.fill();
}
function drawReceipt(ctx, c, stats){
  const x = 200, w = 680, right = x + w, mid = CARD_W/2, [first, last] = cardDates(stats);
  const ranked = topHabits(stats, Infinity), items = ranked.slice(0, ranked.length === RECEIPT_ITEMS + 1 ? RECEIPT_ITEMS + 1 : RECEIPT_ITEMS), rest = ranked.slice(items.length);
  const lines = items.length + (rest.length ? 1 : 0), row = items.some(h => h.name.length > 38) ? Math.min(62, Math.floor(456/lines)) : 42;   // long names get taller rows
  const list = Math.max(1, lines)*row, cut = 320 + list;
  ctx.fillStyle = c.accent; ctx.fillRect(0, 0, CARD_W, CARD_H);
  receiptPaper(ctx, c.bg, 140, 800, cut + 536);
  const dash = y => strokeLine(ctx, [[x, y], [right, y]], c.muted, 2, [10, 8]);
  const line = (label, value, y, color = c.ink) => { cardText(ctx, label, x, y, 24, MONO, color); cardText(ctx, value, right, y, 24, MONO, color, "right"); };

  reportLogo(ctx, mid - 62, 50, .4, c.logo);
  cardText(ctx, "Discipline · 40 Days", mid, 164, 28, MONO, c.ink, "center");
  cardText(ctx, `${first} to ${last}`, mid, 202, 22, MONO, c.muted, "center");
  dash(232);
  line("Day", `${stats.elapsed} of 40`, 275);
  items.forEach((h, i) => {
    const middle = 299 + (i + .5)*row;
    habitName(ctx, h.name, x, middle, {w:w - 130, h:row - 2, leading:1.2}, 24, 13, MONO, c.ink);
    cardText(ctx, `${h.done}/${h.due}`, right, middle + 8, 24, MONO, c.ink, "right");
  });
  if(rest.length) line(`${rest.length} more ${rest.length === 1 ? "habit" : "habits"}`, `${rest.reduce((n, h) => n + h.done, 0)}/${rest.reduce((n, h) => n + h.due, 0)}`, 307 + (items.length + .5)*row, c.muted);
  if(!items.length) cardText(ctx, "No check-ins yet", x, 328, 24, MONO, c.muted);
  dash(cut);
  line("Check-ins due", String(stats.due), cut + 42);
  line("Not done", String(stats.due - stats.done), cut + 80);
  cardText(ctx, "Done", x, cut + 172, 46, MONO, c.ink);
  cardText(ctx, `${stats.rate}%`, right, cut + 172, 92, MONO, c.ink, "right");
  line("Current streak", countDays(stats.current), cut + 226);
  line("Best streak", countDays(stats.best), cut + 264);
  dash(cut + 290);

  const slot = w/CHALLENGE_DAYS, top = cut + 318, tall = 116;
  stats.daily.forEach((day, i) => {
    const share = dayShare(day), left = x + i*slot;
    if(share) cardRule(ctx, left, top, 2 + (slot - 6)*share, c.ink, tall);
    else if(day.status !== "future") cardRule(ctx, left, top + tall - 14, 2, c.ink, 14);
    if(i === stats.elapsed - 1) cardRule(ctx, left, top + tall + 6, slot - 4, c.today, 6);
  });
  [1, 10, 20, 30, 40].forEach(n => cardText(ctx, String(n), x + (n - 1)*slot, top + tall + 40, 20, MONO, c.muted, n === 40 ? "center" : "left"));
  cardText(ctx, stats.due ? "One bar a day. Thicker, more done." : "One bar a day, once you check in.", x, top + tall + 78, 20, MONO, c.muted);
}

// ---------- 4 Calendar: the real weeks on the wall ----------
function calendarTitle(stats){
  const [from, to] = [stats.daily[0], stats.daily[CHALLENGE_DAYS-1]].map(day => parseKey(day.date));
  const short = d => MONTHS[d.getMonth()], sameYear = from.getFullYear() === to.getFullYear();
  return `${short(from)}${sameYear ? "" : ` ${from.getFullYear()}`} – ${short(to)} ${to.getFullYear()}`;
}
function calendarDay(ctx, c, day, index, cx, cy, today){
  const date = parseKey(day.date), radius = 37, share = dayShare(day), number = String(date.getDate());
  if(share === 1) cardDisc(ctx, cx, cy, radius + 4, c.accent);
  else if(share){ cardArc(ctx, cx, cy, radius, 8, c.line); cardArc(ctx, cx, cy, radius, 8, c.accent, share); }
  const quiet = day.status === "future" || day.status === "unmarked";
  cardText(ctx, number, cx, cy + 12, 34, SLAB, share === 1 ? c.onAccent : quiet ? c.muted : c.ink, "center");
  if(day.status === "missed") cardCross(ctx, cx + 30, cy, 16, 4.5, c.miss);
  if(day.status === "unmarked") cardRule(ctx, cx + 30, cy - 2, 16, c.muted, 4);
  if(today) cardRule(ctx, cx - 26, cy + 47, 52, c.today, 6);
  if(index === 0 || date.getDate() === 1) cardText(ctx, MONTHS[date.getMonth()], cx - 66, cy - 37, 20, SANS, c.ink);
}
function drawCalendar(ctx, c, stats){
  const x = 60, w = 960, col = w/7, offset = (parseKey(startDate).getDay() + 6) % 7, rows = Math.ceil((offset + CHALLENGE_DAYS)/7);
  const top = 300, height = 800/rows, title = calendarTitle(stats);
  cardText(ctx, "Discipline · 40 Days", x, 92, 26, SANS, c.muted);
  flushText(ctx, title, x, 196, sizeToFit(ctx, title, 780, 78, SLAB), SLAB, c.ink);
  reportLogo(ctx, x + w - 124, 62, .4, c.logo);
  WEEKDAY_ORDER.forEach((n, i) => cardText(ctx, DAYNAMES[n], x + (i + .5)*col, 276, 21, SANS, c.ink, "center"));
  cardRule(ctx, x, top - 4, w, c.ink, 4);
  for(let i = 1; i < rows; i++) cardRule(ctx, x, top + i*height, w, c.line);
  stats.daily.forEach((day, i) => {
    const place = offset + i;
    calendarDay(ctx, c, day, i, x + (place % 7 + .5)*col, top + (Math.floor(place/7) + .5)*height, i === stats.elapsed - 1);
  });
  cardRule(ctx, x, top + 800, w, c.ink, 4);
  const used = flushText(ctx, `${stats.rate}%`, x, 1256, 128, SLAB, c.ink), text = Math.max(x + used + 44, x + col*3);
  cardText(ctx, `Day ${stats.elapsed} of 40`, text, 1176, 30, SANS, c.ink);
  cardText(ctx, checkinLine(stats), text, 1216, 30, SANS, c.ink);
  cardText(ctx, streakLine(stats), text, 1256, 30, SANS, c.ink);
  cardText(ctx, cardNote(stats, "Full circle, everything done", "Circles close as you check in"), x, 1306, 22, SANS, c.muted);
}

// ---------- 5 Ticket: a forty-ride pass, punched once a day ----------
function ticketShape(ctx, x, y, w, h, perforated){
  const bite = 26, hole = 7, count = 32, pitch = w/count, edge = perforated === "bottom" ? y + h : y;
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.fill();
  ctx.save(); ctx.globalCompositeOperation = "destination-out";
  for(let i = 0; i <= count; i++){ ctx.beginPath(); ctx.arc(x + i*pitch, edge, hole, 0, 2*Math.PI); ctx.fill(); }
  [x, x + w].forEach(cx => { ctx.beginPath(); ctx.arc(cx, perforated === "bottom" ? y : y + h, bite, 0, 2*Math.PI); ctx.fill(); });
  ctx.restore();
}
// The paper is cut on its own layer, so the bites and the punched holes show the background.
function onLayer(ctx, draw){
  const {canvas, ctx:layer} = reportCanvas(ctx.canvas.width, ctx.canvas.height, "transparent");
  layer.setTransform(ctx.getTransform()); draw(layer);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(canvas, 0, 0); ctx.restore();
}
function drawTicket(ctx, c, stats){
  const x = 110, w = 860, right = x + w, slot = w/8, row = 86, top = 466, ink = c.onAccent, soft = c.softOnAccent, [first, last] = cardDates(stats);
  const spot = i => [x + (i % 8)*slot, top + Math.floor(i/8)*row], hole = day => 9 + 18*Math.sqrt(dayShare(day));
  onLayer(ctx, layer => {
    layer.fillStyle = c.accent; ticketShape(layer, 60, 60, 960, 862, "bottom");
    layer.globalCompositeOperation = "destination-out";
    stats.daily.forEach((day, i) => { if(dayShare(day)){ const [left, y] = spot(i); cardDisc(layer, left + 67, y, hole(day), "#000000"); } });
  });
  reportLogo(ctx, x, 112, .4, c.logoOnAccent);
  cardText(ctx, "Discipline · 40 Days", right, 138, 26, WIDE, ink, "right");
  cardText(ctx, "One punch a day", right, 174, 22, WIDE, soft, "right");
  const label = stats.elapsed ? `Day ${stats.elapsed}` : "Ready";
  const used = flushText(ctx, label, x - 4, 334, 136, WIDE, ink);
  cardText(ctx, stats.elapsed ? "of 40" : "for 40", x + used + 26, 334, 40, WIDE, soft);
  const from = cardText(ctx, first, x, 396, 26, WIDE, ink), to = cardText(ctx, last, right, 396, 26, WIDE, ink, "right");
  cardRule(ctx, x + from + 22, 386, w - from - to - 44, soft, 3);
  stats.daily.forEach((day, i) => {
    const [left, y] = spot(i), cx = left + 67;
    cardText(ctx, String(i + 1), left, y + 8, 20, WIDE, day.status === "future" ? soft : ink);
    if(i === stats.elapsed - 1) cardRule(ctx, left, y + 17, 30, ink, 5);
    if(day.status === "future"){ ctx.save(); ctx.strokeStyle = soft; ctx.lineWidth = 2; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.arc(cx, y, 22, 0, 2*Math.PI); ctx.stroke(); ctx.restore(); }
    if(day.status === "missed") cardCross(ctx, cx - 10, y, 20, 5, ink);
    if(day.status === "unmarked") cardRule(ctx, cx - 10, y - 2, 20, soft, 4);
  });

  // The torn-off stub hangs slightly askew.
  ctx.save(); ctx.translate(540, 1130); ctx.rotate(-.018); ctx.translate(-540, -1130);
  onLayer(ctx, layer => { layer.fillStyle = c.accent; ticketShape(layer, 60, 962, 960, 318, "top"); });
  const size = sizeToFit(ctx, `${stats.rate}%`, 380, 150, WIDE);
  flushText(ctx, `${stats.rate}%`, x, 1168, size, WIDE, ink);
  cardText(ctx, checkinLine(stats), x, 1226, 26, WIDE, ink);
  [["Current streak", stats.current, 1106], ["Best streak", stats.best, 1168]].forEach(([name, days, y]) => {
    cardText(ctx, name, 560, y, 28, WIDE, ink); cardText(ctx, String(days), right, y, 40, WIDE, ink, "right");
    cardRule(ctx, 560, y + 16, right - 560, soft);
  });
  cardText(ctx, cardNote(stats, "Bigger hole, more done", "Holes appear as you check in").split("     ")[0], right, 1226, 22, WIDE, soft, "right");
  ctx.restore();
}

// ---------- 6 Dial: forty segments around the day ----------
function dialSegment(ctx, cx, cy, index, inner, outer, color){
  const step = 2*Math.PI/CHALLENGE_DAYS, gap = 3, start = -Math.PI/2 + index*step, end = start + step;
  ctx.fillStyle = color; ctx.beginPath();
  ctx.arc(cx, cy, outer, start + gap/outer, end - gap/outer); ctx.arc(cx, cy, inner, end - gap/inner, start + gap/inner, true);
  ctx.closePath(); ctx.fill();
}
function drawDial(ctx, c, stats){
  const x = 60, right = 1020, cx = 540, cy = 640, inner = 258, outer = 424, [first, last] = cardDates(stats);
  reportLogo(ctx, x, 60, .4, c.logo);
  cardText(ctx, first, right, 84, 28, ROUND, c.ink, "right");
  cardText(ctx, `to ${last}`, right, 120, 28, ROUND, c.muted, "right");
  stats.daily.forEach((day, i) => {
    const share = dayShare(day), angle = -Math.PI/2 + (i + .5)*2*Math.PI/CHALLENGE_DAYS, at = r => [cx + r*Math.cos(angle), cy + r*Math.sin(angle)];
    if(day.status !== "future") dialSegment(ctx, cx, cy, i, inner, outer, c.panel);
    dialSegment(ctx, cx, cy, i, inner, inner + 6, c.line);
    if(share) dialSegment(ctx, cx, cy, i, inner, inner + (outer - inner)*Math.max(.08, share), c.accent);
    if(day.status === "missed"){ const [px, py] = at(inner + 34); cardCross(ctx, px - 8, py, 16, 5, c.miss); }
    if(day.status === "unmarked"){ const [px, py] = at(inner + 34); cardRule(ctx, px - 8, py - 2, 16, c.muted, 4); }
    if(i === stats.elapsed - 1) dialSegment(ctx, cx, cy, i, outer + 8, outer + 18, c.today);
    if(i === 0 || (i + 1) % 5 === 0){ const [px, py] = at(outer + 38); cardText(ctx, String(i + 1), px, py + 9, 26, ROUND, c.muted, "center"); }
  });
  cardText(ctx, String(stats.elapsed), cx, cy + 74, 300, ROUND, c.ink, "center");
  cardText(ctx, "of 40 days", cx, cy + 136, 40, ROUND, c.ink, "center");
  cardText(ctx, "Discipline", cx, cy - 172, 28, ROUND, c.muted, "center");

  cardText(ctx, `${stats.rate}%`, x, 1240, 84, ROUND, c.ink);
  cardText(ctx, checkinLine(stats), x, 1288, 28, ROUND, c.muted);
  cardText(ctx, countDays(stats.current), right, 1240, 84, ROUND, c.ink, "right");
  cardText(ctx, `current streak, best ${stats.best}`, right, 1288, 28, ROUND, c.muted, "right");
}

// ---------- 7 Skyline: a city with one building per day ----------
function drawSkyline(ctx, c, stats){
  const x = 60, ground = 1168, tallest = 590, slot = CARD_W/CHALLENGE_DAYS, [first, last] = cardDates(stats);
  reportLogo(ctx, x, 60, .4, c.logo);
  cardText(ctx, "Discipline · 40 Days", 1020, 84, 24, WIDE, c.ink, "right");
  cardText(ctx, `${first} to ${last}`, 1020, 120, 24, WIDE, c.muted, "right");
  flushText(ctx, `${stats.rate}%`, x, 372, 210, WIDE, c.ink);
  cardText(ctx, checkinLine(stats), x, 432, 30, WIDE, c.ink);
  cardText(ctx, streakLine(stats), x, 474, 26, WIDE, c.muted);

  ctx.fillStyle = c.panel; ctx.fillRect(0, ground, CARD_W, CARD_H - ground);
  stats.daily.forEach((day, i) => {
    const left = i*slot, height = tallest*dayShare(day), mid = left + slot/2;
    if(height){ ctx.fillStyle = dayFill(c, day); ctx.fillRect(left + 1.5, ground - height, slot - 3, height); }
    else if(day.status === "future") cardRule(ctx, left + 1.5, ground - 10, slot - 3, c.line, 10);
    if(day.status === "missed") cardCross(ctx, mid - 8, ground - 22, 16, 5, c.miss);
    if(day.status === "unmarked") cardRule(ctx, mid - 8, ground - 22, 16, c.muted, 4);
    if(i === stats.elapsed - 1) cardDisc(ctx, Math.min(CARD_W - 40, Math.max(40, mid)), ground - Math.max(height, 30) - 38, 20, c.today);
  });
  cardRule(ctx, 0, ground, CARD_W, c.ink, 4);
  [1, 10, 20, 30, 40].forEach(n => cardText(ctx, String(n), n === 1 ? 14 : n === 40 ? CARD_W - 14 : (n - .5)*slot, ground + 46, 24, WIDE, c.ink, n === 1 ? "left" : n === 40 ? "right" : "center"));
  cardText(ctx, stats.elapsed ? `Day ${stats.elapsed} of 40` : "Day 1 is coming", x, 1300, 30, WIDE, c.ink);
  cardText(ctx, stats.due ? "Taller building, more done" : "The city grows as you check in", 1020, 1300, 22, WIDE, softInk(c.panel, c.ink), "right");
}

// ---------- 8 Matrix: every habit against every day ----------
const MATRIX_ROWS = 28;
// done: true, false, or null when the habit did not count that day. Same rules as reportStats.
function habitGrid(stats){
  return habits.map((h, index) => ({...stats.perHabit[index], days:stats.daily.map(day => {
    if(day.status === "future" || day.status === "unmarked") return null;
    const status = statusOf(getDay(day.date), h.id);
    return isScheduled(h, day.date) || status > 0 ? status === STATUS_DONE : null;
  })}));
}
function drawMatrix(ctx, c, stats){
  const x = 60, right = 1020, all = habitGrid(stats), rows = all.length > MATRIX_ROWS ? all.slice(0, MATRIX_ROWS - 1) : all, rest = all.slice(rows.length);
  const lines = rows.length + (rest.length ? 1 : 0), top = 372, row = Math.min(120, 878/Math.max(1, lines)), left = 344, slot = 604/CHALLENGE_DAYS;
  const bar = row - Math.max(5, row*.24), size = Math.min(28, Math.max(19, row*.55)), [first, last] = cardDates(stats);
  reportLogo(ctx, x, 60, .4, c.logo);
  cardText(ctx, "Discipline · 40 Days", right, 84, 24, SANS, c.ink, "right");
  cardText(ctx, `${first} to ${last}`, right, 118, 24, SANS, c.muted, "right");
  cardText(ctx, stats.elapsed ? `Day ${stats.elapsed}, ${stats.rate}% done` : "Ready for 40 days", x, 226, 64, SANS, c.ink);
  cardText(ctx, `${checkinLine(stats)}. ${streakLine(stats)}.`, x, 272, 26, SANS, c.muted);
  [1, 10, 20, 30, 40].forEach(n => cardText(ctx, String(n), left + (n - .5)*slot, top - 18, 20, SANS, c.muted, "center"));
  if(stats.elapsed) cardRule(ctx, left + (stats.elapsed - 1)*slot, top - 10, slot - 3, c.today, 5);
  rows.forEach((h, r) => {
    const middle = top + (r + .5)*row;
    habitName(ctx, h.name, x, middle, {w:left - x - 18, h:row - 3}, size, 13, NARROW, c.ink);
    h.days.forEach((done, i) => {
      const px = left + i*slot;
      if(done === null) cardRule(ctx, px + slot/2 - 3, middle - 1, 3, c.muted, 3);
      else { ctx.fillStyle = done ? c.accent : c.line; ctx.fillRect(px, middle - bar/2, slot - 3, bar); }
    });
    cardText(ctx, h.due ? `${percentOf(h.done, h.due)}%` : "–", right, middle + size*.34, size, NARROW, c.ink, "right");
  });
  if(rest.length){
    const middle = top + (rows.length + .5)*row, done = rest.reduce((n, h) => n + h.done, 0), due = rest.reduce((n, h) => n + h.due, 0);
    cardText(ctx, `${rest.length} more habits`, x, middle + size*.34, size, NARROW, c.muted);
    cardText(ctx, due ? `${done} of ${due} check-ins done` : "No check-ins yet", left, middle + size*.34, size, NARROW, c.muted);
    cardText(ctx, due ? `${percentOf(done, due)}%` : "–", right, middle + size*.34, size, NARROW, c.muted, "right");
  }
  if(!rows.length) cardText(ctx, "Add a habit and its row will show up here.", x, top + 40, 28, SANS, c.muted);
  const key = 1294;
  let at = x;
  [[c.accent, "Done"], [c.line, "Not done"], [null, "Not planned or not logged"]].forEach(([color, label]) => {
    if(color){ ctx.fillStyle = color; ctx.fillRect(at, key - 18, 12, 22); } else cardRule(ctx, at + 5, key - 9, 3, c.muted, 3);
    at += 24 + cardText(ctx, label, at + 24, key, 22, SANS, c.muted) + 36;
  });
}

// ---------- 9 Level: the page fills up like a tank ----------
const TANK_TOP = 190, tankY = share => CARD_H - share*(CARD_H - TANK_TOP);
// The surface is the running total: the done rate of everything up to that day.
function tankSurface(stats){
  let ok = 0, due = 0;
  const points = stats.daily.map((day, i) => {
    if(day.status !== "future" && day.status !== "unmarked"){ ok += day.ok; due += day.due; }
    return [i*CARD_W/(CHALLENGE_DAYS - 1), tankY(due ? ok/due : 0)];
  });
  const path = new Path2D(); path.moveTo(0, points[0][1]);
  points.slice(0, -1).forEach(([x, y], i) => { const [nx, ny] = points[i+1]; path.quadraticCurveTo(x, y, (x + nx)/2, (y + ny)/2); });
  path.lineTo(CARD_W, points[CHALLENGE_DAYS-1][1]); path.lineTo(CARD_W, CARD_H); path.lineTo(0, CARD_H); path.closePath();
  return path;
}
function tankText(ctx, stats, ink, soft, logo){
  const x = 60, right = 1020, rate = `${stats.rate}%`, [first, last] = cardDates(stats);
  reportLogo(ctx, x, 60, .4, logo);
  cardText(ctx, "Discipline · 40 Days", right, 84, 24, SANS, ink, "right");
  cardText(ctx, `${first} to ${last}`, right, 118, 24, SANS, soft, "right");
  [100, 75, 50, 25].forEach(n => { const y = tankY(n/100); cardRule(ctx, right - 38, y, 38, ink, 3); cardText(ctx, String(n), right, y + 30, 22, SANS, soft, "right"); });
  flushText(ctx, rate, x, 860, sizeToFit(ctx, rate, 850, 470, BLACK), BLACK, ink);
  flushText(ctx, stats.elapsed ? `Day ${stats.elapsed} of 40` : "Ready for 40", x, 972, 72, BLACK, ink);
  cardText(ctx, checkinLine(stats), x, 1040, 32, SANS, ink);
  cardText(ctx, streakLine(stats), x, 1084, 32, SANS, ink);
  cardText(ctx, stats.due ? "The surface is your running total, day 1 on the left." : "The tank fills as you check in.", x, 1290, 22, SANS, soft);
}
function drawLevel(ctx, c, stats){
  const water = tankSurface(stats);
  tankText(ctx, stats, c.ink, c.muted, c.logo);
  if(!stats.done) return;
  ctx.save(); ctx.clip(water);
  ctx.fillStyle = c.accent; ctx.fillRect(0, 0, CARD_W, CARD_H);
  tankText(ctx, stats, c.onAccent, c.softOnAccent, c.logoOnAccent);
  ctx.restore();
}

// ---------- 10 Trail: forty stepping stones up a winding path ----------
const TRAIL = {left:178, right:902, bottom:1206, rise:172, rows:5, climb:34, bend:78};
function trailPoints(){
  const t = TRAIL, dense = [], put = (x, y) => dense.push([x, y]);
  for(let r = 0; r < t.rows; r++){
    const y = t.bottom - r*t.rise, forward = r % 2 === 0;
    for(let i = 0; i <= 200; i++){
      const s = i/200, x = forward ? t.left + s*(t.right - t.left) : t.right - s*(t.right - t.left);
      put(x, y - s*t.climb + 13*Math.sin(s*Math.PI*2 + r));
    }
    if(r === t.rows - 1) break;
    const [ex, ey] = dense[dense.length-1], ny = y - t.rise + 13*Math.sin(r + 1), side = forward ? 1 : -1;
    for(let i = 1; i < 100; i++){ const a = i/100*Math.PI; put(ex + side*t.bend*Math.sin(a), (ey + ny)/2 + (ey - ny)/2*Math.cos(a)); }
  }
  const lengths = [0];
  for(let i = 1; i < dense.length; i++) lengths.push(lengths[i-1] + Math.hypot(dense[i][0] - dense[i-1][0], dense[i][1] - dense[i-1][1]));
  const total = lengths[lengths.length-1];
  const steps = Array.from({length:CHALLENGE_DAYS}, (_, i) => lengths.findIndex(n => n >= total*i/(CHALLENGE_DAYS - 1) - .001));
  return {dense, steps};
}
function drawTrail(ctx, c, stats){
  const x = 60, right = 1020, {dense, steps} = trailPoints(), left = CHALLENGE_DAYS - stats.elapsed, [first, last] = cardDates(stats);
  reportLogo(ctx, x, 60, .4, c.logo);
  cardText(ctx, "Discipline · 40 Days", right, 84, 26, PARK, c.ink, "right");
  cardText(ctx, `${first} to ${last}`, right, 120, 26, PARK, c.muted, "right");
  const title = !stats.elapsed ? "The path is ready" : left ? `Day ${stats.elapsed}, ${left} ${left === 1 ? "step" : "steps"} to go` : "Day 40, the last step";
  flushText(ctx, title, x, 232, 76, PARK, c.ink);
  cardText(ctx, stats.due ? `${stats.rate}% done, ${stats.done} of ${stats.due} check-ins` : checkinLine(stats), x, 288, 32, PARK, c.ink);
  cardText(ctx, streakLine(stats), x, 330, 32, PARK, c.muted);

  strokeLine(ctx, dense, c.line, 5, [4, 12]);
  if(stats.elapsed > 1) strokeLine(ctx, dense.slice(0, steps[stats.elapsed-1] + 1), c.tints[1], 14);
  stats.daily.forEach((day, i) => {
    const [px, py] = dense[steps[i]], share = dayShare(day), radius = share ? 23 + 19*share : 23, fill = dayFill(c, day) || c.bg;
    if(i === stats.elapsed - 1) cardDisc(ctx, px, py, radius + 9, c.today);
    if(i === stats.elapsed - 1) cardDisc(ctx, px, py, radius + 4, c.bg);
    cardDisc(ctx, px, py, radius, fill);
    if(!share) cardArc(ctx, px, py, radius - 1.5, 3, day.status === "missed" ? c.miss : c.line);
    cardText(ctx, String(i + 1), px, py + 9, 26, PARK, share ? dayInkOn(c, day) : day.status === "missed" ? c.ink : c.muted, "center");
    if(day.status === "missed") cardCross(ctx, px - 8, py + 40, 16, 4.5, c.miss);
    if(day.status === "unmarked") cardRule(ctx, px - 8, py + 36, 16, c.muted, 4);
  });
  const [fx, fy] = dense[steps[CHALLENGE_DAYS-1]];
  strokeLine(ctx, [[fx + 60, fy + 30], [fx + 60, fy - 84]], c.ink, 5);
  ctx.fillStyle = c.today; ctx.beginPath(); ctx.moveTo(fx + 62, fy - 84); ctx.lineTo(fx + 116, fy - 64); ctx.lineTo(fx + 62, fy - 44); ctx.fill();
  cardText(ctx, cardNote(stats, "Bigger stone, more done", "Stones grow as you check in"), x, 1306, 24, PARK, c.muted);
}

const CARD_TEMPLATES = [
  {id:"poster",   name:"Poster",   faces:["poster", "narrow"], draw:drawPoster},
  {id:"journal",  name:"Journal",  faces:["display", "serif", "sans"], draw:drawJournal},
  {id:"receipt",  name:"Receipt",  faces:["mono"], draw:drawReceipt},
  {id:"calendar", name:"Calendar", faces:["slab", "sans"], draw:drawCalendar},
  {id:"ticket",   name:"Ticket",   faces:["wide"], draw:drawTicket},
  {id:"dial",     name:"Dial",     faces:["round"], draw:drawDial},
  {id:"skyline",  name:"Skyline",  faces:["wide"], draw:drawSkyline},
  {id:"matrix",   name:"Matrix",   faces:["sans", "narrow"], draw:drawMatrix},
  {id:"level",    name:"Level",    faces:["black", "sans"], draw:drawLevel},
  {id:"trail",    name:"Trail",    faces:["park"], draw:drawTrail},
];
function renderCard(template, palette, stats, scale = 1){
  const {canvas, ctx} = reportCanvas(Math.round(CARD_W*scale), Math.round(CARD_H*scale), palette.bg);
  ctx.scale(scale, scale); template.draw(ctx, palette, stats);
  return canvas;
}
