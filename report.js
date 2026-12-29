// The PDF report: A4 pages in the style of the Poster template, in the current app theme.
const PDF_W = 1080, PDF_H = 1528, PDF_SCALE = 2, PDF_QUALITY = .9;   // A4 on the poster grid, about 260 dpi in print
const PDF_FACES = {faces:["poster", "narrow"]};
const PDF_BOTTOM = 1448, PDF_FOOT = 1488;
const PDF_ROW = {size:28, leading:32, minPad:12, maxPad:40, maxLines:8};

function trendChart(ctx, c, stats, x, y, w, h){
  const left = x + 68, width = w - 68, step = width/CHALLENGE_DAYS, level = share => y + h*(1 - share);
  const runs = []; let run = null;
  stats.daily.forEach((day, i) => {
    if(day.status === "future" || day.status === "unmarked"){ run = null; return; }
    if(!run) runs.push(run = []);
    run.push([left + (i+.5)*step, level(dayShare(day))]);
  });
  ctx.fillStyle = c.tints[0];
  runs.filter(points => points.length > 1).forEach(points => {
    ctx.beginPath(); ctx.moveTo(points[0][0], y + h);
    points.forEach(([px, py]) => ctx.lineTo(px, py));
    ctx.lineTo(points[points.length-1][0], y + h); ctx.fill();
  });
  [0, 50, 100].forEach(n => {
    cardRule(ctx, left, level(n/100) - 1, width, c.line);
    cardText(ctx, `${n}%`, left - 12, level(n/100) + 8, 24, NARROW, c.muted, "right");
  });
  runs.forEach(points => {
    if(points.length > 1) strokeLine(ctx, points, c.accent, 5);
    else cardRule(ctx, points[0][0] - 5, points[0][1] - 5, 10, c.accent, 10);
  });
  if(stats.due) strokeLine(ctx, [[left, level(rateShare(stats))], [left + width, level(rateShare(stats))]], c.today, 3, [10, 7]);
  else cardText(ctx, "The line starts with your first check-in", left, level(.5) - 16, 28, NARROW, c.muted);
  [1, 10, 20, 30, 40].forEach(n => cardText(ctx, n === 1 ? "Day 1" : String(n), left + (n-.5)*step, y + h + 36, 24, NARROW, c.muted, n === 1 ? "left" : "center"));
}

function weekdayRows(ctx, c, stats, x, y, w, row){
  WEEKDAY_ORDER.forEach((weekday, n) => {
    const days = stats.daily.filter(d => d.status !== "future" && d.status !== "unmarked" && parseKey(d.date).getDay() === weekday);
    const ok = days.reduce((sum, d) => sum + d.ok, 0), due = days.reduce((sum, d) => sum + d.due, 0), top = y + n*row;
    cardText(ctx, WEEK_LABELS[n], x, top + 34, 28, NARROW, c.ink);
    cardText(ctx, countDays(days.length), x + 68, top + 34, 24, NARROW, c.muted);
    cardText(ctx, due ? `${percentOf(ok, due)}%` : "–", x + w, top + 34, 32, POSTER, due ? c.ink : c.muted, "right");
    cardRule(ctx, x, top + 43, w, c.line, 8);
    if(due) cardRule(ctx, x, top + 43, w*ok/due, c.accent, 8);
  });
}

function pdfOverview(ctx, c, stats){
  const {x, tile, gap, col} = POSTER_GRID, trendWidth = col(5) - gap - 34 - x, weekWidth = tile*3 + gap*2;
  posterTop(ctx, c, stats);
  cardText(ctx, "Daily trend", x, 1050, 34, POSTER, c.ink);
  if(stats.due){
    const used = cardText(ctx, `Overall ${stats.rate}%`, x + trendWidth, 1050, 26, NARROW, c.muted, "right");
    strokeLine(ctx, [[x + trendWidth - used - 56, 1041], [x + trendWidth - used - 12, 1041]], c.today, 3, [10, 7]);
  }
  cardRule(ctx, x, 1064, trendWidth, c.line);
  trendChart(ctx, c, stats, x, 1096, trendWidth, 312);
  cardText(ctx, "By weekday", col(5), 1050, 34, POSTER, c.ink);
  cardRule(ctx, col(5), 1064, weekWidth, c.line);
  weekdayRows(ctx, c, stats, col(5), 1070, weekWidth, 54);
  const note = !stats.perHabit.length ? "Add a habit in the app and its results get their own page." : hasStatus(stats, "unmarked") && stats.due ? "Gaps in the line are days without a check-in" : "";
  cardText(ctx, note, x, PDF_FOOT, 24, NARROW, c.muted);
}

