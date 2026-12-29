const CSV_COLUMNS = ["type", "date", "id", "name", "time", "weekdays", "hijri", "status", "emotion", "why", "better", "text", "done", "rolled", "start", "raw"];

function backupData(){
  const dump = {app:"disiplin-40", version:1, exported:new Date().toISOString(),
    habits:store.get(KEY_HABITS, []), start:store.get(KEY_START, null), days:{}, tasks:{}};
  storedDayKeys().forEach(dk => { dump.days[dk] = store.get(DAY_PREFIX+dk); });
  storedTaskKeys().forEach(dk => { dump.tasks[dk] = store.get(TASKS_PREFIX+dk); });
  return dump;
}

function validDate(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const parsed = new Date(y, m-1, d);
  return parsed.getFullYear() === y && parsed.getMonth()+1 === m && parsed.getDate() === d;
}

function excelDate(value, row, order){
  if(validDate(value)) return value;
  if(/^\d{4}[\/.]\d{1,2}[\/.]\d{1,2}$/.test(value)){
    const [y, m, d] = value.split(/[\/.]/).map(Number);
    const key = `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
    if(validDate(key)) return key;
  }
  if(/^\d{1,2}[\/.\-]\d{1,2}[\/.\-](\d{2}|\d{4})$/.test(value)){
    let [a, b, y] = value.split(/[\/.\-]/).map(Number);
    if(y < 100) y += 2000;
    if(a <= 12 && b <= 12 && !order) throw Error(`Row ${row}: ambiguous date ${value}. Use YYYY-MM-DD.`);
    const inferred = a > 12 ? "dmy" : b > 12 ? "mdy" : order;
    if(order && inferred !== order) throw Error(`Row ${row}: conflicting date order in ${value}. Use YYYY-MM-DD.`);
    const m = inferred === "dmy" ? b : a, d = inferred === "dmy" ? a : b;
    const key = `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
    if(validDate(key)) return key;
  }
  if(/^\d{4,5}$/.test(value)){
    const serial = Number(value);
    const date = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
    const key = date.toISOString().slice(0, 10);
    if(serial >= 61 && serial < 100000 && validDate(key)) return key;
  }
  throw Error(`Row ${row}: invalid date ${value || "(empty)"}. Use YYYY-MM-DD.`);
}

function validateBackup(dump){
  if(!isPlainObject(dump) || dump.app !== "disiplin-40" || dump.version !== 1 || !Array.isArray(dump.habits) || !validDate(dump.start) || !isPlainObject(dump.days) || !isPlainObject(dump.tasks))
    throw Error("This file is not a valid Discipline version 1 backup.");
  const ids = new Set();
  dump.habits.forEach((h, i) => {
    if(!isPlainObject(h) || typeof h.id !== "string" || !h.id || ids.has(h.id) || typeof h.name !== "string" ||
      (h.time != null && typeof h.time !== "string") ||
      (h.days != null && (!Array.isArray(h.days) || h.days.some(n => !Number.isInteger(n) || n < 0 || n > 6))) ||
      (h.hijri != null && h.hijri !== true && h.hijri !== false && (!Array.isArray(h.hijri) || h.hijri.some(n => !Number.isInteger(n) || n < 1 || n > 30))))
      throw Error(`Habit ${i+1}: invalid or duplicate habit.`);
    ids.add(h.id);
  });
  Object.entries(dump.days).forEach(([dk, records]) => {
    if(!validDate(dk) || !isPlainObject(records)) throw Error(`Day ${dk}: invalid date or records.`);
    Object.entries(records).forEach(([id, rec]) => {
      if(!isPlainObject(rec) || ![0,1,2,3].includes(rec.status ?? 0) ||
        (rec.emotion != null && typeof rec.emotion !== "string") ||
        (rec.why != null && typeof rec.why !== "string") || (rec.better != null && typeof rec.better !== "string"))
        throw Error(`Day ${dk}, habit ${id}: invalid record.`);
    });
  });
  Object.entries(dump.tasks).forEach(([dk, tasks]) => {
    if(!validDate(dk) || !Array.isArray(tasks)) throw Error(`Tasks ${dk}: invalid date or list.`);
    tasks.forEach((t, i) => {
      if(!isPlainObject(t) || typeof t.id !== "string" || !t.id || typeof t.text !== "string" || typeof t.done !== "boolean" || (t.rolled != null && typeof t.rolled !== "boolean"))
        throw Error(`Tasks ${dk}, item ${i+1}: invalid task.`);
    });
  });
  return {exported:typeof dump.exported === "string" ? dump.exported.slice(0,10) : "", habits:dump.habits,
    start:dump.start, days:Object.entries(dump.days), tasks:Object.entries(dump.tasks)};
}

