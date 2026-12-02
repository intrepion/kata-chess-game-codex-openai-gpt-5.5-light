const {readFileSync}=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const b={window:{}};vm.runInThisContext('(function(window){'+readFileSync(path.join(process.cwd(),'vendor','chess-vendor.js'),'utf8')+'\n})',{filename:'chess-vendor.js'})(b.window);
if(typeof b.window.ChessVendor?.Chess!=='function')throw Error('missing pinned browser engine');
globalThis.ChessVendor=b.window.ChessVendor;


process.on('exit',()=>{if(globalThis.__coverage__)require('fs').writeFileSync('rules-map.json',JSON.stringify(globalThis.__coverage__));});
