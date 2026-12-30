"use strict";
// File picker that returns a real FileSystemFileHandle from the origin private file system (OPFS).
// Unlike a fake handle it can be stored in IndexedDB, so a reload finds it again like after a restart.
// With sessionStorage "__promptAfterReload" set, permission reads "prompt" until requestPermission is called.
window.showOpenFilePicker = async () => {
  const dir = await navigator.storage.getDirectory();
  return [await dir.getFileHandle("todos.json", { create: true })];
};
if(sessionStorage.getItem("__promptAfterReload")){
  let granted = false;
  FileSystemHandle.prototype.queryPermission = async function(){ return granted ? "granted" : "prompt"; };
  FileSystemHandle.prototype.requestPermission = async function(){ granted = true; window.__permissionAsked = true; return "granted"; };
}
