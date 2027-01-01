const styleMenu = document.querySelector(".style-menu");
const STYLES = [...document.querySelectorAll(".styles [data-style]")].map(button => button.dataset.style);

function setStyle(style) {
  for (const name of STYLES) document.body.classList.toggle(`cypher-style-${name}`, name == style);
  for (const button of document.querySelectorAll("[data-style]")) button.setAttribute("aria-pressed", button.dataset.style == style);
  // Phones show its name in the bar
  const {dataset, textContent} = document.querySelector(`#styles [data-style="${style}"]`);
  styleMenu.querySelector(".name").textContent = textContent;
  styleMenu.querySelector(".short-name").textContent = dataset.short ?? textContent;
  styleMenu.setAttribute("aria-label", `Interface style: ${textContent}`);
  for (const picture of document.querySelectorAll("[data-picture]")) {
    picture.src = picture.parentElement.href = `pictures/${style}/${picture.dataset.picture}.webp`;
  }
}

// The script at the start of the page has already chosen the style
setStyle(STYLES.find(style => document.body.classList.contains(`cypher-style-${style}`)));

// The fonts, background, and pictures of a style are loaded before it's shown. Otherwise, the page would flash in other fonts.
const loading = {};
const loadedImages = [];  // keeps them in memory
function loadStyle(style) {
  return loading[style] ??= Promise.allSettled([...loadLook(style), ...loadPictures(style)]);
}
function loadImage(address) {
  const image = new Image();
  image.src = address;
  loadedImages.push(image);
  return image.decode();
}
// The fonts, and the background of the page
function loadLook(style) {
  const example = document.createElement("div");
  example.className = `cypher-new-ui cypher-style-${style}`;
  example.style.background = "var(--cypher-sheet)";
  document.body.append(example);
  const values = getComputedStyle(example);
  const families = ["--cypher-font", "--cypher-title-font"].flatMap(name => values.getPropertyValue(name).split(","));
  const backgrounds = [...values.backgroundImage.matchAll(/url\("(.+?)"\)/g)].map(match => match[1]);
  example.remove();
  return [
    ...[...new Set(families)].flatMap(family => [400, 700].map(weight => document.fonts.load(`${weight} 16px ${family}`))),
    ...backgrounds.map(loadImage)
  ];
}
function loadPictures(style) {
  return [...document.querySelectorAll("main [data-picture]")].map(({dataset}) => loadImage(`pictures/${style}/${dataset.picture}.webp`));
}

// The other styles load after the page, one after the other, unless the visitor wants to save data
addEventListener("load", async () => {
  if (navigator.connection?.saveData) return;
  for (const style of STYLES) await loadStyle(style);
});

let chosen;
async function chooseStyle(style) {
  // Not there when it's blocked
  if (!document.body.classList.contains(`cypher-style-${style}`)) window.goatcounter?.count?.({path: `style-${style}`, title: `Style: ${style}`, event: true});
  // On a slow connection, the style changes after a second, even if something is missing
  chosen = style;
  await Promise.race([loadStyle(style), new Promise(resolve => setTimeout(resolve, 1000))]);
  if (chosen != style) return;
  setStyle(style);
  if (viewer.open) showPicture(shown);
  try { localStorage.setItem("style", style); } catch { /* not available for local files in some browsers */ }
}
document.addEventListener("click", ({target}) => {
  const button = target.closest("[data-style]");
  if (button) chooseStyle(button.dataset.style);
});

// On phones, two buttons open the contents and the styles. They close after a choice, a tap next to them, or Escape.
const menus = [...document.querySelectorAll(".phone-bar [aria-controls]")].map(button => ({button, list: document.getElementById(button.getAttribute("aria-controls"))}));
function toggleMenu({button, list}, open) {
  button.setAttribute("aria-expanded", open);
  list.classList.toggle("open", open);
}
document.addEventListener("click", event => {
  const {target} = event;
  // A tap on the page only closes them, and doesn't open a picture or a link below the finger
  if (target.closest("main") && menus.some(({list}) => list.classList.contains("open"))) {
    event.preventDefault();
    event.stopPropagation();
  }
  for (const menu of menus) {
    const open = menu.list.classList.contains("open");
    if (menu.button.contains(target)) toggleMenu(menu, !open);
    else if (open && (target.closest("a, button") || !menu.list.contains(target))) toggleMenu(menu, false);
  }
}, {capture: true});
document.addEventListener("keydown", ({key}) => {
  const menu = menus.find(({list}) => list.classList.contains("open"));
  if (key != "Escape" || !menu) return;
  toggleMenu(menu, false);
  menu.button.focus();
});

// The title, or the logos on phones, lead to the top, without the chapter in the address and without loading the page again
for (const link of document.querySelectorAll(".home")) link.addEventListener("click", event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  opened = null;
  viewer.close();
  if (location.hash) history.pushState(null, "", location.pathname + location.search);
  scrollTo({top: 0});
  finishScroll(() => 0);
});

