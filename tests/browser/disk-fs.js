"use strict";
// File System Access API backed by a real file on disk, through functions the test exposes
// (window.__readFile / window.__writeFile). Lets two browser contexts share one file like two devices.
const diskHandle = {
  kind: "file",
  name: "todos.json",
  async getFile(){ return new File([await window.__readFile()], "todos.json", { type: "application/json" }); },
  async createWritable(){
    let buf = "";
    return { async write(d){ buf += typeof d === "string" ? d : await new Response(d).text(); }, async close(){ await window.__writeFile(buf); } };
  },
  async queryPermission(){ return "granted"; },
  async requestPermission(){ return "granted"; }
};
window.showOpenFilePicker = async () => [diskHandle];