function readBackup(dump){
  if(!isPlainObject(dump) || dump.app !== "disiplin-40" || !Array.isArray(dump.habits))
    throw Error("This file is not a Discipline backup.");
  const datedEntries = (obj, valid) => isPlainObject(obj) ? Object.entries(obj).filter(([dk, v]) => validDate(dk) && valid(v)) : [];
  return {exported:typeof dump.exported === "string" ? dump.exported.slice(0, 10) : "",
    habits:dump.habits.filter(h => isPlainObject(h) && typeof h.id === "string"),
    start:validDate(dump.start) ? dump.start : typeof dateKey === "function" ? dateKey(new Date()) : new Date().toISOString().slice(0,10),
    days:datedEntries(dump.days, isPlainObject), tasks:datedEntries(dump.tasks, Array.isArray)};
}

function csvSafe(value){
  const text = String(value ?? "");
  return /^(?:\s*[=+\-@]|'\s*[=+\-@])/.test(text) ? "'" + text : text;
}
function csvCell(value){ return `"${csvSafe(value).replace(/"/g, '""')}"`; }
function csvRow(row){ return CSV_COLUMNS.map(key => csvCell(row[key])).join(";"); }

function csvData(dump){
  const rows = [CSV_COLUMNS.join(";"), csvRow({type:"META", start:dump.start, date:dump.exported.slice(0,10)})];
  dump.habits.forEach(h => rows.push(csvRow({type:"HABIT", id:h.id, name:h.name, time:h.time,
    weekdays:Array.isArray(h.days) ? h.days.join("|") : "", hijri:h.hijri === true ? "true" : Array.isArray(h.hijri) ? h.hijri.join("|") : "", raw:JSON.stringify(h)})));
  Object.entries(dump.days).forEach(([date, records]) => {
    rows.push(csvRow({type:"DAY", date}));
    Object.entries(records).forEach(([id, r]) => rows.push(csvRow({type:"RECORD", date, id, status:r.status ?? 0,
      emotion:r.emotion, why:r.why, better:r.better, raw:JSON.stringify(r)})));
  });
  Object.entries(dump.tasks).forEach(([date, tasks]) => {
    rows.push(csvRow({type:"TASK_DAY", date}));
    tasks.forEach(t => rows.push(csvRow({type:"TASK", date, id:t.id, text:t.text,
      done:t.done ? "true" : "false", rolled:t.rolled === true ? "true" : t.rolled === false ? "false" : "", raw:JSON.stringify(t)})));
  });
  return "\uFEFF" + rows.join("\r\n") + "\r\n";
}

function parseCsv(text, delimiter = ","){
  const rows = []; let fields = [], field = "", quoted = false, afterQuote = false, line = 1, rowLine = 1;
  text = text.replace(/^\uFEFF/, "");
  for(let i = 0; i < text.length; i++){
    const c = text[i];
    if(quoted){
      if(c === '"' && text[i+1] === '"'){ field += '"'; i++; }
      else if(c === '"'){ quoted = false; afterQuote = true; }
      else { field += c; if(c === "\n") line++; }
      continue;
    }
    if(c === '"' && !field && !afterQuote){ quoted = true; continue; }
    if(c === '"' || (afterQuote && c !== delimiter && c !== "\r" && c !== "\n")) throw Error(`Row ${line}: malformed quote.`);
    if(c === delimiter){
      fields.push(field); field = ""; afterQuote = false; continue;
    }
    if(c === "\r" || c === "\n"){
      if(c === "\r" && text[i+1] === "\n") i++;
      if(field || fields.length) rows.push({line:rowLine, fields:[...fields, field]});
      fields = []; field = ""; afterQuote = false; line++; rowLine = line; continue;
    }
    field += c;
  }
  if(quoted) throw Error(`Row ${rowLine}: unclosed quoted field.`);
  if(field || fields.length) rows.push({line:rowLine, fields:[...fields, field]});
  return rows;
}

function csvBackup(text){
  if(text.includes("\uFFFD")) throw Error("Text encoding is damaged. Save as CSV UTF-8 and import again.");
  const delimiter = text.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0].includes(";") ? ";" : ",";
  const rows = parseCsv(text, delimiter);
  if(!rows.length || rows[0].fields.join("|") !== CSV_COLUMNS.join("|")) throw Error("Row 1: invalid CSV header.");
  const dump = {app:"disiplin-40", version:1, exported:"", habits:[], start:"", days:{}, tasks:{}};
  let meta = false;
  let dateOrder = "";
  const dateColumns = [CSV_COLUMNS.indexOf("date"), CSV_COLUMNS.indexOf("start")];
  for(const {line, fields} of rows.slice(1)){
    for(const index of dateColumns){
      const value = fields[index] || "";
      if(!/^\d{1,2}[\/.\-]\d{1,2}[\/.\-](?:\d{2}|\d{4})$/.test(value)) continue;
      const [a, b] = value.split(/[\/.\-]/).map(Number);
      const found = a > 12 ? "dmy" : b > 12 ? "mdy" : "";
      if(found && dateOrder && found !== dateOrder) throw Error(`Row ${line}: conflicting date order in ${value}. Use YYYY-MM-DD.`);
      if(found) dateOrder = found;
    }
  }
  const undo = value => /^'(?:\s*[=+\-@]|'\s*[=+\-@])/.test(value) ? value.slice(1) : value;
  for(const {line, fields} of rows.slice(1)){
    if(fields.every(value => value === "")) continue;
    if(fields.length !== CSV_COLUMNS.length) throw Error(`Row ${line}: expected ${CSV_COLUMNS.length} columns, found ${fields.length}.`);
    const r = Object.fromEntries(CSV_COLUMNS.map((key, i) => [key, undo(fields[i])]));
    let raw = {};
    if(r.raw){ try{ raw = JSON.parse(r.raw); }catch(e){ throw Error(`Row ${line}: invalid raw data.`); }
      if(!isPlainObject(raw)) throw Error(`Row ${line}: invalid raw data.`); }
    if(r.type === "META"){
      if(meta) throw Error(`Row ${line}: duplicate META row.`);
      dump.start = r.start ? excelDate(r.start, line, dateOrder) : dateKey(new Date());
      dump.exported = r.date ? excelDate(r.date, line, dateOrder) : ""; meta = true;
    } else if(r.type === "HABIT"){
      if(!r.id) throw Error(`Row ${line}: habit needs an ID.`);
      const h = {...raw};
      if(r.id !== raw.id) h.id = r.id;
      if(r.name !== raw.name) h.name = r.name;
      const time = /^\d{1,2}:\d{2}$/.test(r.time) ? r.time.padStart(5, "0") : r.time;
      if(time && (!/^\d{2}:\d{2}$/.test(time) || Number(time.slice(0,2)) > 23 || Number(time.slice(3)) > 59)) throw Error(`Row ${line}: invalid time ${r.time}.`);
      if(time !== (raw.time ?? "")) h.time = time;
      const oldDays = Array.isArray(raw.days) ? raw.days.join("|") : "";
      if(r.weekdays !== oldDays){ if(r.weekdays) h.days = r.weekdays.split("|").map(Number); else delete h.days;
        if(h.days?.some(n => !Number.isInteger(n) || n < 0 || n > 6)) throw Error(`Row ${line}: invalid weekdays.`); }
      const oldHijri = raw.hijri === true ? "true" : Array.isArray(raw.hijri) ? raw.hijri.join("|") : "";
      const hijri = /^(true|false)$/i.test(r.hijri) ? r.hijri.toLowerCase() : r.hijri;
      if(hijri !== oldHijri){ if(hijri) h.hijri = hijri === "true" ? true : hijri === "false" ? false : hijri.split("|").map(Number); else delete h.hijri;
        if(Array.isArray(h.hijri) && h.hijri.some(n => !Number.isInteger(n) || n < 1 || n > 30)) throw Error(`Row ${line}: invalid Hijri dates.`); }
      dump.habits.push(h);
    } else if(r.type === "DAY" || r.type === "RECORD"){
      const date = excelDate(r.date, line, dateOrder);
      if(!dump.days[date]) dump.days[date] = {};
      if(r.type === "RECORD"){
        if(!r.id || r.status === "" || !/^[0-3]$/.test(r.status) || Object.prototype.hasOwnProperty.call(dump.days[date], r.id)) throw Error(`Row ${line}: invalid or duplicate record.`);
        const rec = {...raw};
        if(Number(r.status) !== (raw.status ?? 0)) rec.status = Number(r.status);
        for(const key of ["emotion", "why", "better"]){
          if(r[key] !== (raw[key] ?? "")) rec[key] = r[key] || (key === "emotion" ? null : "");
        }
        dump.days[date][r.id] = rec;
      }
    } else if(r.type === "TASK_DAY" || r.type === "TASK"){
      const date = excelDate(r.date, line, dateOrder);
      if(!dump.tasks[date]) dump.tasks[date] = [];
      if(r.type === "TASK"){
        r.done = r.done.toLowerCase(); r.rolled = r.rolled.toLowerCase();
        if(!r.id || !["true","false"].includes(r.done) || !["true","false",""].includes(r.rolled)) throw Error(`Row ${line}: invalid task.`);
        const task = {...raw};
        if(r.id !== raw.id) task.id = r.id;
        if(r.text !== raw.text) task.text = r.text;
        if((r.done === "true") !== raw.done) task.done = r.done === "true";
        if(r.rolled !== (raw.rolled == null ? "" : String(raw.rolled))){ if(r.rolled) task.rolled = r.rolled === "true"; else delete task.rolled; }
        dump.tasks[date].push(task);
      }
    } else throw Error(`Row ${line}: unknown type ${r.type || "(empty)"}.`);
  }
  if(!meta) throw Error("Row 2: missing META row.");
  return validateBackup(dump);
}

