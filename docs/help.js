// The style from the address, such as index.html?style=fantasy, or the last one that was chosen
const STYLES = [...document.querySelectorAll(".styles [data-style]")].map(button => button.dataset.style);

function setStyle(style) {
  for (const name of STYLES) document.body.classList.toggle(`cypher-style-${name}`, name == style);
  for (const button of document.querySelectorAll("[data-style]")) button.setAttribute("aria-pressed", button.dataset.style == style);
  for (const picture of document.querySelectorAll("[data-picture]")) {
    picture.src = picture.parentElement.href = `pictures/${style}/${picture.dataset.picture}.webp`;
  }
}

const saved = () => { try { return localStorage.getItem("style"); } catch { return null; } };
setStyle([new URLSearchParams(location.search).get("style"), saved()].find(style => STYLES.includes(style)) ?? "standard");

document.addEventListener("click", ({target}) => {
  const style = target.closest("[data-style]")?.dataset.style;
  if (!style) return;
  setStyle(style);
  if (viewer.open) showPicture(shown);
  try { localStorage.setItem("style", style); } catch { /* not available for local files in some browsers */ }
});

// The title leads to the top, without the chapter in the address and without loading the page again
document.querySelector(".home").addEventListener("click", event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  opened = null;
  viewer.close();
  if (location.hash) history.pushState(null, "", location.pathname + location.search);
  scrollTo({top: 0});
});

// A click on a picture shows it in full size below the header, with buttons for the others. The header still works, so that
// the style can be changed. Another click or Escape closes the picture.
const viewer = document.querySelector("#viewer");
const page = document.querySelector(".columns");
const pictures = [...document.querySelectorAll("[data-picture]")];
let shown = 0;
let opened;  // the picture on the page that was clicked, and where it was
new ResizeObserver(([{target}]) => viewer.style.setProperty("--header-height", `${target.offsetHeight}px`)).observe(document.querySelector("header"));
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

// The chapter in view is marked in the contents
const chapters = [...document.querySelectorAll("section")];
function markChapter() {
  const current = chapters.findLast(chapter => chapter.getBoundingClientRect().top < innerHeight / 3) ?? chapters[0];
  for (const link of document.querySelectorAll("nav a")) link.classList.toggle("current", link.hash == `#${current.id}`);
}
addEventListener("scroll", markChapter, {passive: true});
markChapter();
