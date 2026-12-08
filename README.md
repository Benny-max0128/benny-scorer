# BallVerse 籃球記錄台

任何人打開網址就能一起記錄，所有資料存在擁有者的 Google 試算表。

- `index.html`：記錄台本體（由 GitHub Pages 提供網址）
- `config.js`：Google 試算表資料庫的網址
- `apps-script/Code.gs`：貼到 Google Apps Script 的資料庫程式

## 第一次設定

### A. Google 試算表（存資料）

1. 打開 Google 試算表，新增一份空白試算表，名稱取「BallVerse記錄台資料」。
2. 上方選單「擴充功能 → Apps Script」。
3. 把左邊 `Code.gs` 裡原本的內容全部刪掉，貼上 `apps-script/Code.gs` 的全部內容，按儲存（磁碟圖示）。
4. 右上角「部署 → 新增部署作業」→ 類型選「網頁應用程式」：
   - 執行身分：**我**
   - 誰可以存取：**所有人**
5. 按「部署」，第一次會要求授權：選你的帳號 →「進階」→「前往（不安全）」→「允許」。
6. 複製出現的「網頁應用程式網址」（結尾是 `/exec`），貼到 `config.js`。

（選用）記錄密碼：Apps Script 左側「專案設定 → 指令碼屬性 → 新增指令碼屬性」，屬性填 `PIN`，值填密碼。設定後，記錄時需要輸入密碼；沒設定時任何人都能記錄。

### B. GitHub Pages（放記錄台）

1. 這個存放區 → Settings → Pages。
2. Source 選「Deploy from a branch」，Branch 選 `main`、資料夾 `/ (root)`，按 Save。
3. 約 1 分鐘後，網址會是 `https://<你的帳號>.github.io/<存放區名稱>/`。

## 更新記錄台

修改 `index.html` 後推送到 `main`，GitHub Pages 約 1 分鐘內更新。試算表裡的資料不受影響。

## 注意

- 試算表裡的「資料庫」工作表是記錄台自己使用的，請不要手動修改。
- 更新 `Code.gs` 時，要用「部署 → 管理部署作業 → 編輯 → 版本：新版本 → 部署」，網址才不會改變。
