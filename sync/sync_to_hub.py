#!/usr/bin/env python3
"""把这台电脑的 AI 会话、token 用量（和可选的 Claude 额度）推送到 Workflow Hub 的 Google Sheet。

Windows 和 Mac 通用，只用标准库，Python 3.9+。
  python sync_to_hub.py                       只推送会话和用量（定时任务用这个，不经过 Claude，不耗额度）
  python sync_to_hub.py --five-hour 13 --five-hour-reset 2026-12-21T07:00:00Z --week 72 --week-reset 2026-12-23T06:00:00Z
                                              同时更新额度（Claude 用 get_usage 读到数字后运行）
  python sync_to_hub.py --dry-run             只统计，不推送

从 git 仓库里运行时，会先 git pull --ff-only 拿到最新脚本（--no-update 跳过）；拉不动就用现有的继续。

配置：同一文件夹（或 ~/Documents/Workflow/hub）里的 hub.conf
  WORKFLOW_HUB_URL="..."      WORKFLOW_HUB_TOKEN="..."      WORKFLOW_HUB_MACHINE="Windows"（可不写）
Windows 上如果有正在运行的 WSL，会把里面的会话作为另一台电脑（如「Windows Ubuntu/用户名」）推送；
WSL 没在运行时不去启动它，Sheet 保留它上次的数据。
Windows 的 .claude 里可能也有 WSL 会话的副本：同一条消息只算在 Windows 上，WSL 只补 Windows 没有的。
日志：同一文件夹的 sync.log（不含 URL 和 token）。
"""
import argparse
import datetime as dt
import glob
import json
import os
import platform
import subprocess
import sys
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import collect_agents  # noqa: E402

LOG = os.path.join(HERE, "sync.log")
NO_WINDOW = 0x08000000 if os.name == "nt" else 0  # 不弹出黑色窗口


class Tee:
    """同时写到屏幕和日志；定时任务用 pythonw 运行时没有屏幕。"""

    def __init__(self, screen, log):
        self.screen, self.log = screen, log

    def write(self, text):
        self.log.write(text)
        if self.screen:
            self.screen.write(text)
        return len(text)

    def flush(self):
        self.log.flush()
        if self.screen:
            self.screen.flush()


def self_update():
    """拉取最新脚本。返回（sync/ 有没有变，要写进日志的话）；断网或拉不动都不影响这次同步。"""
    repo = os.path.dirname(HERE)
    if not os.path.isdir(os.path.join(repo, ".git")):
        return False, ""

    def git(*args):
        return subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True, encoding="utf-8",
                              errors="replace", timeout=60, stdin=subprocess.DEVNULL, creationflags=NO_WINDOW,
                              env=dict(os.environ, GIT_TERMINAL_PROMPT="0"))
    try:
        if git("symbolic-ref", "--short", "HEAD").stdout.strip() != "main":
            return False, "update skipped: not on main"
        before = git("rev-parse", "HEAD:sync").stdout
        pull = git("pull", "--ff-only", "--quiet")
        if pull.returncode:
            return False, "update failed: " + (pull.stderr.strip().splitlines() or ["?"])[-1]
        return git("rev-parse", "HEAD:sync").stdout != before, ""
    except (OSError, subprocess.SubprocessError) as exc:
        return False, "update failed: " + type(exc).__name__


def load_conf():
    for path in (os.path.join(HERE, "hub.conf"),
                 os.path.join(os.path.expanduser("~"), "Documents", "Workflow", "hub", "hub.conf")):
        if not os.path.isfile(path):
            continue
        conf = {}
        with open(path, encoding="utf-8-sig") as fh:  # utf-8-sig：记事本存的文件开头可能带 BOM
            for line in fh:
                line = line.strip()
                if line.startswith("export "):
                    line = line[7:].strip()
                if "=" in line and not line.startswith("#"):
                    key, val = line.split("=", 1)
                    conf[key.strip()] = val.strip().strip("\"'")
        return conf
    return {}


def machine_name(conf):
    name = os.environ.get("WORKFLOW_HUB_MACHINE") or conf.get("WORKFLOW_HUB_MACHINE")
    return name or {"Darwin": "Mac"}.get(platform.system(), platform.system() or "PC")


