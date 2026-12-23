#!/usr/bin/env python3
"""collect_agents.py - 汇总本机 Claude Code 与 Antigravity (Gemini) 会话与用量并推送到 Google Sheet。

只用标准库，Python 3.9+ 可运行。
默认只读取本机文件；传入 --push-url（或环境变量 WORKFLOW_HUB_URL）时推送到 Apps Script。
--machine 是这台电脑的名字：Sheet 端只替换同名电脑的行，所以多台电脑可以各自推送。
--home 指定从哪个 home 目录读记录（在 Windows 上读 WSL 时用），默认是当前用户的 home。
平时不直接运行这个文件，用 sync_to_hub.py（Windows / Mac）或 sync_to_hub.sh（Mac）。
"""
import argparse
import collections
import datetime as dt
import glob
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

DAYS = 14
SESSION_DAYS = 3
HOME = os.path.expanduser("~")
LABELS = {"5-hour limit": "5 小时额度", "Weekly · all models": "每周额度（全部模型）"}


def in_home(*parts):
    return os.path.join(HOME, *parts)


def project_of(cwd):
    """文件夹名；同时认得 Windows 的反斜杠路径。桌面 app 里没选文件夹的会话显示为「无文件夹」。"""
    parts = [x for x in re.split(r"[\\/]+", str(cwd)) if x]
    if "scratch-workspaces" in parts:
        return "无文件夹"
    return parts[-1] if parts else ""


def ts(s):
    if not s:
        return None
    try:
        return dt.datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except ValueError:
        return None


def agent_of(model):
    m = (model or "").lower()
    for key, name in (
        ("claude", "Claude"),
        ("deepseek", "DeepSeek"),
        ("gemini", "Gemini"),
        ("gpt", "Codex"),
        ("codex", "Codex"),
    ):
        if key in m:
            return name
    return "其他"


def step_list(raw):
    return [
        {"content": str(t.get("content", "")), "status": t.get("status", "pending")}
        for t in raw
        if isinstance(t, dict)
    ]


def apply_plan(steps, name, inp):
    if name.endswith("wrap_up"):
        return [dict(s, status="completed") for s in steps]
    for key in ("todos", "items"):
        if isinstance(inp.get(key), list):
            return step_list(inp[key])
    steps = [dict(s) for s in steps]
    if inp.get("advance"):
        cur = next((s for s in steps if s["status"] == "in_progress"), None)
        if cur:
            cur["status"] = "completed"
        nxt = next((s for s in steps if s["status"] == "pending"), None)
        if nxt:
            nxt["status"] = "in_progress"
    for i in inp.get("done") or []:
        if isinstance(i, int) and 0 < i <= len(steps):
            steps[i - 1]["status"] = "completed"
    start = inp.get("start")
    if isinstance(start, int) and 0 < start <= len(steps):
        steps[start - 1]["status"] = "in_progress"
    return steps


