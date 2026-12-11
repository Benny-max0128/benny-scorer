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
  window.SCORER_TEST_BUILD=function(){var A=window.SCORER_SEED_ALL,G=window.SCORER_SEED_G;if(!A||!G)return;
    window.SCORER_SEED={leagues:A.leagues,teams:A.teams,games:G.games,logs:G.logs,sched:[]};
    try{localStorage.setItem('scorer.L',JSON.stringify(A.order[n-1]))}catch(e){}};
  /* entering another simulated league loads that league's games */
  window.SCORER_TEST_GO=function(name){var A=window.SCORER_SEED_ALL;if(!A||name==null||name==='')return false;var i=A.order.indexOf(name);if(i<0||i+1===n)return false;location.href=location.pathname+'?lg='+(i+1);return true};
  document.write('<script src="seed-common.js?v='+V+'"><\/script><script src="lg/'+(n<10?'0':'')+n+'.js?v='+V+'"><\/script><script>window.SCORER_TEST_BUILD()<\/script>');
  document.addEventListener('DOMContentLoaded',function(){var A=window.SCORER_SEED_ALL;var b=document.createElement('div');
    b.textContent='🧪 測試版：20 個模擬聯盟、共 2,000 場。目前載入第 '+n+' 個「'+(A?A.order[n-1]:'')+'」；在聯盟列表點別的聯盟就會換過去。這裡的資料不會影響正式網站。';
    b.style.cssText='background:#fff4e5;color:#7d4e00;border-bottom:1px solid #f5d29b;padding:6px 14px;font-size:13px;font-weight:600;text-align:center';document.body.insertBefore(b,document.body.firstChild)});
})();