async function saveFile(blob, name){
  if(/iPhone|iPad|iPod/.test(navigator.userAgent) && typeof File !== "undefined" && navigator.canShare){
    const file = new File([blob], name, {type:blob.type});
    if(navigator.canShare({files:[file]})){
      try{ await navigator.share({files:[file], title:"Discipline · 40 Days"}); return; }
      catch(e){ if(e.name === "AbortError") return; }
    }
  }
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = name; document.body.append(link); link.click();
  setTimeout(() => { URL.revokeObjectURL(url); link.remove(); }, 10000);
}

function exportData(){ return saveFile(new Blob([JSON.stringify(backupData(), null, 2)], {type:"application/json"}), `disiplin-backup-${dateKey(new Date())}.json`); }
function exportCsv(){ return saveFile(new Blob([csvData(backupData())], {type:"text/csv;charset=utf-8"}), `disiplin-backup-${dateKey(new Date())}.csv`); }

async function importFromFile(file){
  try{
    const ext = file.name.toLowerCase().split(".").pop();
    if(!["json", "csv"].includes(ext)) throw Error("Choose a .json or .csv file.");
    const text = await file.text();
    const backup = ext === "csv" ? csvBackup(text) : readBackup(JSON.parse(text));
    const from = backup.exported ? ` from ${backup.exported}` : "";
    if(!confirm(`Replace all current data with this backup${from}?\n${backup.habits.length} habits, ${backup.days.length} days of records.`)) return;
    clearAppData();
    habits = backup.habits; saveHabits();
    startDate = backup.start; store.set(KEY_START, startDate);
    backup.days.forEach(([dk, rec]) => store.set(DAY_PREFIX+dk, rec));
    backup.tasks.forEach(([dk, tasks]) => store.set(TASKS_PREFIX+dk, tasks));
    rolloverTasks(); render();
  }catch(e){ alert(e instanceof SyntaxError ? "Invalid JSON: " + e.message : e.message); }
}

