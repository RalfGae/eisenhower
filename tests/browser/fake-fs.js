"use strict";
// Simulated File System Access API for browser tests. The "file" lives in window.__file.text.
// Runs in the page before the app (page.addInitScript). Not shipped.
window.__file = { name: "todos.json", text: "", writes: 0, fail: false, pickerDelay: 0 };
let pickerActive = false;
class FakeWritable {
  constructor(){ this.buf = ""; }
  async write(data){ this.buf += typeof data === "string" ? data : await new Response(data).text(); }
  async close(){ if(window.__file.fail) throw new Error("write failed"); window.__file.text = this.buf; window.__file.writes++; }
}
const handle = {
  kind: "file",
  get name(){ return window.__file.name; },
  async getFile(){ return new File([window.__file.text], window.__file.name, { type: "application/json" }); },
  async createWritable(){ return new FakeWritable(); },
  async queryPermission(){ return "granted"; },
  async requestPermission(){ return "granted"; }
};
// Like Chrome: a second call while a picker is open is rejected.
async function pick(result){
  if(pickerActive) throw new DOMException("Failed to execute 'showOpenFilePicker' on 'Window': File picker already active.", "NotAllowedError");
  pickerActive = true;
  try{ await new Promise(r => setTimeout(r, window.__file.pickerDelay)); return result; }
  finally{ pickerActive = false; }
}
window.showOpenFilePicker = () => pick([handle]);
window.showSaveFilePicker = () => pick(handle);