def collect_claude(now, cutoff, usage, seen):
    sessions, spawns = {}, []
    for path in glob.glob(in_home(".claude", "projects", "**", "*.jsonl"), recursive=True):
        try:
            mtime = dt.datetime.fromtimestamp(os.path.getmtime(path)).astimezone()
        except OSError:
            continue
        if mtime < cutoff:
            continue
        with open(path, encoding="utf-8", errors="ignore") as fh:
            for line in fh:
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                sid = o.get("sessionId")
                if not sid or not isinstance(o, dict):
                    continue
                s = sessions.setdefault(
                    sid,
                    {
                        "id": sid[:8],
                        "title": "",
                        "first": "",
                        "project": "",
                        "model": "",
                        "steps": [],
                        "last": None,
                        "start": None,
                        "title0": "",
                        "parent": "",
                    },
                )
                if o.get("type") == "custom-title" and o.get("customTitle"):
                    s["title"] = o["customTitle"]
                    s["title0"] = s["title0"] or o["customTitle"]
                if o.get("cwd"):
                    s["project"] = project_of(o["cwd"])
                t = ts(o.get("timestamp"))
                if t and (s["last"] is None or t > s["last"]):
                    s["last"] = t
                if t and (s["start"] is None or t < s["start"]):
                    s["start"] = t
                m = o.get("message")
                if not isinstance(m, dict):
                    continue
                if o.get("type") == "user" and not s["first"] and not o.get("isMeta"):
                    c = m.get("content")
                    text = (
                        c
                        if isinstance(c, str)
                        else " ".join(b.get("text", "") for b in c or [] if isinstance(b, dict) and b.get("type") == "text")
                    )
                    if text and not text.lstrip().startswith("<"):
                        s["first"] = " ".join(text.split())[:60]
                if o.get("type") != "assistant":
                    continue
                if m.get("model") and not str(m["model"]).startswith("<"):
                    s["model"] = m["model"]
                for b in m.get("content") or []:
                    if isinstance(b, dict) and b.get("type") == "tool_use":
                        n = b.get("name", "")
                        if (n.endswith("start_session") or n.endswith("hand_off_to_session")) and t:
                            title = (b.get("input") or {}).get("title")
                            if title:
                                spawns.append((t, sid, title))
                        if n == "TodoWrite" or n.endswith("update_plan") or n.endswith("wrap_up"):
                            s["steps"] = apply_plan(s["steps"], n, b.get("input") or {})
                u = m.get("usage") or {}
                key = (m.get("id"), o.get("requestId"))
                if u and t and key not in seen:
                    seen.add(key)
                    acc = usage[(t.astimezone().strftime("%Y-%m-%d"), s["model"] or "?")]
                    acc[0] += u.get("input_tokens", 0) + u.get("cache_creation_input_tokens", 0)
                    acc[1] += u.get("output_tokens", 0)
                    acc[2] += u.get("cache_read_input_tokens", 0)

    for sid, s in sessions.items():
        cands = [
            (t, p)
            for t, p, title in spawns
            if title == s["title0"]
            and p != sid
            and p in sessions
            and s["start"]
            and t <= s["start"] + dt.timedelta(minutes=2)
        ]
        if cands:
            s["parent"] = sessions[max(cands)[1]]["id"]

    rows = []
    snap = now.isoformat(timespec="seconds")
    for s in sessions.values():
        if not s["model"] or not s["last"] or s["last"] < now - dt.timedelta(days=SESSION_DAYS):
            continue
        steps = s["steps"]
        done = sum(1 for x in steps if x["status"] == "completed")
        age_min = (now - s["last"]).total_seconds() / 60
        status = "进行中" if age_min < 10 else ("已完成" if steps and done == len(steps) else "空闲")
        rows.append(
            {
                "id": s["id"],
                "title": s["title"] or s["first"] or "(未命名会话)",
                "project": s["project"],
                "agent": agent_of(s["model"]),
                "model": s["model"],
                "status": status,
                "parent": s["parent"],
                "lastActive": s["last"].isoformat(timespec="seconds"),
                "stepsDone": done,
                "stepsTotal": len(steps),
                "current": next((x["content"] for x in steps if x["status"] == "in_progress"), ""),
                "lastDone": next((x["content"] for x in reversed(steps) if x["status"] == "completed"), ""),
                "next": " / ".join([x["content"] for x in steps if x["status"] == "pending"][:3]),
                "snapshotAt": snap,
            }
        )
    return rows


def clean_agy_title(content):
    text = str(content or "")
    m = re.search(r"<USER_REQUEST>\s*(.*?)\s*</USER_REQUEST>", text, flags=re.S)
    if m:
        text = m.group(1)
    # Extract project folder if @[/path/to/dir] is mentioned
    proj = ""
    pm = re.search(r"@\[([^\]]+)\]", text)
    if pm:
        proj = project_of(pm.group(1))
    text = re.sub(r"@\[[^\]]+\]", "", text)
    text = " ".join(text.split())
    return text[:60], proj


