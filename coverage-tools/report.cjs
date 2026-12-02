const fs=require('node:fs'),a=require('node:assert/strict'),cp=require('node:child_process'),ts=require('typescript');
const path=require('node:path'),os=require('node:os');
const {createInstrumenter}=require('istanbul-lib-instrument');
const maps={},root=path.resolve(__dirname,'..'),tmp=fs.realpathSync(os.tmpdir()),stage=fs.mkdtempSync(path.join(tmp,'quiet-chess-coverage-'));
function execute(args,env=process.env){
  const p=cp.spawnSync(process.execPath,args,{cwd:stage,encoding:'utf8',env});
  process.stdout.write(p.stdout||'');process.stderr.write(p.stderr||'');
  if(p.error)throw p.error;a.equal(p.status,0);
}
try{
  a.equal(path.dirname(fs.realpathSync(stage)),tmp);
  for(const n of ['test','vendor'])fs.mkdirSync(path.join(stage,n));
  for(const f of ['chess-rules.ts','game.ts']){
    const i=createInstrumenter({esModules:true,coverageGlobalScope:'globalThis',coverageGlobalScopeFunc:false,parserPlugins:['typescript']});
    const code=i.instrumentSync(fs.readFileSync(path.join(root,f),'utf8'),f);
    maps[f]=JSON.parse(JSON.stringify(i.lastFileCoverage()));
    const generated=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None},fileName:f}).outputText;
    fs.writeFileSync(path.join(stage,f.replace(/\.ts$/,'.js')),generated);
  }
  for(const f of ['vendor/chess-vendor.js','test/rules.test.js'])fs.copyFileSync(path.join(root,f),path.join(stage,f));
  fs.writeFileSync(path.join(stage,'source-maps.json'),JSON.stringify(maps));
  execute(['--require',path.join(__dirname,'rules-preload.cjs'),'--test','test/rules.test.js']);
  execute(['--test',path.join(__dirname,'ui.test.cjs')]);
}finally{fs.rmSync(stage,{recursive:true,force:true});}
