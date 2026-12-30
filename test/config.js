// BallVerse 測試版：20 個模擬聯盟（每個 8 隊 × 20 人、100 場）。
// 不連正式資料庫；一次只載入一個聯盟的比賽（約 3 MB），在聯盟列表點別的聯盟就會換成那個聯盟。
// 你在這裡新增或記錄的比賽會存在這台裝置，重新整理後還在；按橫幅上的「重設測試資料」回到原始模擬資料。
window.SCORER_API='';
window.SCORER_TEST=true;
/* keep this test site's browser storage separate from the real site (same domain) */
(function(){try{var ls=window.localStorage,P='bvtest.';var shim={getItem:function(k){return ls.getItem(P+k)},setItem:function(k,v){try{ls.setItem(P+k,String(v))}catch(e){}},removeItem:function(k){ls.removeItem(P+k)},clear:function(){},_k:function(){var o=[];for(var i=0;i<ls.length;i++){var k=ls.key(i);if(k&&k.indexOf(P)===0)o.push(k.slice(P.length))}return o},key:function(i){return this._k()[i]||null},get length(){return this._k().length}};
  Object.defineProperty(window,'localStorage',{configurable:true,get:function(){return shim}})}catch(e){}})();
(function(){
  var V='3',n=parseInt(new URLSearchParams(location.search).get('lg')||'1',10);if(!(n>=1&&n<=20))n=1;
  window.SCORER_TEST_LG=n;
  /* ?as=viewer|rec|admin : try the site as a visitor, a scorer or an admin */
  var as=new URLSearchParams(location.search).get('as');if(as){window.SCORER_TEST_ROLE=as==='viewer'?'':as==='rec'?'rec':'admin'}
  /* without ?as you start as a visitor; 記錄台入口 lets you in as admin (remembered on this device) */
  else{var tr=null;try{tr=window.localStorage.getItem('scorer.trole')}catch(e){}window.SCORER_TEST_ROLE=tr==='admin'||tr==='rec'?tr:''}
  /* three weeks of upcoming games (Mon/Wed/Thu/Fri, 12:10 and 13:10, courts A and C) plus one holiday */
  function mkSched(A){var lg=A.leagues[n-1],T=lg.teams,out=[],d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+((8-d.getDay())%7||7));var k=0,id=0;
    function ymd(x){return x.getFullYear()+'-'+('0'+(x.getMonth()+1)).slice(-2)+'-'+('0'+x.getDate()).slice(-2)}
    for(var w=0;w<3;w++)for(var di=0;di<5;di++){var x=new Date(d);x.setDate(d.getDate()+w*7+di);var dow=x.getDay();if(dow===2)continue;
      if(w===1&&dow===5){out.push({id:'ts'+(id++),league:lg.name,date:ymd(x),st:'off',note:'校慶 放假',created:1});continue}
      ['12:10','13:10'].forEach(function(t){['A','C'].forEach(function(c){var h=T[k%8],a=T[(k*3+1+Math.floor(k/8))%8];if(a===h)a=T[(k+4)%8];k++;
        out.push({id:'ts'+(id++),league:lg.name,date:ymd(x),time:t,court:c,H:h,A:a,st:'',no:'',note:'',created:1})})})}
    return out}
  window.SCORER_TEST_BUILD=function(){var A=window.SCORER_SEED_ALL,G=window.SCORER_SEED_G;if(!A||!G)return;
    /* preview of the league cover: the loaded league shows the 淡江五虎聯盟 cover (?cover=0 turns it off) */
    if(new URLSearchParams(location.search).get('cover')!=='0'&&A.leagues[n-1]&&!A.leagues[n-1].cover)A.leagues[n-1].cover='covers/tamkang-fivetigers.jpg';
    window.SCORER_SEED={leagues:A.leagues,teams:A.teams,games:G.games,logs:G.logs,sched:mkSched(A)};
    /* today's games for the home page preview (?demo=0 turns it off): two live, one finished, two still to play */
    if(new URLSearchParams(location.search).get('demo')!=='0'){var SD=window.SCORER_SEED,lg=A.leagues[n-1],T=lg.teams,t=new Date(),td=t.getFullYear()+'-'+('0'+(t.getMonth()+1)).slice(-2)+'-'+('0'+t.getDate()).slice(-2);
      var fin=SD.games.filter(function(g){return g.status==='final'});
      function cp(g,k,time,court,live,q,left){var c=JSON.parse(JSON.stringify(g));c.id=g.id+'d'+k;c.date=td;c.created=Date.now()-k;var sid='tdemo'+k;c.sid=sid;
        SD.sched.push({id:sid,league:lg.name,date:td,time:time,court:court,H:c.H.tid,A:c.A.tid,st:'',no:'',note:'',created:1});
        if(live){c.status='live';c.q=q;c.left=left}
        Object.keys(G.logs).forEach(function(key){var L=G.logs[key];if(L.gid!==g.id)return;SD.logs[key+'d'+k]={gid:c.id,dev:L.dev,del:[],ev:L.ev.filter(function(e){return !live||e.q<q||(e.q===q&&e.t>=left)})}});
        SD.games.push(c)}
      SD.logs=Object.assign({},SD.logs);
      cp(fin[fin.length-3],1,'18:30','A',false);cp(fin[fin.length-1],2,'19:40','A',true,3,252);cp(fin[fin.length-2],3,'19:40','C',true,2,95);
      [['21:00','A',0,5],['21:00','C',2,7]].forEach(function(r,i){SD.sched.push({id:'tdemo'+(9+i),league:lg.name,date:td,time:r[0],court:r[1],H:T[r[2]],A:T[r[3]],st:'',no:'',note:'',created:1})})}
    /* ELITE 範例（elite-demo.js）：一場只有 box score 的真實比賽，每個模擬聯盟都看得到（?elite=0 關掉） */
    var X=window.SCORER_TEST_EXTRA;if(X&&new URLSearchParams(location.search).get('elite')!=='0'){var SE=window.SCORER_SEED;SE.leagues=SE.leagues.concat([X.league]);SE.teams=SE.teams.concat(X.teams);SE.games=SE.games.concat(X.games);SE.logs=Object.assign({},SE.logs,X.logs)}
    try{localStorage.setItem('scorer.L',JSON.stringify(A.order[n-1]))}catch(e){}};
  /* entering another simulated league loads that league's games */
  window.SCORER_TEST_GO=function(name){var A=window.SCORER_SEED_ALL;if(!A||name==null||name==='')return false;var i=A.order.indexOf(name);if(i<0||i+1===n)return false;location.href=location.pathname+'?lg='+(i+1);return true};
  document.write('<script src="seed-common.js?v='+V+'"><\/script><script src="lg/'+(n<10?'0':'')+n+'.js?v='+V+'"><\/script><script src="elite-demo.js?v=2"><\/script><script>window.SCORER_TEST_BUILD()<\/script>');
  document.addEventListener('DOMContentLoaded',function(){var A=window.SCORER_SEED_ALL;var b=document.createElement('div');b.id='tbanner';
    b.textContent='🧪 測試版：20 個模擬聯盟、共 2,000 場。目前載入第 '+n+' 個「'+(A?A.order[n-1]:'')+'」；在聯盟列表點別的聯盟就會換過去。這裡的資料不會影響正式網站。';
    var r=document.createElement('button');r.textContent='重設測試資料';r.style.cssText='margin-left:10px;min-height:30px;padding:2px 10px;font-size:13px';
    r.onclick=function(){if(!confirm('清掉你在測試網站新增或記錄的資料，回到原始模擬資料？'))return;try{var ls=window.localStorage;var ks=[];for(var i=0;i<ls.length;i++){var k=ls.key(i);if(k)ks.push(k)}ks.forEach(function(k){if(/^scorer\.(tdelta|cur|clk|bk|bkg|bkt)\./.test(k)||k==='scorer.cur')ls.removeItem(k)})}catch(e){}location.reload()};b.appendChild(r);
    b.style.cssText='background:#fff4e5;color:#7d4e00;border-bottom:1px solid #f5d29b;padding:6px 14px;font-size:13px;font-weight:600;text-align:center';document.body.insertBefore(b,document.body.firstChild)});
})();
