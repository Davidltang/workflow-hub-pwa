# Workflow Hub 同步

把每台电脑上的 AI 会话和 token 用量推送到用户的 Google Sheet，PWA 的「工作台」从那里读。这个文件夹由负责「刷新看板」的本地会话维护；PWA 前端由云端会话维护。两边都推送到 `main`，改之前先 `git pull --rebase`。

## 用户说「刷新看板」时

1. `git pull --ff-only`（拿到另一台电脑或云端改过的脚本）。
2. 调用 `get_usage`（桌面 app 的 session 管理工具；没载入就先用 ToolSearch 载入），取 5 小时和每周（全部模型）的 percentUsed 和 resetsAt。
3. 在 `sync/` 里运行，一条命令同时更新会话、用量和额度（Mac 上用 `python3`）：
   `python sync_to_hub.py --five-hour <数> --five-hour-reset <resetsAt> --week <数> --week-reset <resetsAt>`
4. 看到 `pushed: {"ok": true ...}` 才算成功。用一两句中文汇报两个额度、写入的会话数和用量行数。
5. 用 `wrap_up` 收尾，放一个「刷新看板」的快捷按钮（reply 按钮）。

不需要的时候不要做别的，用户很在意 Claude 额度。

## 在新电脑上安装

1. `git clone https://github.com/Davidltang/workflow-hub-pwa.git`。Windows 上不要放进 OneDrive 同步的文件夹。
2. 把 `hub.conf` 放进 `sync/`（从已经装好的电脑拷，或照 `hub.conf.example` 填；URL 和 token 与 PWA Settings 里的相同）。
3. 试运行：`python sync_to_hub.py --dry-run`。需要 Python 3.9+，不用装别的包。
4. 安装每 30 分钟的自动同步：
   - Windows：`powershell -ExecutionPolicy Bypass -File .\install_windows.ps1`（Task Scheduler，直接运行这个文件夹里的脚本，`git pull` 后立即生效）
   - Mac：`bash install_mac.sh`（launchd；macOS 不让后台任务读 `~/Documents`，所以运行的是 `~/Library/Application Support/WorkflowHub` 里的副本，脚本有改动时要重跑一次）
5. 看日志 `sync.log`（和正在运行的脚本在同一个文件夹）。

自动同步只推送会话和用量，不经过 Claude，不耗额度。额度数字只有「刷新看板」会更新。

## 原理

- 每次推送带上电脑名（`Mac`、`Windows`、`Windows <发行版>/<用户名>`），Sheet 端只替换同名电脑的行，所以互不覆盖。
- 电脑名不要改：换名字后，旧名字的用量会在 Sheet 里留最多 14 天，重复计算。
- 会话保留 3 天，用量保留 14 天，电脑关机后数据不会马上消失。
- WSL 正在运行时，会把里面的会话作为单独一台电脑推送；没在运行时不启动它。
- Windows 的 `.claude` 里也有一份 WSL 会话的副本。同一次运行里，同一条消息的用量只算在 Windows 上，WSL 那台只补 Windows 没有的；会话行两边都推，PWA 按 id 只显示最新的一条。
- `sync_to_hub.py` 每次运行先 `git pull --ff-only`，`sync/` 有变化就用新脚本重跑，所以推送到 `main` 的脚本最晚 30 分钟后在 Windows 生效。只在 `main` 分支上拉；失败会写进 `sync.log`，照旧用现有脚本。Mac 运行的是副本，不会自动更新。
- 因此推送 `sync/*.py` 前一定先跑 `python -m compileall -q sync` 和 `--dry-run`：语法错误会让自动同步停下，也拉不到后面的修复，只能手动 `git pull`。

## 改 Apps Script（`apps-script/Code.gs`）

推送到 GitHub 不会改变线上版本，还要部署：打开 Google Sheet → Extensions → Apps Script，粘贴并保存，然后 Deploy → Manage deployments → Edit → Version: New version → Deploy。要更新原有部署，新建部署会换 URL。

- 仓库里的版本没有默认 token。部署前先在 Project Settings → Script Properties 里确认已设置 `HUB_TOKEN`，否则所有请求都会被拒绝。
- 部署后一两分钟内，新旧版本会混着响应，期间不要做清空或测试类的写入。

## 规则

- 仓库是公开的。不要打印或提交 `hub.conf`、token、Web App URL、个人数据导出文件；提交前用 `git diff --cached` 看一遍。
- 和用户说话用中文；提到系统或 Claude 界面的菜单时用英文菜单名。
