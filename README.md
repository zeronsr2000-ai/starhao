# 星澔文創網站

這是「星澔文創」影音製作工作室網站，包含前台多頁網站與 Firebase 後台 CMS。

## 檔案

- `index.html`：首頁
- `works.html`：作品案例
- `services.html`：服務項目
- `process.html`：製作流程
- `about.html`：關於我們
- `quote.html`：詢價表單
- `admin.html`：後台 CMS
- `data.js`：預設內容
- `firebase-client.js`：Firebase 讀寫工具
- `site.js`：前台渲染與詢價送出
- `admin.js`：後台內容管理
- `firestore.rules`：Firestore 安全規則

## 後台功能

- 管理員登入
- 網站設定與 SEO 基本資料
- 首頁標題、CTA、Showreel 管理
- 作品新增、編輯、刪除、分類、排序、精選、上架狀態
- 服務項目新增、編輯、刪除、排序、上架狀態
- 製作流程新增、編輯、排序
- 關於我們、團隊、服務領域管理
- 媒體素材 URL 管理
- 詢價資料查看、狀態更新、內部備註與 CSV 匯出
- 首頁每個區塊的標題、說明、按鈕與跑馬文字皆可直接修改
- 合作夥伴 Logo 上傳、排序與顯示控制
- 作品封面直接上傳，YouTube 可播放，Instagram / Facebook 以穩定連結卡呈現
- 影音製作與網站／SEO 延伸服務分開管理
- 各內頁首屏標題集中管理

## GitHub Pages 後台

網站已改用 Firebase 官方 CDN 與明確的專案設定，因此 GitHub Pages 也能讀取 Firestore。請在 Firebase Authentication 的 Authorized domains 加入 `zeronsr2000-ai.github.io`，後台登入才能在 GitHub Pages 網址使用。

第一次登入新版後台後，請按「初始化預設內容」，再開始修改。若要使用圖片上傳，需一併部署 `storage.rules`。

## 連接 GitHub

建立 GitHub repository 後，在此資料夾執行：

```powershell
git remote add origin https://github.com/YOUR_ACCOUNT/YOUR_REPO.git
git branch -M main
git push -u origin main
```

如果要使用 GitHub Pages，進入 GitHub repository：

1. 打開 Settings
2. 選 Pages
3. Source 選 Deploy from a branch
4. Branch 選 `main`，資料夾選 `/root`
5. 儲存後等待 GitHub 產生網站網址

## 部署到 Firebase Hosting

這個專案已經包含 `firebase.json`、`.firebaserc`、`firestore.rules`，可部署到 Firebase Hosting 與 Firestore。

先安裝 Firebase CLI：

```powershell
npm.cmd install -g firebase-tools
```

登入 Firebase：

```powershell
firebase login
```

如果你已經建立 Firebase project，可以直接部署：

```powershell
firebase deploy --only hosting --project YOUR_FIREBASE_PROJECT_ID
```

完整部署：

```powershell
firebase deploy --project starhao-8f494
```

## Firebase Console 需要啟用

1. Authentication：啟用 Email/Password 登入方式，並依下方步驟授權管理員。
2. Firestore Database：建立資料庫，建議選 Production mode，規則會由 `firestore.rules` 部署。
3. Hosting：已設定專案 `starhao-8f494`。

第一次登入後台後，按「初始化預設內容」，將第一版內容寫入 Firestore。

### 部署前授權既有管理員

在 Firebase Authentication 核對現有管理員的 UID，並使用已授權、指向正確專案的 Firebase Admin SDK 設定自訂宣告。以下的 `auth` 是 Admin SDK 的 Auth 實例，`approvedUid` 是一個已核對的管理員 UID。

```js
const account = await auth.getUser(approvedUid);
await auth.setCustomUserClaims(approvedUid, { ...account.customClaims, admin: true });
```

先授權所有應繼續使用後台的既有帳號，請他們重新登入取得新權杖。再部署 Firestore、Storage 規則與新版後台，驗證管理員操作與未登入詢價。一般 Firebase 帳號的登入狀態本身不會授予管理員權限。移除管理員時，清除該帳號的 `admin` 宣告並撤銷重新整理權杖。已發出的權杖可能在有效期內仍帶有舊宣告。

公開作品、文章與服務的讀取方式沿用既有設定。這次權限調整涵蓋詢價存取、網站內容寫入和圖片檔案寫入。新版前端載入後也會清除同一網址下先前留在瀏覽器的詢價快取。

### 新增最新消息文章

請使用 `admin.html` 的「最新消息 → 文章管理」新增及發布文章。資料儲存在 Firebase 專案 `starhao-8f494` 的 `articles` 集合，前台與後台皆讀取這個集合。

若透過 Git 新增靜態文章，須在 `data.js` 的 `STARHORIZON_REPOSITORY_ARTICLES` 登記相同文章與固定 ID，並讓靜態頁的 `data-article` 指向該 ID。後台儲存時會寫入同 ID 的 Firestore 記錄，供前台優先使用。
