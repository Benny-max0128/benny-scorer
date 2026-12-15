// BallVerse 測試版：20 個模擬聯盟（每個 8 隊 × 20 人、100 場）。
// 不連正式資料庫；一次只載入一個聯盟的比賽（約 3 MB），在聯盟列表點別的聯盟就會換成那個聯盟。
// 在這裡的任何修改只存在這個分頁，重新整理就回到原始模擬資料。
window.SCORER_API='';
window.SCORER_TEST=true;
/* keep this test site's browser storage separate from the real site (same domain) */
(function(){try{var ls=window.localStorage,P='bvtest.';var shim={getItem:function(k){return ls.getItem(P+k)},setItem:function(k,v){try{ls.setItem(P+k,String(v))}catch(e){}},removeItem:function(k){ls.removeItem(P+k)},clear:function(){},key:function(){return null},get length(){return 0}};
  Object.defineProperty(window,'localStorage',{configurable:true,get:function(){return shim}})}catch(e){}})();
(function(){
  var V='3',n=parseInt(new URLSearchParams(location.search).get('lg')||'1',10);if(!(n>=1&&n<=20))n=1;
  window.SCORER_TEST_LG=n;
  /* ?as=viewer|rec|admin : try the site as a visitor, a scorer or an admin */
  var as=new URLSearchParams(location.search).get('as');if(as){window.SCORER_TEST_ROLE=as==='viewer'?'':as==='rec'?'rec':'admin'}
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
    try{localStorage.setItem('scorer.L',JSON.stringify(A.order[n-1]))}catch(e){}};
  /* entering another simulated league loads that league's games */
  window.SCORER_TEST_GO=function(name){var A=window.SCORER_SEED_ALL;if(!A||name==null||name==='')return false;var i=A.order.indexOf(name);if(i<0||i+1===n)return false;location.href=location.pathname+'?lg='+(i+1);return true};
  document.write('<script src="seed-common.js?v='+V+'"><\/script><script src="lg/'+(n<10?'0':'')+n+'.js?v='+V+'"><\/script><script>window.SCORER_TEST_BUILD()<\/script>');
  document.addEventListener('DOMContentLoaded',function(){var A=window.SCORER_SEED_ALL;var b=document.createElement('div');
    b.textContent='🧪 測試版：20 個模擬聯盟、共 2,000 場。目前載入第 '+n+' 個「'+(A?A.order[n-1]:'')+'」；在聯盟列表點別的聯盟就會換過去。這裡的資料不會影響正式網站。';
    b.style.cssText='background:#fff4e5;color:#7d4e00;border-bottom:1px solid #f5d29b;padding:6px 14px;font-size:13px;font-weight:600;text-align:center';document.body.insertBefore(b,document.body.firstChild)});
})();
