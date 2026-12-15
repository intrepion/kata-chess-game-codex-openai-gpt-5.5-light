const fs=require('node:fs'),a=require('node:assert/strict'),vm=require('node:vm'),test=require('node:test');
const {createCoverageMap}=require('istanbul-lib-coverage');
const base=JSON.parse(fs.readFileSync('rules-map.json','utf8')),map=createCoverageMap({});
const expected=JSON.parse(fs.readFileSync('source-maps.json','utf8'));
a.deepEqual(Object.keys(base),['chess-rules.ts']);for(const k of ['statementMap','fnMap','branchMap'])a.deepEqual(base['chess-rules.ts'][k],expected['chess-rules.ts'][k]);map.merge(base);
function recordCoverage(ctx,names=Object.keys(expected)){
  const g=JSON.parse(JSON.stringify(ctx.__coverage__));
  a.deepEqual(Object.keys(g).sort(),[...names].sort());
  for(const n of Object.keys(g))for(const k of ['statementMap','fnMap','branchMap'])a.deepEqual(g[n][k],expected[n][k]);
  map.merge(g);
}
function fixture({saved=null,denied=false,missingId,invalidFen=false,startupError}={}){
  class N extends EventTarget {
    children=[];dataset={};attrs={};classes=new Set();value='';
    classList={add:(...names)=>names.forEach(x=>this.classes.add(x))};
    setAttribute(k,v){this.attrs[k]=v} appendChild(n){this.children.push(n)}
    set innerHTML(s){this.html=s;this.children=[]} get innerHTML(){return this.html}
    querySelectorAll(k){return k==='.square'?this.children:[]} focus(){doc.activeElement=this} select(){this.selectedText=true}
  }
  class TA extends N{}
  const nodes=new Map(),get=id=>{if(id===missingId)return null;if(!nodes.has(id))nodes.set(id,id==='fen-box'&&!invalidFen?new TA():new N());return nodes.get(id);};
  const doc={getElementById:get,createElement:()=>new N()},clipboard=[],writes=[],window={};
  const ctx=vm.createContext({window,document:doc,HTMLTextAreaElement:TA,navigator:{clipboard:{async writeText(v){clipboard.push(v)}}},
    localStorage:{getItem(){if(denied)throw Error('denied');return saved;},setItem(k,v){if(denied)throw Error('denied');writes.push([k,v]);}}});
    const run=f=>vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
  run('vendor/chess-vendor.js');
  run('chess-rules.js');
  if(startupError){a.throws(()=>run('game.js'),startupError);recordCoverage(ctx);return;}
  run('game.js');
  const emit=(who,name,props={})=>{const e=Object.assign(new Event(name,{cancelable:true}),props);who.dispatchEvent(e);return e;};
  const sq=s=>get('board').children.find(x=>x.dataset.square===s);
  return {get,doc,window,clipboard,writes,emit,sq,click:id=>emit(get(id),'click'),
    square:s=>emit(sq(s),'click'),state:()=>JSON.parse(get('debug-state').textContent),
    record(){recordCoverage(ctx);}
  };
}
test('board keyboard focus, selection, drag/pointer, history, capture and undo use real chess rules',()=>{
  const f=fixture();const {get,doc,emit,sq,square,click,state}=f;
  a.equal(get('board').children.length,64);a.equal(get('board').children[0].dataset.square,'a8');
  a.ok(emit(sq('a8'),'keydown',{key:'ArrowRight'}).defaultPrevented);a.equal(doc.activeElement.dataset.square,'b8');
  emit(sq('b8'),'keydown',{key:'ArrowDown'});a.equal(doc.activeElement.dataset.square,'b7');
  emit(sq('b7'),'keydown',{key:'ArrowLeft'});a.equal(doc.activeElement.dataset.square,'a7');
  emit(sq('a7'),'keydown',{key:'ArrowUp'});a.equal(doc.activeElement.dataset.square,'a8');
  emit(sq('e2'),'keydown',{key:'Enter'});a.deepEqual(state().legalTargets,['e3','e4']);a.ok(sq('e4').classes.has('legal'));
  emit(sq('e4'),'keydown',{key:' '});a.deepEqual(state().history,['e4']);
  const data=new Map(),dataTransfer={setData:(k,v)=>data.set(k,v),getData:k=>data.get(k)};
  a.ok(emit(sq('e4'),'dragstart',{dataTransfer}).defaultPrevented);
  emit(sq('d7'),'dragstart',{dataTransfer});emit(sq('d5'),'drop',{dataTransfer});
  a.deepEqual(state().history,['e4','d5']);
  emit(sq('e4'),'pointerdown');a.ok(sq('d5').classes.has('capture'));emit(sq('d5'),'pointerup');
  a.deepEqual(state().history,['e4','d5','exd5']);a.equal(get('captured-pieces').textContent,'Black Pawn');
  click('undo-move');a.deepEqual(state().history,['e4','d5']);a.equal(get('captured-pieces').textContent,'None');
  click('flip-board');a.equal(get('board').children[0].dataset.square,'h1');
  click('new-game');a.deepEqual(state().history,[]);
  a.equal(f.writes.at(-1)[0],'quiet-chess-current');
  f.record();
});
test('FEN import rejects malformed data, exports current game, and prompts for underpromotion',async()=>{
  const f=fixture({denied:true});const {get,click,state,square,emit}=f;
  get('fen-box').value='not chess';click('load-fen');a.equal(get('aria-status').textContent,'Invalid FEN.');
  get('fen-box').value='7k/P7/8/8/8/8/8/7K w - - 0 1';click('load-fen');a.match(state().fen,/^7k\/P7/);
  square('a7');square('a8');a.equal(get('promotion-modal').hidden,false);
  a.deepEqual(get('promotion-choices').children.map(x=>x.textContent),['Queen','Rook','Bishop','Knight']);
  emit(get('promotion-choices').children[3],'click');a.equal(get('promotion-modal').hidden,true);
  a.match(state().fen,/^N6k/);a.equal(f.writes.length,0);
  click('mute-sound');a.equal(get('mute-sound').attrs['aria-pressed'],'true');
  click('copy-fen');await Promise.resolve();a.equal(f.clipboard[0],state().fen);
  f.record();
});
test.after(()=>{const {lines,branches}=map.getCoverageSummary().toJSON();console.log('Whole authored game: '+lines.covered+'/'+lines.total+' lines, '+branches.covered+'/'+branches.total+' branches.');});