def running_wsl_homes():
    """正在运行的 WSL 里、有 Claude 记录的 home 目录。只查询，不会启动 WSL。"""
    if os.name != "nt":
        return []
    try:
        raw = subprocess.run(["wsl.exe", "--list", "--running", "--quiet"], capture_output=True,
                             timeout=20, creationflags=NO_WINDOW).stdout
    except (OSError, subprocess.SubprocessError):
        return []
    text = raw.decode("utf-16-le" if b"\x00" in raw else "utf-8", errors="ignore").replace("\ufeff", "")
    homes = []
    for distro in (x.strip() for x in text.splitlines()):
        if not distro or distro.lower().startswith("docker-desktop"):
            continue
        root = "\\\\wsl.localhost\\" + distro
        for proj in glob.glob(root + "\\home\\*\\.claude\\projects") + glob.glob(root + "\\root\\.claude\\projects"):
            homes.append((distro, os.path.dirname(os.path.dirname(proj))))
    return homes


def quota_items(a):
    items = []
    for qid, label, pct, reset in (("claude-5h", "5 小时额度", a.five_hour, a.five_hour_reset),
                                   ("claude-week", "每周额度", a.week, a.week_reset)):
        if pct is not None:
            items.append({"id": qid, "provider": "Claude", "label": label, "percentUsed": pct,
                          "unit": "percent", "resetsAt": reset})
    return items


def run(a):
    conf = load_conf()
    url = os.environ.get("WORKFLOW_HUB_URL") or conf.get("WORKFLOW_HUB_URL", "")
    token = os.environ.get("WORKFLOW_HUB_TOKEN") or conf.get("WORKFLOW_HUB_TOKEN", "")
    if not a.dry_run and not (url and token):
        print("Error: 找不到 hub.conf，或里面没有 WORKFLOW_HUB_URL / WORKFLOW_HUB_TOKEN", file=sys.stderr)
        return 1
    if a.dry_run:
        url = token = ""
    # 已经从参数传入，清掉环境变量，免得 --dry-run 时 collect_agents 又从环境变量里取到
    os.environ.pop("WORKFLOW_HUB_URL", None)
    os.environ.pop("WORKFLOW_HUB_TOKEN", None)

    name = machine_name(conf)
    jobs = [(name, "", quota_items(a))]
    for distro, home in running_wsl_homes():
        # 名字要固定：换了名字，旧名字的行会在 Sheet 里留到过期，用量会重复计算
        jobs.append(("%s %s/%s" % (name, distro, os.path.basename(home)), home, []))
    code, seen = 0, set()  # 本机排第一：WSL 关机后，它的副本仍在本机，不会和 Sheet 里的旧行重复
    for machine, home, quota in jobs:
        code = max(code, collect_agents.main([
            "--machine", machine, "--home", home, "--quota", json.dumps(quota),
            "--push-url", url, "--token", token], seen))
    return code


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--five-hour", type=float)
    ap.add_argument("--five-hour-reset", default="")
    ap.add_argument("--week", type=float)
    ap.add_argument("--week-reset", default="")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--no-update", action="store_true")
    a = ap.parse_args()

    changed, note = (False, "") if a.no_update else self_update()
    if changed:  # 这个进程里还是旧代码，换新进程重跑
        return subprocess.call([sys.executable, os.path.abspath(__file__), "--no-update"] + sys.argv[1:])

    for stream in (sys.stdout, sys.stderr):  # Windows 终端默认不是 UTF-8，直接打印中文会报错
        if stream and hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    keep = os.path.exists(LOG) and os.path.getsize(LOG) < 200000
    with open(LOG, "a" if keep else "w", encoding="utf-8") as log:
        out, err = sys.stdout, sys.stderr
        sys.stdout, sys.stderr = Tee(out, log), Tee(err, log)
        try:
            log.write("--- %s\n" % dt.datetime.now().astimezone().isoformat(timespec="seconds"))
            if note:
                print(note)
            return run(a)
        except Exception:
            traceback.print_exc()
            return 1
        finally:
            sys.stdout, sys.stderr = out, err


if __name__ == "__main__":
    sys.exit(main())