// A name keeps all its words on as many lines as it needs. Only an imported name beyond every limit is cut.
function nameLines(ctx, value, size, width){
  ctx.font = `${size}px ${NARROW}`;
  const lines = wrapText(ctx, value, width), max = PDF_ROW.maxLines;
  return lines.length > max ? [...lines.slice(0, max - 1), fittedText(ctx, lines.slice(max - 1).join(" "), width)] : lines;
}

// Returns the bottom of the block, so that the list can start below the longer name.
function pdfHighlight(ctx, c, x, w, label, habit, fallback, color){
  cardRule(ctx, x, 174, w, color, 8);
  cardText(ctx, label, x, 226, 34, POSTER, c.ink);
  if(!habit){ cardText(ctx, fallback, x, 276, 32, NARROW, c.muted); return 276; }
  flushText(ctx, `${percentOf(habit.done, habit.due)}%`, x, 386, 190, POSTER, c.ink);
  const lines = nameLines(ctx, habit.name, 32, w), bottom = 436 + lines.length*37;
  lines.forEach((line, i) => cardText(ctx, line, x, 436 + i*37, 32, NARROW, c.ink));
  cardText(ctx, `${habit.done} of ${habit.due} check-ins`, x, bottom, 28, NARROW, c.muted);
  return bottom;
}
function pdfHighlights(ctx, c, ranked, weakest){
  const {x, tile, gap, col} = POSTER_GRID, half = tile*4 + gap*3, counted = ranked.filter(h => h.due), best = counted[0];
  return Math.max(
    pdfHighlight(ctx, c, x, half - 24, "Strongest", best && best.done ? best : null, best ? "Nothing done yet" : "No check-ins yet", c.accent),
    pdfHighlight(ctx, c, col(4), half, "Needs focus", weakest, counted.length > 1 ? "Nothing, every habit is at 100%" : best ? "Needs two habits to compare" : "No check-ins yet", c.today));
}

function pdfHabitRow(ctx, c, {habit, lines}, y, height, color){
  const {x, w, tile, gap, col, pair} = POSTER_GRID, first = y + (height - lines.length*PDF_ROW.leading)/2 + 26;
  cardRule(ctx, x, y, w, c.line);
  cardText(ctx, habit.due ? `${percentOf(habit.done, habit.due)}%` : "–", x, first + 2, 34, POSTER, habit.due ? c.ink : c.muted);
  lines.forEach((line, i) => cardText(ctx, line, col(1), first + i*PDF_ROW.leading, PDF_ROW.size, NARROW, c.ink));
  if(!habit.due) return cardText(ctx, "No check-ins yet", col(6), first, 26, NARROW, c.muted);
  cardText(ctx, `${habit.done} of ${habit.due}`, col(5) + tile - 14, first, 26, NARROW, c.muted, "right");
  cardRule(ctx, col(6), first - 16, pair, c.line, 12);
  cardRule(ctx, col(6), first - 16, pair*habit.done/habit.due, color, 12);
}

// Splits the rows over pages: as few pages as possible, then as much air as still fits on them.
function paginateRows(rows, firstTop, laterTop){
  const split = pad => {
    const pages = [[]]; let y = firstTop;
    rows.forEach(row => {
      const height = row.lines.length*PDF_ROW.leading + pad;
      if(y + height > PDF_BOTTOM && y > laterTop){ pages.push([]); y = laterTop; }
      pages[pages.length-1].push({row, y, height}); y += height;
    });
    return pages;
  };
  let pad = PDF_ROW.minPad; const fewest = split(pad).length;
  while(pad < PDF_ROW.maxPad && split(pad + 1).length === fewest) pad++;
  return split(pad);
}