test('stored match reload, sound, checkmate and stalemate are announced by the UI',()=>{
  const first=fixture();first.square('e2');first.square('e4');
  const f=fixture({saved:first.writes.at(-1)[1]});a.deepEqual(f.state().history,['e4']);
  const notes=[];f.window.AudioContext=class {
    currentTime=0;createOscillator(){return {frequency:{},connect(){},start(){notes.push(this.frequency.value);},stop(){}}}
    createGain(){return {gain:{},connect(){}}}
  };
  f.click('new-game');
  for(const [from,to] of [['f2','f3'],['e7','e5'],['g2','g4'],['d8','h4']]){f.square(from);f.square(to);}
  a.equal(f.get('turn-status').textContent,'Black wins by checkmate.');
  a.equal(notes.at(-1),180);a.ok(f.sq('e1').classes.has('check'));
  f.get('fen-box').value='7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';f.click('load-fen');
  a.equal(f.get('turn-status').textContent,'Draw by stalemate.');
  f.click('mute-sound');f.click('new-game');const count=notes.length;
  f.square('e2');f.square('e4');a.equal(notes.length,count);
  first.record();f.record();
});

test('bad stored game, empty drop and illegal drop leave the board playable',()=>{
  const f=fixture({saved:'{broken json'});const {emit,sq,square,state}=f;
  a.deepEqual(state().history,[]);
  a.ok(emit(sq('e4'),'dragover').defaultPrevented);
  a.ok(emit(sq('e4'),'drop').defaultPrevented);
  emit(sq('e4'),'pointerdown');emit(sq('e4'),'pointerup');
  a.deepEqual(state().history,[]);
  const dataTransfer={getData:()=> 'e2'};
  emit(sq('e5'),'drop',{dataTransfer});
  a.deepEqual(state().legalTargets,[]);
  a.deepEqual(state().history,[]);
  square('e2');square('e4');
  a.deepEqual(state().history,['e4']);
  f.record();
});

