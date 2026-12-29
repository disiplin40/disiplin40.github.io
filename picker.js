// Export Data > Image: choose a template and a color, see the real image, save it.
const THUMB_SCALE = .2;
const imagePicker = {template:null, theme:"", stats:null, blob:null, previewJob:0, thumbJob:0};
const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));
const whenIdle = () => new Promise(resolve => window.requestIdleCallback ? requestIdleCallback(resolve, {timeout:300}) : setTimeout(resolve, 40));

function savedImageChoice(){
  const saved = store.get(KEY_IMAGE, {}), choice = isPlainObject(saved) ? saved : {};
  const known = id => THEMES.some(t => t.id === id), current = document.body.dataset.theme;
  return {template:CARD_TEMPLATES.find(t => t.id === choice.template) || CARD_TEMPLATES[0],
    theme:known(choice.theme) ? choice.theme : known(current) ? current : THEMES[0].id};
}
// The color is stored only once the user picks one; until then the image follows the app theme.
function rememberImageChoice(change){
  const saved = store.get(KEY_IMAGE, {});
  store.set(KEY_IMAGE, {...(isPlainObject(saved) ? saved : {}), ...change});
}

function imageOption(group, id, name, face){
  const label = document.createElement("label"), input = document.createElement("input"), text = document.createElement("span");
  label.className = "imgopt";
  input.type = "radio"; input.name = group; input.value = id;
  text.className = "imgname"; text.textContent = name;
  label.append(input, face, text);
  return label;
}
function buildImageOptions(){
  CARD_TEMPLATES.forEach(t => {
    const face = document.createElement("span"); face.className = "imgthumb"; face.id = `imgThumb-${t.id}`;
    $("imageTemplates").append(imageOption("imageTemplate", t.id, t.name, face));
  });
  THEMES.forEach(t => {
    const face = document.createElement("span"); face.className = "imgcolor"; face.dataset.theme = t.id;
    $("imageColors").append(imageOption("imageColor", t.id, t.name, face));
  });
}

// The file is ready before the tap on Save, because iPhone opens the share sheet only straight from a tap.
async function drawImagePreview(){
  const p = imagePicker, job = ++p.previewJob, stale = () => job !== p.previewJob, save = $("imageSave");
  p.blob = null; save.disabled = true; $("imageError").hidden = true;
  try{
    await nextFrame(); if(stale()) return;
    await cardFonts(p.template); if(stale()) return;
    const canvas = renderCard(p.template, cardPalette(p.theme), p.stats);
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `${p.template.name} image, ${THEMES.find(t => t.id === p.theme).name}. Day ${p.stats.elapsed} of ${CHALLENGE_DAYS}, ${p.stats.rate}% done.`);
    $("imagePreview").replaceChildren(canvas);
    const blob = await canvasBlob(canvas, "image/png"); if(stale()) return;
    p.blob = blob; save.disabled = false;
  }catch(e){ if(!stale()) $("imageError").hidden = false; }
}
// Small images come one at a time while the page is idle, the chosen one first.
async function drawImageThumbs(){
  const p = imagePicker, job = ++p.thumbJob, palette = cardPalette(p.theme);
  const order = [p.template, ...CARD_TEMPLATES.filter(t => t !== p.template)];
  for(const template of order){
    await cardFonts(template); await whenIdle();
    if(job !== p.thumbJob || !$("imageDialog").open) return;
    $(`imgThumb-${template.id}`).replaceChildren(renderCard(template, palette, p.stats, THUMB_SCALE));
  }
}

function showChosenTemplate(){
  const input = document.querySelector(`input[name="imageTemplate"][value="${imagePicker.template.id}"]`), strip = $("imageTemplates");
  input.checked = true;
  const box = input.parentElement.getBoundingClientRect(), view = strip.getBoundingClientRect();
  strip.scrollLeft += box.left + box.width/2 - view.left - view.width/2;
}
async function openImagePicker(){
  const p = imagePicker, dialog = $("imageDialog");
  Object.assign(p, savedImageChoice(), {stats:reportStats()});
  $("imagePreview").replaceChildren();
  document.querySelectorAll(".imgthumb").forEach(face => face.replaceChildren());
  document.querySelector(`input[name="imageColor"][value="${p.theme}"]`).checked = true;
  dialog.showModal(); showChosenTemplate();
  await drawImagePreview(); drawImageThumbs();
}
function bindImagePicker(){
  buildImageOptions();
  const dialog = $("imageDialog"), p = imagePicker;
  $("imageTemplates").onchange = e => {
    p.template = CARD_TEMPLATES.find(t => t.id === e.target.value); rememberImageChoice({template:p.template.id});
    showChosenTemplate(); drawImagePreview();
  };
  $("imageColors").onchange = async e => {
    p.theme = e.target.value; rememberImageChoice({theme:p.theme});
    p.thumbJob++;   // stop thumbnails in the old color
    const job = p.previewJob + 1;
    await drawImagePreview(); if(job === p.previewJob) drawImageThumbs();
  };
  $("imageSave").onclick = () => { if(p.blob) saveFile(p.blob, `disiplin-progress-${dateKey(new Date())}.png`); };
  $("imageClose").onclick = () => dialog.close();
  dialog.onclick = e => { if(e.target === dialog) dialog.close(); };
  dialog.onclose = () => { p.previewJob++; p.thumbJob++; p.blob = null; $("menuBtn").focus(); };
}