function reportStats(){
  let done = 0, due = 0, elapsed = 0;
  const perHabit = habits.map(h => ({name:h.name || "Untitled", done:0, due:0}));
  const daily = [];
  const last = dateKey(addDays(parseKey(startDate), CHALLENGE_DAYS - 1));
  for(let i = 0; i < CHALLENGE_DAYS; i++){
    const date = dateKey(addDays(parseKey(startDate), i));
    const future = date > dateKey(new Date());
    if(!future) elapsed++;
    const rec = getDay(date), t = tally(date, rec);
    const marked = habits.some(h => statusOf(rec, h.id) > 0);
    daily.push({date, ok:t.ok, due:t.due, status:future ? "future" : !marked ? "unmarked" : t.due && t.ok === t.due ? "done" : t.ok ? "partial" : "missed"});
  }
  storedDayKeys().filter(dk => dk >= startDate && dk <= last && dk <= dateKey(new Date())).forEach(dk => {
    const rec = getDay(dk);
    if(!habits.some(h => statusOf(rec, h.id) > 0)) return;
    const count = tally(dk, rec); done += count.ok; due += count.due;
    habits.forEach((h, index) => { if(isScheduled(h, dk) || statusOf(rec, h.id) > 0){ perHabit[index].due++; if(statusOf(rec, h.id) === STATUS_DONE) perHabit[index].done++; } });
  });
  return {done, due, elapsed, rate:due ? Math.round(done/due*100) : 0, current:currentStreak(), best:bestStreak(), perHabit, daily};
}