test('checking move announces the threatened side; rejecting clipboard preserves manual FEN copy',async()=>{
  const f=fixture();const {get,click,square,state}=f;
  get('fen-box').value='4k3/8/8/8/8/8/R7/4K3 w - - 0 1';
  click('load-fen');
  square('a2');square('a8');
  a.equal(get('turn-status').textContent,'Black to move, in check.');
  f.clipboard.push=()=>{throw new Error('Clipboard permission denied');};
  click('copy-fen');await Promise.resolve();
  a.equal(get('fen-box').selectedText,true);
  a.equal(get('fen-box').value,state().fen);
  f.record();
});



test('debug moves, stale promotion callbacks, and White check messages stay consistent',()=>{
  const f=fixture(); const {get,click,square,state,emit}=f;
  const debug=f.window.__quietChessDebug;
  debug.setFen('7k/P7/8/8/8/8/8/7K w - - 0 1');
  debug.move('a7','a8');
  const outdated=get('promotion-choices').children[0];
  square('h1');
  a.equal(state().selected,null);
  emit(get('promotion-choices').children[3],'click');
  emit(outdated,'click');
  a.deepEqual(state().history,['a8=N']);
  a.match(state().fen,/^N6k/);
  debug.setFen('4k3/r7/8/8/8/8/8/4K3 b - - 0 1');
  debug.move('a7','a1');
  a.equal(get('turn-status').textContent,'White to move, in check.');
  debug.setFen('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1');
  debug.move('f7','g7');
  a.equal(get('turn-status').textContent,'White wins by checkmate.');
  click('new-game');
  square('e2');square('h5');
  a.equal(state().selected,null);
  for(const [from,to] of [['e2','e4'],['d7','d5'],['a2','a3'],['d5','e4']]){square(from);square(to);}
  a.equal(get('captured-pieces').textContent,'White Pawn');
  click('mute-sound');click('mute-sound');
  a.equal(get('mute-sound').textContent,'Mute');
  a.equal(get('mute-sound').attrs['aria-pressed'],'false');
  f.record();
});

test('rules offer both castling options, whole-board moves, and historical FEN-only saves',()=>{
  const f=fixture();
  const rules=f.window.ChessRules;
  const fen='r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  const fresh=rules.fromFEN(fen);
  a.equal(rules.undo(fresh),fresh);
  a.equal(rules.coordsToSquare(-1,0),null);
  a.equal(rules.coordsToSquare(0,8),null);
  a.equal(rules.toFEN(rules.deserialize(JSON.stringify(fen))),fen);
  const compact=rules.deserialize(JSON.stringify({fen}));
  a.equal(compact.history.length,0);a.equal(compact.captured.length,0);
  const castles=rules.legalMoves(fresh,'e1').filter(move=>move.castle);
  a.deepEqual(Array.from(castles,move=>move.castle).sort(),['K','Q']);
  a.ok(rules.allLegalMoves(fresh).some(move=>move.san==='O-O-O'));
  a.throws(()=>rules.fromFEN('r3k2r/8/8/8/8/8/8/R3K2R w Z - 0 1'),/Invalid FEN castling rights/);
  a.throws(()=>rules.fromFEN('r3k2rr/8/8/8/8/8/8/R3K2R w KQkq - 0 1'));
  f.record();
});

test('startup reports missing board, wrong FEN control, and missing engine with specific errors',()=>{
  fixture({missingId:'board',startupError:/Missing #board/});
  fixture({invalidFen:true,startupError:/Expected FEN textarea/});
  const js=name=>fs.readFileSync(name,'utf8');
  const noRules=vm.createContext({window:{}});
  a.throws(()=>vm.runInContext(js('game.js'),noRules),/Chess rules are unavailable/);
  recordCoverage(noRules,['game.ts']);
  const noEngine=vm.createContext({window:{}});
  a.throws(()=>vm.runInContext(js('chess-rules.js'),noEngine),/Chess rules core is unavailable/);
  recordCoverage(noEngine,['chess-rules.ts']);
  const server=vm.createContext({require,window:{}});
  vm.runInContext(js('chess-rules.js'),server);
  const rules=server.window.ChessRules;
  a.equal(rules.allLegalMoves(rules.createGame()).length,20);
  recordCoverage(server,['chess-rules.ts']);
});
