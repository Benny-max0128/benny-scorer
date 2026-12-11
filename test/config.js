// BallVerse 測試版：「搗蛋鬼」模擬聯盟（8 隊 × 20 人、100 場）。
// 不連正式資料庫；在這裡的任何修改只存在這個分頁，重新整理就回到原始模擬資料。
window.SCORER_API='';
window.SCORER_TEST=true;
/* keep this test site's browser storage separate from the real site (same domain) */
(function(){try{var ls=window.localStorage,P='bvtest.';var shim={getItem:function(k){return ls.getItem(P+k)},setItem:function(k,v){try{ls.setItem(P+k,String(v))}catch(e){}},removeItem:function(k){ls.removeItem(P+k)},clear:function(){},key:function(){return null},get length(){return 0}};
  Object.defineProperty(window,'localStorage',{configurable:true,get:function(){return shim}})}catch(e){}})();
document.write('<script src="seed.js?v=1"><\/script>');
document.addEventListener('DOMContentLoaded',function(){var b=document.createElement('div');b.textContent='🧪 測試版：「搗蛋鬼」模擬聯盟。這裡的資料不會影響正式網站，重新整理會回到原始模擬資料。';
  b.style.cssText='background:#fff4e5;color:#7d4e00;border-bottom:1px solid #f5d29b;padding:6px 14px;font-size:13px;font-weight:600;text-align:center';document.body.insertBefore(b,document.body.firstChild)});