def collect_antigravity(now, cutoff, usage):
    rows = []
    snap = now.isoformat(timespec="seconds")
    pattern = in_home(".gemini", "antigravity", "brain", "*", ".system_generated", "logs", "transcript.jsonl")
    for path in glob.glob(pattern):
        try:
            mtime = dt.datetime.fromtimestamp(os.path.getmtime(path)).astimezone()
        except OSError:
            continue
        if mtime < cutoff:
            continue
        conv_dir = os.path.dirname(os.path.dirname(os.path.dirname(path)))
        conv_id = os.path.basename(conv_dir)
        title = ""
        project = "Antigravity"
        model = ""
        last_t = None
        steps = []
        focus_text = ""
        seen_steps = set()

        with open(path, encoding="utf-8", errors="ignore") as fh:
            for line in fh:
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                if not isinstance(o, dict):
                    continue
                t = ts(o.get("created_at"))
                if t and (last_t is None or t > last_t):
                    last_t = t

                if o.get("type") == "USER_INPUT" and not title:
                    t_clean, p_found = clean_agy_title(o.get("content", ""))
                    if t_clean:
                        title = t_clean
                    if p_found:
                        project = p_found

                if o.get("model"):
                    model = str(o["model"])

                step_idx = o.get("step_index")
                inp_tok = o.get("input_tokens")
                out_tok = o.get("output_tokens")
                cr_tok = o.get("cache_read_tokens")
                if t and (inp_tok or out_tok or cr_tok) and step_idx not in seen_steps:
                    seen_steps.add(step_idx)
                    acc = usage[(t.astimezone().strftime("%Y-%m-%d"), model or "gemini")]
                    acc[0] += int(inp_tok or 0)
                    acc[1] += int(out_tok or 0)
                    acc[2] += int(cr_tok or 0)

                for tc in o.get("tool_calls") or []:
                    if not isinstance(tc, dict):
                        continue
                    tc_name = tc.get("name", "")
                    args = tc.get("args") or {}
                    if isinstance(args, str):
                        try:
                            args = json.loads(args)
                        except ValueError:
                            args = {}
                    if tc_name == "update_steps" and isinstance(args, dict):
                        raw_steps = args.get("steps")
                        if isinstance(raw_steps, str):
                            try:
                                raw_steps = json.loads(raw_steps)
                            except ValueError:
                                raw_steps = []
                        if isinstance(raw_steps, list):
                            steps = [
                                {
                                    "title": str(st.get("title", "")),
                                    "status": str(st.get("status", "pending")),
                                }
                                for st in raw_steps
                                if isinstance(st, dict)
                            ]
                    elif tc_name == "update_focus" and isinstance(args, dict) and args.get("focus"):
                        focus_text = str(args["focus"])

        if not model or not last_t or last_t < now - dt.timedelta(days=SESSION_DAYS):
            continue

        done = sum(1 for x in steps if x["status"] == "done")
        age_min = (now - last_t).total_seconds() / 60
        status = "进行中" if age_min < 10 else ("已完成" if steps and done == len(steps) else "空闲")
        current = next((x["title"] for x in steps if x["status"] == "in_progress"), "") or (
            focus_text if status == "进行中" else ""
        )
        last_done = next((x["title"] for x in reversed(steps) if x["status"] == "done"), "")
        pending = [x["title"] for x in steps if x["status"] == "pending"][:3]

        rows.append(
            {
                "id": conv_id[:8],
                "title": title or "(Antigravity 会话)",
                "project": project,
                "agent": "Gemini",
                "model": model,
                "status": status,
                "parent": "",
                "lastActive": last_t.isoformat(timespec="seconds"),
                "stepsDone": done,
                "stepsTotal": len(steps),
                "current": current,
                "lastDone": last_done,
                "next": " / ".join(pending),
                "snapshotAt": snap,
            }
        )
    return rows