// Each entry draws one page; the canvases are made one at a time, because a phone has little canvas memory.
function pdfPages(c, stats){
  const {x, w, tile, gap, col} = POSTER_GRID, overview = ctx => pdfOverview(ctx, c, stats);
  if(!stats.perHabit.length) return [overview];
  const ranked = rankedHabits(stats), counted = ranked.filter(h => h.due), last = counted[counted.length-1];
  const weakest = counted.length > 1 && last.done < last.due ? last : null;
  const {ctx:ruler} = reportCanvas(1, 1, c.bg), rows = ranked.map(habit => ({habit, lines:nameLines(ruler, habit.name, PDF_ROW.size, tile*4 + gap*3 - 10)}));
  const listTop = pdfHighlights(ruler, c, ranked, weakest) + 92;
  return [overview, ...paginateRows(rows, listTop, 214).map((list, page) => ctx => {
    posterHead(ctx, c, stats);
    if(!page) pdfHighlights(ctx, c, ranked, weakest);
    cardText(ctx, page ? "All habits, continued" : "All habits", x, (page ? 214 : listTop) - 14, 34, POSTER, c.ink);
    list.forEach(({row, y, height}) => pdfHabitRow(ctx, c, row, y, height, row.habit === weakest ? c.today : c.accent));
  })];
}
function pdfPageCanvas(pages, index, c, scale = PDF_SCALE){
  const {canvas, ctx} = reportCanvas(PDF_W*scale, PDF_H*scale, c.bg);
  ctx.scale(scale, scale); pages[index](ctx);
  cardText(ctx, `Page ${index+1} of ${pages.length}`, POSTER_GRID.x + POSTER_GRID.w, PDF_FOOT, 24, NARROW, c.muted, "right");
  return canvas;
}

// One JPEG per page inside a minimal PDF 1.4 file.
function pdfFile(images){
  const encoder = new TextEncoder(), parts = [], offsets = [0], info = 3 + images.length*3; let size = 0;
  const add = part => { parts.push(part); size += typeof part === "string" ? encoder.encode(part).length : part.length; };
  const object = (n, body) => { offsets[n] = size; add(`${n} 0 obj\n${body}\nendobj\n`); };
  add("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R /Lang (en) >>");
  object(2, `<< /Type /Pages /Kids [${images.map((_, i) => `${3+i*3} 0 R`).join(" ")}] /Count ${images.length} >>`);
  images.forEach((image, i) => {
    const page = 3+i*3, picture = page+1, content = page+2, stream = "q 595 0 0 842 0 0 cm /Im0 Do Q";
    object(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${picture} 0 R >> >> /Contents ${content} 0 R >>`);
    offsets[picture] = size; add(`${picture} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${PDF_W*PDF_SCALE} /Height ${PDF_H*PDF_SCALE} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`);
    add(image); add("\nendstream\nendobj\n");
    object(content, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  object(info, "<< /Title (Discipline, 40 Days) >>");
  const xref = size;
  add(`xref\n0 ${info+1}\n0000000000 65535 f \n`);
  for(let i = 1; i <= info; i++) add(`${String(offsets[i]).padStart(10,"0")} 00000 n \n`);
  add(`trailer\n<< /Size ${info+1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, {type:"application/pdf"});
}
async function makePdf(){
  const stats = reportStats(), c = cardPalette(document.body.dataset.theme), images = [];
  await cardFonts(PDF_FACES);
  const pages = pdfPages(c, stats);
  for(let i = 0; i < pages.length; i++){
    const canvas = pdfPageCanvas(pages, i, c), blob = await canvasBlob(canvas, "image/jpeg", PDF_QUALITY);
    canvas.width = canvas.height = 0;   // gives the memory back at once
    images.push(new Uint8Array(await blob.arrayBuffer()));
  }
  return pdfFile(images);
}

// iPhone opens the share sheet only straight from a tap, so the file is made when the Export menu opens.
// The key holds everything the report shows; a tap after any change makes a new file.
const pdfReady = {key:"", blob:null, work:null};
function pdfKey(){
  const {exported, ...data} = backupData();
  return JSON.stringify([data, habits, startDate, dateKey(new Date()), document.body.dataset.theme]);
}
function preparePdf(){
  const key = pdfKey();
  if(key === pdfReady.key) return pdfReady.work;
  const work = makePdf().then(blob => { if(pdfReady.work === work) pdfReady.blob = blob; return blob; },
    e => { if(pdfReady.work === work) pdfReady.key = ""; throw e; });
  Object.assign(pdfReady, {key, blob:null, work});
  return work;
}
async function exportPdf(){
  const work = preparePdf(), blob = pdfReady.blob || await work;   // no await when the file is ready: share must run inside the tap
  return saveFile(blob, `disiplin-report-${dateKey(new Date())}.pdf`);
}
