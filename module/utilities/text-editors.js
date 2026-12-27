/**
 * In the New UI, a click anywhere in the notes or a description edits the text, and a click elsewhere on the sheet closes the editor.
 * The text is saved while typing.
 */

const EDITORS = ".cyphersystem prose-mirror[toggled]";
const AUTOSAVE_INTERVAL = 2000;
const INTERACTIVE = "a, button, summary, input, select, label, [data-action]";

export function activateTextEditors(body) {
  body.addEventListener("click", onClick);
  body.addEventListener("open", onOpen, true);
}

function onOpen(event) {
  if (event.target.matches(EDITORS)) autosave(event.target);
}

function autosave(editor) {
  const sheet = foundry.applications.instances.get(editor.closest(".application")?.id);
  if (!sheet?.document) return;
  let saved = editor.value;
  let changed = false;

  // Updating the sheet would close the editor
  function save() {
    const value = editor.value;
    if (value === saved) return;
    saved = value;
    changed = true;
    sheet.document.update({[editor.name]: value}, {render: false});
  }
  const timer = setInterval(save, AUTOSAVE_INTERVAL);

  // Also happens if the sheet is closed or updated. The last update shows the new text on all sheets.
  editor.addEventListener("close", () => {
    clearInterval(timer);
    if (changed || editor.value !== saved) sheet.document.update({[editor.name]: editor.value}, {diff: false});
  }, {once: true});
}

function onClick(event) {
  const target = event.target;
  const editor = target.closest(EDITORS);
  saveOtherEditors(target, editor);
  if (!editor || editor.open || editor.disabled || target.closest(INTERACTIVE)) return;
  if (!target.ownerDocument.getSelection().isCollapsed) return;  // the text was selected, for example to copy it
  openEditor(editor, event);
}

// Menus and windows of the editor itself aren't part of the sheet, so using them doesn't close the editor
function saveOtherEditors(target, editor) {
  const sheet = target.closest(".cyphersystem.application");
  if (!sheet) return;
  for (const other of sheet.querySelectorAll("prose-mirror[toggled].active")) {
    if (other !== editor) other.open = false;
  }
}

function openEditor(editor, {clientX, clientY}) {
  const oldTop = editor.querySelector(".editor-content").getBoundingClientRect().top;
  editor.addEventListener("open", () => {
    const content = editor.querySelector(".editor-content.ProseMirror") ?? editor.querySelector(".ProseMirror");
    content.focus({preventScroll: true});
    // The menu moves the text down
    const y = clientY + content.getBoundingClientRect().top - oldTop;
    placeCursor(content, clientX, y);
  }, {once: true});
  editor.open = true;
}

// At the clicked position, or at the end if the click was below the text
function placeCursor(content, x, y) {
  const document = content.ownerDocument;
  const range = document.caretRangeFromPoint?.(x, y);
  const selection = document.getSelection();
  if (range && content.contains(range.startContainer)) selection.collapse(range.startContainer, range.startOffset);
  else {
    selection.selectAllChildren(content);
    selection.collapseToEnd();
  }
}