// Sometimes, a smooth scroll stops before its end. In that case, the page jumps the rest of the way. The position is measured
// again at the end, because the page can get longer or shorter.
let stopWaiting;
function finishScroll(getPosition) {
  stopWaiting?.abort();
  if (Math.abs(scrollY - getPosition()) <= 1) return;
  const waiting = stopWaiting = new AbortController();
  const finish = () => {
    if (waiting.signal.aborted) return;
    waiting.abort();
    const top = getPosition();
    if (Math.abs(scrollY - top) > 1) scrollTo({top, behavior: "instant"});
  };
  addEventListener("scrollend", finish, {signal: waiting.signal});
  setTimeout(finish, 1500);
}
function getPositionOf(element) {
  const root = document.documentElement;
  const top = element.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(root).scrollPaddingTop);
  return Math.max(0, Math.min(top, root.scrollHeight - root.clientHeight));
}
document.addEventListener("click", event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  const target = document.getElementById(event.target.closest("a[href^='#']")?.hash.slice(1));
  if (target) finishScroll(() => getPositionOf(target));
});

// A click on a picture shows it in full size below the header, with buttons for the others. The header still works, so that
// the style can be changed. Another click or Escape closes the picture.
const viewer = document.querySelector("#viewer");
const page = document.querySelector(".columns");
const pictures = [...document.querySelectorAll("[data-picture]")];
let shown = 0;
let opened;  // the picture on the page that was clicked, and where it was
new ResizeObserver(([{target}]) => document.documentElement.style.setProperty("--header-height", `${target.offsetHeight}px`)).observe(document.querySelector("header"));
function showPicture(index) {
  shown = (index + pictures.length) % pictures.length;
  const {src, alt} = pictures[shown];
  viewer.querySelector("img").src = src;
  viewer.querySelector("figcaption").textContent = alt;
  viewer.querySelector(".number").textContent = `${shown + 1} / ${pictures.length}`;
}
document.querySelector("main").addEventListener("click", event => {
  const picture = event.target.closest("figure a")?.querySelector("[data-picture]");
  if (!picture || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  showPicture(pictures.indexOf(picture));
  opened = {picture, top: picture.getBoundingClientRect().top};
  page.inert = true;
  viewer.show();
});
viewer.addEventListener("click", ({target}) => {
  if (target.matches(".previous")) showPicture(shown - 1);
  else if (target.matches(".next")) showPicture(shown + 1);
  else viewer.close();
});
// On touch screens, the picture follows the finger, and a swipe shows the next one
const image = viewer.querySelector("img");
let swipeStart = null;
let swiped = 0;
function endSwipe(change) {
  if (swipeStart === null) return;
  const from = swiped;
  swipeStart = null;
  swiped = 0;
  image.style.transform = "";
  if (change) showPicture(shown - Math.sign(from));
  if (!from || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // The next picture comes in from the other side. After a short swipe, the same one goes back.
  const start = change ? -Math.sign(from) * innerWidth : from;
  image.animate([{transform: `translateX(${start}px)`}, {transform: "none"}], {duration: 200, easing: "ease-out"});
}
viewer.addEventListener("touchstart", ({touches}) => {
  // Two fingers zoom, and one finger moves a zoomed picture
  if (touches.length > 1 || (visualViewport?.scale ?? 1) > 1.01) endSwipe(false);
  else swipeStart = touches[0].clientX;
}, {passive: true});
viewer.addEventListener("touchmove", event => {
  if (swipeStart === null) return;
  swiped = event.touches[0].clientX - swipeStart;
  image.style.transform = `translateX(${swiped}px)`;
  // Otherwise, the browser takes it for scrolling and ignores a tap right after it
  if (event.cancelable && Math.abs(swiped) > 10) event.preventDefault();
}, {passive: false});
viewer.addEventListener("touchend", () => endSwipe(Math.abs(swiped) > 50));
viewer.addEventListener("touchcancel", () => endSwipe(false));
viewer.addEventListener("close", () => {
  page.inert = false;
  // The styles have different fonts, so the page can be longer or shorter than before
  if (opened) scrollBy({top: opened.picture.getBoundingClientRect().top - opened.top, behavior: "instant"});
});
document.addEventListener("keydown", ({key}) => {
  if (!viewer.open) return;
  if (key == "ArrowLeft") showPicture(shown - 1);
  if (key == "ArrowRight") showPicture(shown + 1);
  if (key == "Escape") viewer.close();
});

// Long lists only show their first entries
document.querySelector(".more").addEventListener("click", ({currentTarget: button}) => {
  const open = button.getAttribute("aria-expanded") != "true";
  button.setAttribute("aria-expanded", open);
  button.textContent = open ? "Show fewer" : "Show all";
  for (const entry of button.previousElementSibling.querySelectorAll("li:nth-child(n + 5)")) entry.hidden = !open;
});

// A link to a question also opens it, even if it's already in the address
function openQuestion(hash) {
  const question = document.getElementById(hash.slice(1));
  if (question?.matches("details")) question.open = true;
}
document.addEventListener("click", ({target}) => {
  const link = target.closest("a[href^='#']");
  if (link) openQuestion(link.hash);
});
addEventListener("hashchange", () => openQuestion(location.hash));
openQuestion(location.hash);

// The chapter in view is marked in the contents
const chapters = [...document.querySelectorAll("section")];
const parts = [...document.querySelectorAll("h2.part")];
function markChapter() {
  const current = chapters.findLast(chapter => chapter.getBoundingClientRect().top < innerHeight / 3) ?? chapters[0];
  for (const link of document.querySelectorAll("nav a")) link.classList.toggle("current", link.hash == `#${current.id}`);
  // Tablets only show the parts
  const part = parts.findLast(part => part.getBoundingClientRect().top < innerHeight / 3);
  for (const link of document.querySelectorAll("nav .part")) link.classList.toggle("current-part", link.hash == `#${part?.id}`);
}
addEventListener("scroll", markChapter, {passive: true});
markChapter();