def collect_codex_quota(now):
    """从 ~/.codex/sessions 读取最新的 Codex 5h/weekly 额度快照（如本机存在）。"""
    latest_ts = None
    latest_rl = None
    for path in glob.glob(in_home(".codex", "sessions", "**", "*.jsonl"), recursive=True):
        try:
            with open(path, "rb") as fh:
                fh.seek(0, os.SEEK_END)
                size = fh.tell()
                fh.seek(max(0, size - 65536))
                tail = fh.read().decode("utf-8", errors="ignore")
        except OSError:
            continue
        pos = tail.rfind('"rate_limits":{')
        if pos < 0:
            continue
        line_start = tail.rfind("\n", 0, pos) + 1
        line_end = tail.find("\n", pos)
        raw_line = tail[line_start : (line_end if line_end > 0 else len(tail))]
        try:
            obj = json.loads(raw_line)
        except ValueError:
            continue
        t = ts(obj.get("timestamp"))
        rl = obj.get("payload", {}).get("rate_limits") or obj.get("rate_limits")
        if isinstance(rl, dict) and (latest_ts is None or (t and t > latest_ts)):
            latest_ts = t
            latest_rl = rl

    if not latest_rl:
        return []
    snap = (latest_ts or now).isoformat(timespec="seconds")
    out = []
    for key, label in (("primary", "5 小时额度"), ("secondary", "每周额度")):
        win = latest_rl.get(key)
        if not isinstance(win, dict) or win.get("used_percent") is None:
            continue
        resets_at = ""
        if win.get("resets_at"):
            try:
                resets_at = dt.datetime.fromtimestamp(float(win["resets_at"])).astimezone().isoformat(timespec="seconds")
            except (TypeError, ValueError, OSError):
                resets_at = ""
        out.append(
            {
                "id": f"q_codex_{key}",
                "provider": "Codex",
                "label": label,
                "percentUsed": round(float(win["used_percent"]), 1),
                "unit": "percent",
                "resetsAt": resets_at,
                "snapshotAt": snap,
                "note": "自动读取 ~/.codex/sessions",
            }
        )
    return out