function reportDate(value){ const d = parseKey(value); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; }
function reportCanvas(width, height, background){
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = background; ctx.fillRect(0, 0, width, height);
  return {canvas, ctx};
}
function fittedText(ctx, value, maxWidth){
  const clean = String(value).replace(/\s+/g, " ").trim();
  // Split by visible character so that a joined emoji is never cut in half.
  const chars = Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(clean), s => s.segment) : Array.from(clean);
  let text = clean;
  while(ctx.measureText(text).width > maxWidth && chars.length > 1){ chars.pop(); text = chars.join("").trimEnd() + "…"; }
  return text;
}

// ---------- drawing helpers shared by the image templates and the PDF report ----------
const percentOf = (part, whole) => whole ? Math.round(part/whole*100) : 0;
const countDays = n => `${n} ${n === 1 ? "day" : "days"}`;

function strokeLine(ctx, points, color, width, dash = []){
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = dash.length ? "butt" : "round"; ctx.lineJoin = "round"; ctx.setLineDash(dash);
  ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.restore();
}

// Logo 1C: the shapes of logo-1c.svg, placed by the top-left corner of the drawn mark (310 x 170 units).
function reportLogo(ctx, x, y, scale, colors){
  ctx.save(); ctx.translate(x - 101*scale, y - 171*scale); ctx.scale(scale, scale);
  ctx.lineWidth = 22; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.strokeStyle = colors.four; ctx.stroke(new Path2D("M184 182L112 288H212M194 238V330"));
  ctx.strokeStyle = colors.ring; ctx.stroke(new Path2D("M326.0 182.0A74 74 0 1 1 256.5 230.7"));
  ctx.fillStyle = colors.dot; ctx.beginPath(); ctx.arc(283.6, 195.4, 13, 0, 2*Math.PI); ctx.fill();
  ctx.restore();
}

const shadeOf = day => Math.min(3, Math.floor(day.ok/day.due*4));

// Best first; a habit that never came up has no percentage and goes last.
function rankedHabits(stats){
  const share = h => h.due ? h.done/h.due : -1;
  return [...stats.perHabit].sort((a, b) => share(b) - share(a) || b.due - a.due);
}

function canvasBlob(canvas, type, quality){ return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error("Could not create report image.")), type, quality)); }
