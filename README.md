# Personal Workflow Hub PWA

Mobile-first Progressive Web App (zero-build ES Modules + SVG + CSS) for Personal Workflow Hub, designed to be added to iPhone Home Screen (`Safari → Share → Add to Home Screen`).

## 5-Tab Architecture

1. **记录 (`log`)**：
   - 4 个活动分类行（**Work** 黄 / **Life** 蓝 / **Joy** 红+紫DJ / **Travel** 绿+✈️Travel），支持横向滑动选择、点击加号自定义活动与新建分类（如 `Creative`）。
   - 中英文快捷速记栏 + 同卡内单行可滚动「今日记录」（点击任一行可修改活动/日期/时间/时长/备注，支持两步删除）。
   - 下方紧接按分类聚合排序的「今日/本周环形图」与「目标进度」。
2. **日程 (`schedule`)**：
   - 类似 Apple / Google 日历的 0:00–24:00 时间网格，可切换 **3 天 / 周** 视图，前后翻页、一键回到今天；日程按时间块显示，重叠日程并排，顶部单独一行显示全天日程，红线标出当前时间。
   - 点日程块查看详情（时间、日历、地点、备注）；下方「日程列表」按天列出当前范围内的日程。
   - 日程块按对应活动的颜色上色并标出活动名（与「记录」页 18 个活动同色），网格下方有图例。活动的认法：备注里有一行 `Activity: Study` 就用它；否则按标题关键词（class/homework → Study，lab/Research → Research，maimai → Maimai，lunch/dinner → Food，AEON/shopping → Chores，以及各活动的名字和中文别名）；都没有就是灰色 `Other`。
   - 点右上角「+ 日程」或直接点时间网格的空白处新建日程（可选全天、地点、备注）；点已有日程可编辑或删除，保存后直接写入 Google 主日历（重复日程只读）。
   - 数据来自 **Google 主日历**（Apps Script 里的 `Calendar.gs`，`?action=calendar`）+ **学校 Outlook ICS**（后端快照 `calendar_events`）。没装 `Calendar.gs` 时只显示快照里的日程，也不能新建。
3. **待办 (`todo`)**：
   - **待办清单**（支持勾选完成一键顺手记时，以及**推送到 Google 日历提醒**实现 iPhone 原生准点通知）+ 每日 **Routine** 打卡（每日自动重置，支持一键记时）。
4. **工作台 (`agents`)**：
   - 展示本机 **Claude Code** 与 **Antigravity (Gemini)** 会话进度（父子会话嵌套折叠）+ 14 天 Token 用量图表。
5. **统计 (`stats`)**：
   - `本周 / 上周 / 最近 30 天` 周期切换、4 大分类占比条与同比洞察、活动排行、14 天趋势（可切换按分类/按活动）、以及单活动 30 天热力图。

## 1. Local Preview on iPhone (Wi-Fi)

```bash
python3 serve.py --host 0.0.0.0 --port 5173
```

Open `http://<YOUR_MAC_IP>:5173` on iPhone Safari (or `http://localhost:5173` on Mac).

## 2. Update Google Apps Script Backend (`sync/apps-script/Code.gs`)

1. Open your **Personal Workflow Hub** Google Sheet → **Extensions → Apps Script**.
2. Paste the contents of `sync/apps-script/Code.gs` and save.
3. *(Optional, for School Outlook Calendar)* In **Project Settings → Script Properties**, add `OUTLOOK_ICS_URL` with your Outlook ICS subscription URL.
4. Click **Deploy → Manage deployments → Edit → Version: New version → Deploy**.
   - If prompted to authorize **Google Calendar** permissions, click **Allow** once so the Schedule tab and Todo calendar reminders work.
5. Open the PWA Settings gear icon, enter `WORKFLOW_HUB_URL` and `HUB_TOKEN`, tap **测试连接** → **保存并同步**.

## 3. Sync Local AI Sessions (Claude Code + Antigravity)

Each computer pushes its own sessions and 14-day token usage every 30 minutes; the Sheet keeps them apart by computer name. Copy `sync/hub.conf.example` to `sync/hub.conf`, fill it in, then:

```bash
bash sync/install_mac.sh                                                   # Mac
powershell -ExecutionPolicy Bypass -File sync\install_windows.ps1          # Windows
```

Details, quota updates and Apps Script deployment: [`sync/CLAUDE.md`](sync/CLAUDE.md).

## 4. Deploy to GitHub Pages or Vercel

### GitHub Pages (3 steps)
```bash
cd ~/Documents/Workflow-PWA
git init && git add . && git commit -m "Workflow Hub PWA v2"
gh repo create workflow-hub-pwa --public --source=. --remote=origin --push && gh api repos/$(gh api user -q .login)/workflow-hub-pwa/pages -X POST -f build_type=legacy -f 'source[branch]=main' -f 'source[path]=/'
```

### Vercel (3 steps)
```bash
cd ~/Documents/Workflow-PWA
npx vercel --prod
```