def collect_anthropic_admin_cost(now):
    """如环境变量配置了 ANTHROPIC_ADMIN_KEY，调用官方 Cost Report API 查询本月花费。"""
    admin_key = os.environ.get("ANTHROPIC_ADMIN_KEY", "").strip()
    if not admin_key:
        return []
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0).astimezone(dt.timezone.utc)
    start_iso = month_start.strftime("%Y-%m-%dT%H:%M:%SZ")
    end_iso = now.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    url = f"https://api.anthropic.com/v1/organizations/cost_report?starting_at={start_iso}&ending_at={end_iso}&bucket_width=1d"
    req = urllib.request.Request(
        url,
        headers={
            "x-api-key": admin_key,
            "anthropic-version": "2023-06-01",
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
    except Exception as exc:
        print(f"anthropic cost_report warning: {exc}", file=sys.stderr)
        return []

    total_cents = 0.0
    for bucket in data.get("data") or []:
        for res in bucket.get("results") or []:
            try:
                total_cents += float(res.get("amount") or 0)
            except (TypeError, ValueError):
                pass
    used_usd = round(total_cents / 100.0, 2)
    budget_env = os.environ.get("ANTHROPIC_MONTHLY_BUDGET_USD", "").strip()
    limit_usd = None
    pct = None
    if budget_env:
        try:
            b = float(budget_env)
            if b > 0:
                limit_usd = round(b, 2)
                pct = round((used_usd / b) * 100.0, 1)
        except ValueError:
            pass
    return [
        {
            "id": "q_anthropic_monthly_cost",
            "provider": "Anthropic",
            "label": "API 本月花费",
            "percentUsed": pct,
            "used": used_usd,
            "limit": limit_usd,
            "unit": "USD",
            "resetsAt": "",
            "snapshotAt": now.isoformat(timespec="seconds"),
            "note": "Anthropic Admin Cost Report API",
        }
    ]


def collect_deepseek_balance(now):
    """如环境变量配置了 DEEPSEEK_API_KEY，查询官方 /user/balance。"""
    key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    if not key:
        return []
    req = urllib.request.Request(
        "https://api.deepseek.com/user/balance",
        headers={"Authorization": f"Bearer {key}", "Accept": "application/json"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
    except Exception as exc:
        print(f"deepseek balance warning: {exc}", file=sys.stderr)
        return []
    infos = [b for b in (data.get("balance_infos") or []) if isinstance(b, dict)]
    if not infos:
        return []
    first = infos[0]
    cur = str(first.get("currency") or "CNY")
    total_bal = float(first.get("total_balance") or 0)
    return [
        {
            "id": "q_deepseek_balance",
            "provider": "DeepSeek",
            "label": f"API 余额 ({cur})",
            "percentUsed": None,
            "used": round(total_bal, 2),
            "limit": None,
            "unit": cur,
            "resetsAt": "",
            "snapshotAt": now.isoformat(timespec="seconds"),
            "note": "DeepSeek /user/balance",
        }
    ]


def push(url, payload, tries=3):
    """推送到 Apps Script。同一台电脑重复推送只会覆盖自己的行，所以可以放心重试。不打印 URL 和 token。"""
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    err = ""
    for n in range(tries):
        if n:
            time.sleep(5 * n)
        req = urllib.request.Request(
            url, data=data, headers={"Content-Type": "text/plain;charset=utf-8"}, method="POST"
        )
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                body = json.loads(resp.read().decode("utf-8", errors="replace"))
        except (OSError, ValueError) as exc:  # 断网、超时、返回的不是 JSON
            err = type(exc).__name__ + (" %s" % exc.code if hasattr(exc, "code") else "")
            continue
        if body.get("ok"):
            print("pushed: " + json.dumps(body, ensure_ascii=False))
            return True
        err = str(body.get("error"))
        if not err.startswith("Busy"):
            break
    print("push failed: " + err, file=sys.stderr)
    return False


def main(argv=None, seen=None):
    """seen：已经计过用量的消息。一次运行读多个 home 时传同一个集合，同一条消息就只算一次。"""
    global HOME
    seen = set() if seen is None else seen
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="")
    ap.add_argument("--quota", default="[]")
    ap.add_argument("--push-url", default=os.environ.get("WORKFLOW_HUB_URL", ""))
    ap.add_argument("--token", default=os.environ.get("WORKFLOW_HUB_TOKEN", ""))
    ap.add_argument("--machine", default=os.environ.get("WORKFLOW_HUB_MACHINE", ""))
    ap.add_argument("--home", default="")
    a = ap.parse_args(argv)
    HOME = a.home or os.path.expanduser("~")

    now = dt.datetime.now().astimezone()
    cutoff = now - dt.timedelta(days=DAYS)
    usage = collections.defaultdict(lambda: [0, 0, 0])

    rows = collect_claude(now, cutoff, usage, seen) + collect_antigravity(now, cutoff, usage)
    rows.sort(key=lambda r: r.get("lastActive", ""), reverse=True)

    snap = now.isoformat(timespec="seconds")
    usage_rows = [
        {"date": d, "model": mdl, "input": v[0], "output": v[1], "cacheRead": v[2]}
        for (d, mdl), v in sorted(usage.items())
        if d >= cutoff.strftime("%Y-%m-%d") and any(v)  # 最近改过的文件里也会有更早的记录
    ]
    quota = []
    for w in json.loads(a.quota or "[]"):
        if not isinstance(w, dict):
            continue
        lbl = LABELS.get(w.get("label"), w.get("label")) or ""
        if not lbl:
            continue
        quota.append(
            {
                "id": w.get("id") or "",
                "provider": w.get("provider") or "Claude",
                "label": lbl,
                "percentUsed": w.get("percentUsed"),
                "used": w.get("used"),
                "limit": w.get("limit"),
                "unit": w.get("unit") or "percent",
                "resetsAt": w.get("resetsAt") or "",
                "snapshotAt": w.get("snapshotAt") or snap,
                "note": w.get("note") or "",
            }
        )
    quota.extend(collect_codex_quota(now))
    quota.extend(collect_anthropic_admin_cost(now))
    quota.extend(collect_deepseek_balance(now))

    if a.out:
        out = {"rows": rows, "usage": usage_rows, "quota": quota, "snapshotAt": snap}
        with open(a.out, "w", encoding="utf-8") as fh:
            json.dump(out, fh, ensure_ascii=False, indent=2)

    print("machine=%s sessions=%d usage_rows=%d" % (a.machine or "-", len(rows), len(usage_rows)))

    if a.push_url:
        payload = {
            "action": "sync_agents",
            "token": a.token,
            "machine": a.machine,
            "rows": rows,
            "usage": usage_rows,
            "quota": quota,
            "snapshotAt": snap,
        }
        if not push(a.push_url, payload):
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
