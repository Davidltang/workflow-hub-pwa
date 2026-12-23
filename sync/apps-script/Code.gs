/**
 * Personal Workflow Hub — Google Apps Script Web App
 *
 * Attach this script to your "Personal Workflow Hub" Google Sheet:
 *   Extensions -> Apps Script -> paste this file -> Save
 *   Project Settings -> Script Properties:
 *     - HUB_TOKEN: (any random secret string; required, every request is refused without it)
 *     - OUTLOOK_ICS_URL: (optional) your school Outlook ICS calendar feed URL
 *   Deploy -> Manage deployments -> Edit -> New version -> Deploy
 *     - Execute as: Me
 *     - Who has access: Anyone
 *   (Accept Google Calendar permissions once if you want Calendar + Todo reminders)
 */

const PRESET_ACTIVITIES = [
  "Research", "Study", "Learning", "Chores", "Ceremony",
  "Sleep", "Food", "Shower",
  "DJing", "Maimai", "Gaming", "Watching", "Chatting", "Dating", "Scrolling",
  "Travel", "Commute", "Walking"
];

function getToken_() {
  return PropertiesService.getScriptProperties().getProperty("HUB_TOKEN") || "";
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function fmtDate_(val, tz) {
  if (val === null || val === undefined || val === "") return "";
  if (val instanceof Date) return Utilities.formatDate(val, tz, "yyyy-MM-dd");
  return String(val).trim().slice(0, 10);
}

function fmtIso_(val, tz) {
  if (val === null || val === undefined || val === "") return "";
  if (val instanceof Date) return Utilities.formatDate(val, tz, "yyyy-MM-dd'T'HH:mm:ssXXX");
  return String(val).trim();
}

function normalizeHeader_(h) {
  return String(h || "").trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0 && headers && headers.length) {
    sheet.appendRow(headers);
  }
  return sheet;
}

function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = params.action ? String(params.action) : "";
    if (action === "snapshot") {
      const expected = getToken_();
      const token = params.token ? String(params.token) : "";
      if (!expected || token !== expected) {
        return jsonOut_({ ok: false, error: "Unauthorized: invalid or unset HUB_TOKEN" });
      }
      return handleSnapshot_(params);
    }
    if (action === "calendar") {
      const expected = getToken_();
      const token = params.token ? String(params.token) : "";
      if (!expected || token !== expected) {
        return jsonOut_({ ok: false, source: "calendar_gs", error: "Unauthorized: invalid or unset HUB_TOKEN" });
      }
      return handleGetCalendar_(params);
    }
    if (action === "fx_rate") {
      const expected = getToken_();
      const token = params.token ? String(params.token) : "";
      if (!expected || token !== expected) {
        return jsonOut_({ ok: false, error: "Unauthorized: invalid or unset HUB_TOKEN" });
      }
      const force = String(params.force || "") === "1" || String(params.force || "").toLowerCase() === "true";
      return jsonOut_({ ok: true, fx: getFxRate_(force) });
    }
    return jsonOut_({
      ok: true,
      service: "Personal Workflow Hub",
      activities: PRESET_ACTIVITIES
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const body = JSON.parse(raw);

    const expected = getToken_();
    if (!expected || body.token !== expected) {
      return jsonOut_({ ok: false, error: "Unauthorized: invalid or unset HUB_TOKEN" });
    }

    const action = body.action || "log_time";
    if (action === "log_time") return handleLogTime_(body);
    if (action === "import_time_batch") return handleImportTimeBatch_(body);
    if (action === "update_time") return handleUpdateTime_(body);
    if (action === "delete_time") return handleDeleteTime_(body);
    if (action === "sync_agents") return handleSyncAgents_(body);
    if (action === "upsert_goal") return handleUpsertGoal_(body);
    if (action === "delete_goal") return handleDeleteGoal_(body);
    if (action === "upsert_activity") return handleUpsertActivity_(body);
    if (action === "delete_activity") return handleDeleteActivity_(body);
    if (action === "upsert_routine") return handleUpsertRoutine_(body);
    if (action === "toggle_routine") return handleToggleRoutine_(body);
    if (action === "delete_routine") return handleDeleteRoutine_(body);
    if (action === "upsert_todo") return handleUpsertTodo_(body);
    if (action === "toggle_todo") return handleToggleTodo_(body);
    if (action === "delete_todo") return handleDeleteTodo_(body);
    if (action === "create_event") return handleCreateEvent_(body);
    if (action === "update_event") return handleUpdateEvent_(body);
    if (action === "delete_event") return handleDeleteEvent_(body);
    if (action === "upsert_expense") return handleUpsertExpense_(body);
    if (action === "delete_expense") return handleDeleteExpense_(body);
    if (action === "upsert_budget") return handleUpsertBudget_(body);
    if (action === "delete_budget") return handleDeleteBudget_(body);
    if (action === "upsert_account") return handleUpsertAccount_(body);
    if (action === "delete_account") return handleDeleteAccount_(body);
    if (action === "upsert_quota") return handleUpsertQuota_(body);
    if (action === "delete_quota") return handleDeleteQuota_(body);

    return jsonOut_({ ok: false, error: "Unknown action: " + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

function goalHeaderField_(norm) {
  if (norm === "id" || norm === "goalid") return "id";
  if (norm === "activity" || norm === "活动") return "activity";
  if (norm === "period" || norm === "周期") return "period";
  if (norm === "kind" || norm === "type" || norm === "类型") return "kind";
  if (norm === "minutes" || norm === "target" || norm === "targetminutes" || norm === "mins" || norm === "分钟") return "minutes";
  if (norm === "since" || norm === "startdate" || norm === "start" || norm === "开始日期") return "since";
  return "";
}

function buildGoalColMap_(values) {
  const map = {};
  if (values && values.length > 0) {
    values[0].forEach((h, idx) => {
      const f = goalHeaderField_(normalizeHeader_(h));
      if (f && map[f] === undefined) map[f] = idx;
    });
  }
  if (map.activity !== undefined && map.minutes !== undefined) {
    return { map: map, startRow: 1 };
  }
  const sample = (values && values.length > 1) ? values[1] : ((values && values.length === 1) ? values[0] : []);
  const col1 = String(sample[1] || "").trim().toLowerCase();
  if (col1 === "day" || col1 === "week") {
    return {
      map: { activity: 0, period: 1, kind: 2, minutes: 3, since: 4 },
      startRow: values && values.length > 1 ? 1 : 0
    };
  }
  return {
    map: { id: 0, activity: 1, period: 2, kind: 3, minutes: 4, since: 5 },
    startRow: values && values.length > 0 ? 1 : 0
  };
}

function readTimeGoals_(sheet, tz) {
  if (!sheet || sheet.getLastRow() === 0) return [];
  const values = sheet.getDataRange().getValues();
  if (!values.length) return [];
  const info = buildGoalColMap_(values);
  const m = info.map;
  const out = [];
  for (let i = info.startRow; i < values.length; i++) {
    const r = values[i];
    const activity = m.activity !== undefined ? String(r[m.activity] || "").trim() : "";
    const minutes = m.minutes !== undefined ? Number(r[m.minutes]) : 0;
    if (!activity || !isFinite(minutes) || minutes <= 0) continue;
    const rawPeriod = m.period !== undefined ? String(r[m.period] || "").trim().toLowerCase() : "day";
    const rawKind = m.kind !== undefined ? String(r[m.kind] || "").trim().toLowerCase() : "min";
    const rawId = m.id !== undefined ? String(r[m.id] || "").trim() : "";
    const rawSince = m.since !== undefined ? fmtDate_(r[m.since], tz) : "";
    out.push({
      id: rawId || ("row_" + (i + 1)),
      activity: activity,
      period: rawPeriod === "week" ? "week" : "day",
      kind: rawKind === "max" ? "max" : "min",
      minutes: minutes,
      since: rawSince
    });
  }
  return out;
}

function readTimeActivities_(ss) {
  const sheet = ss.getSheetByName("time_activities");
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const vals = sheet.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    const id = String(r[0] || "").trim();
    const name = String(r[1] || "").trim();
    if (!name) continue;
    out.push({
      id: id || ("act_row_" + (i + 1)),
      name: name,
      emoji: String(r[2] || "✨").trim(),
      color: String(r[3] || "#6fd6e8").trim(),
      category: String(r[4] || "work").trim().toLowerCase(),
      categoryLabel: String(r[5] || "").trim(),
      categoryColor: String(r[6] || "").trim(),
      aliases: String(r[7] || "").trim()
    });
  }
  return out;
}

function readRoutines_(ss, tz) {
  const sheet = ss.getSheetByName("routines");
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const vals = sheet.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    const id = String(r[0] || "").trim();
    const title = String(r[1] || "").trim();
    if (!title) continue;
    out.push({
      id: id || ("rt_row_" + (i + 1)),
      title: title,
      activity: String(r[2] || "").trim(),
      defaultMinutes: Number(r[3] || 0) || 15,
      lastDoneDate: fmtDate_(r[4], tz)
    });
  }
  return out;
}

function readTodos_(ss, tz) {
  const sheet = ss.getSheetByName("todos");
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const vals = sheet.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    const id = String(r[0] || "").trim();
    const title = String(r[1] || "").trim();
    if (!title) continue;
    const rawDone = r[5];
    const done = rawDone === true || String(rawDone).trim().toLowerCase() === "true" || String(rawDone).trim() === "1";
    out.push({
      id: id || ("td_row_" + (i + 1)),
      title: title,
      dueDate: fmtDate_(r[2], tz),
      dueTime: r[3] instanceof Date ? Utilities.formatDate(r[3], tz, "HH:mm") : String(r[3] || "").trim(),
      activity: String(r[4] || "").trim(),
      done: done,
      calendarEventId: String(r[6] || "").trim(),
      createdAt: fmtIso_(r[7], tz)
    });
  }
  return out;
}

function parseIcsDate_(rawVal, tzOffsetStr) {
  const s = String(rawVal || "").trim();
  if (!s) return null;
  if (/^\d{8}$/.test(s)) {
    const iso = s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8);
    return { allDay: true, iso: iso, ms: Date.parse(iso + "T00:00:00" + tzOffsetStr) };
  }
  const m = s.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (m) {
    const base = m[1] + "-" + m[2] + "-" + m[3] + "T" + m[4] + ":" + m[5] + ":" + m[6];
    const iso = m[7] ? (base + "Z") : (base + tzOffsetStr);
    return { allDay: false, iso: iso, ms: Date.parse(iso) };
  }
  const ms = Date.parse(s);
  return isFinite(ms) ? { allDay: false, iso: s, ms: ms } : null;
}

function unescapeIcsText_(val) {
  return String(val || "")
    .replace(/\\n/gi, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function parseOutlookIcs_(icsText, startMs, endMs, tz, tzOffsetStr) {
  const unfolded = String(icsText || "").replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);
  const events = [];
  let cur = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === "BEGIN:VEVENT") {
      cur = {};
      continue;
    }
    if (line === "END:VEVENT") {
      if (cur && cur.summary && cur.dtstart) {
        const st = parseIcsDate_(cur.dtstart, tzOffsetStr);
        const en = cur.dtend ? parseIcsDate_(cur.dtend, tzOffsetStr) : st;
        if (st && isFinite(st.ms)) {
          const endVal = (en && isFinite(en.ms)) ? en.ms : st.ms;
          if (endVal >= startMs && st.ms <= endMs) {
            events.push({
              id: "ics_" + (cur.uid || (st.iso + "_" + cur.summary)).slice(0, 40),
              title: unescapeIcsText_(cur.summary),
              start: st.allDay ? st.iso : Utilities.formatDate(new Date(st.ms), tz, "yyyy-MM-dd'T'HH:mm:ssXXX"),
              end: en ? (en.allDay ? en.iso : Utilities.formatDate(new Date(endVal), tz, "yyyy-MM-dd'T'HH:mm:ssXXX")) : "",
              allDay: st.allDay,
              cal: "Outlook",
              location: unescapeIcsText_(cur.location || "")
            });
          }
        }
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const keyPart = line.slice(0, colon).split(";")[0].toUpperCase();
    const valPart = line.slice(colon + 1);
    if (keyPart === "SUMMARY") cur.summary = valPart;
    else if (keyPart === "LOCATION") cur.location = valPart;
    else if (keyPart === "UID") cur.uid = valPart;
    else if (keyPart === "DTSTART") cur.dtstart = valPart;
    else if (keyPart === "DTEND") cur.dtend = valPart;
  }
  return events;
}

function readCalendarEvents_(tz, skipGoogle) {
  const events = [];
  let calendarError = "";
  const now = new Date();
  const tzOffsetStr = Utilities.formatDate(now, tz, "XXX");
  const todayYmd = Utilities.formatDate(now, tz, "yyyy-MM-dd");
  const startOfToday = new Date(todayYmd + "T00:00:00" + tzOffsetStr);
  const endWindow = new Date(startOfToday.getTime() + 8 * 86400000);

  // 1. Google Main Calendar only (skipped when PWA fetches ?action=calendar in parallel)
  if (!skipGoogle) {
    try {
      const cal = CalendarApp.getDefaultCalendar();
      if (cal) {
        const gEvents = cal.getEvents(startOfToday, endWindow);
        for (let i = 0; i < gEvents.length; i++) {
          const ev = gEvents[i];
          const allDay = ev.isAllDayEvent();
          events.push({
            id: ev.getId(),
            title: ev.getTitle() || "(无标题)",
            start: allDay
              ? Utilities.formatDate(ev.getAllDayStartDate(), tz, "yyyy-MM-dd")
              : Utilities.formatDate(ev.getStartTime(), tz, "yyyy-MM-dd'T'HH:mm:ssXXX"),
            end: allDay
              ? Utilities.formatDate(ev.getAllDayEndDate(), tz, "yyyy-MM-dd")
              : Utilities.formatDate(ev.getEndTime(), tz, "yyyy-MM-dd'T'HH:mm:ssXXX"),
            allDay: allDay,
            cal: "Google",
            location: ev.getLocation() || ""
          });
        }
      }
    } catch (err) {
      // Missing Calendar authorization should not fail snapshot
      calendarError = String(err);
    }
  }

  // 2. School Outlook Calendar (optional Script Property OUTLOOK_ICS_URL)
  try {
    const icsUrl = PropertiesService.getScriptProperties().getProperty("OUTLOOK_ICS_URL");
    if (icsUrl) {
      const resp = UrlFetchApp.fetch(icsUrl, { muteHttpExceptions: true });
      if (resp.getResponseCode() >= 200 && resp.getResponseCode() < 300) {
        const parsed = parseOutlookIcs_(
          resp.getContentText(),
          startOfToday.getTime(),
          endWindow.getTime(),
          tz,
          tzOffsetStr
        );
        for (let i = 0; i < parsed.length; i++) {
          events.push(parsed[i]);
        }
      }
    }
  } catch (err) {
    // Ignore Outlook fetch failure so rest of snapshot succeeds
  }

  events.sort((a, b) => String(a.start).localeCompare(String(b.start)));
  return { events: events, error: calendarError };
}

function handleSnapshot_(params) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const skipGoogle = Boolean(
    params && (String(params.skipGoogleCal || "") === "1" || String(params.skipGoogleCal || "").toLowerCase() === "true")
  );

  const time_days = [];
  const timeSheet = ss.getSheetByName("time_days");
  if (timeSheet && timeSheet.getLastRow() > 1) {
    const vals = timeSheet.getDataRange().getValues();
    for (let i = 1; i < vals.length; i++) {
      const r = vals[i];
      const activity = String(r[2] || "").trim();
      const minutes = Number(r[3]);
      if (!activity || !isFinite(minutes) || minutes <= 0) continue;
      time_days.push({
        date: fmtDate_(r[0], tz),
        timestamp: fmtIso_(r[1], tz),
        activity: activity,
        minutes: minutes,
        source: String(r[4] || ""),
        note: String(r[5] || "")
      });
    }
  }

  const goalSheet = ss.getSheetByName("time_goals");
  const time_goals = readTimeGoals_(goalSheet, tz);
  const time_activities = readTimeActivities_(ss);
  const routines = readRoutines_(ss, tz);
  const todos = readTodos_(ss, tz);
  const calResult = readCalendarEvents_(tz, skipGoogle);
  const calendar_events = calResult.events;
  const expenses = readExpenses_(ss, tz);
  const budgets = readBudgets_(ss);
  const accounts = readAccounts_(ss, tz);
  const ai_quota = readAiQuota_(ss, tz);
  const fx = getFxRate_(false);

  const ai_sessions = [];
  const sessSheet = ss.getSheetByName("ai_sessions");
  if (sessSheet && sessSheet.getLastRow() > 1) {
    const vals = sessSheet.getDataRange().getValues();
    for (let i = 1; i < vals.length; i++) {
      const r = vals[i];
      const id = String(r[0] || "").trim();
      const title = String(r[1] || "").trim();
      if (!id && !title) continue;
      ai_sessions.push({
        id: id,
        title: title,
        project: String(r[2] || ""),
        agent: String(r[3] || ""),
        model: String(r[4] || ""),
        status: String(r[5] || ""),
        parent: String(r[6] || ""),
        lastActive: fmtIso_(r[7], tz),
        stepsDone: Number(r[8] || 0),
        stepsTotal: Number(r[9] || 0),
        current: String(r[10] || ""),
        lastDone: String(r[11] || ""),
        next: String(r[12] || ""),
        snapshotAt: fmtIso_(r[13], tz),
        machine: String(r[14] || "")
      });
    }
  }

  const ai_usage = [];
  const usageSheet = ss.getSheetByName("ai_usage");
  if (usageSheet && usageSheet.getLastRow() > 1) {
    const vals = usageSheet.getDataRange().getValues();
    for (let i = 1; i < vals.length; i++) {
      const r = vals[i];
      const rawDate = String(r[0] || "").trim();
      if (!rawDate || rawDate.toLowerCase() === "total") continue;
      const date = fmtDate_(r[0], tz);
      if (!date || date.toLowerCase() === "total") continue;
      ai_usage.push({
        date: date,
        model: String(r[1] || ""),
        input: Number(r[2]) || 0,
        output: Number(r[3]) || 0,
        cacheRead: Number(r[4]) || 0,
        machine: String(r[6] || "")
      });
    }
  }

  return jsonOut_({
    ok: true,
    time_days: time_days,
    time_goals: time_goals,
    time_activities: time_activities,
    ai_sessions: ai_sessions,
    ai_usage: ai_usage,
    calendar_events: calendar_events,
    calendar_error: calResult.error || "",
    routines: routines,
    todos: todos,
    expenses: expenses,
    budgets: budgets,
    accounts: accounts,
    ai_quota: ai_quota,
    fx: fx,
    serverTime: Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'HH:mm:ssXXX")
  });
}

function handleLogTime_(body) {
  const activity = String(body.activity || "").trim();
  const minutes = Number(body.minutes);
  if (!activity || !isFinite(minutes) || minutes <= 0) {
    return jsonOut_({ ok: false, error: "Invalid activity or minutes" });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("time_days");
  if (!sheet) {
    return jsonOut_({ ok: false, error: "Sheet 'time_days' not found" });
  }

  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const now = body.timestamp ? new Date(body.timestamp) : new Date();
  const dateStr = body.date || Utilities.formatDate(now, tz, "yyyy-MM-dd");
  const isoStr = Utilities.formatDate(now, tz, "yyyy-MM-dd'T'HH:mm:ssXXX");
  const source = String(body.source || "iOS Shortcut");
  const note = String(body.note || "");

  sheet.appendRow([dateStr, isoStr, activity, minutes, source, note]);

  const values = sheet.getDataRange().getValues();
  let todayActivityMin = 0;
  let todayAllMin = 0;
  for (let i = 1; i < values.length; i++) {
    const rowDate = values[i][0] instanceof Date
      ? Utilities.formatDate(values[i][0], tz, "yyyy-MM-dd")
      : String(values[i][0]);
    if (rowDate === dateStr) {
      const m = Number(values[i][3]) || 0;
      todayAllMin += m;
      if (String(values[i][2]) === activity) {
        todayActivityMin += m;
      }
    }
  }

  return jsonOut_({
    ok: true,
    date: dateStr,
    timestamp: isoStr,
    activity: activity,
    minutes: minutes,
    todayActivityMin: todayActivityMin,
    todayAllMin: todayAllMin,
    message: `Saved ${activity} +${minutes}m (Today ${activity}: ${todayActivityMin}m | Total: ${todayAllMin}m)`
  });
}

function matchTimeRow_(r, tz, targetTs, targetMs, filterActivity, hasMinutes, filterMinutes) {
  const rowIso = fmtIso_(r[1], tz);
  let tsMatch = rowIso === targetTs;
  if (!tsMatch && isFinite(targetMs) && rowIso) {
    const rowMs = Date.parse(rowIso);
    if (isFinite(rowMs) && Math.abs(rowMs - targetMs) <= 1500) {
      tsMatch = true;
    }
  }
  if (!tsMatch) return false;
  if (filterActivity && String(r[2] || "").trim() !== filterActivity) return false;
  if (hasMinutes && isFinite(filterMinutes) && Number(r[3]) !== filterMinutes) return false;
  return true;
}

function handleUpdateTime_(body) {
  const origTs = String(body.origTimestamp || "").trim();
  if (!origTs) {
    return jsonOut_({ ok: false, error: "Missing origTimestamp" });
  }
  const activity = String(body.activity || "").trim();
  const minutes = Math.round(Number(body.minutes));
  if (!activity || !isFinite(minutes) || minutes <= 0) {
    return jsonOut_({ ok: false, error: "Invalid activity or minutes" });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("time_days");
  if (!sheet || sheet.getLastRow() <= 1) {
    return jsonOut_({ ok: false, error: "Sheet 'time_days' empty or not found" });
  }
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const tzOffsetStr = Utilities.formatDate(new Date(), tz, "XXX");
  const origMs = Date.parse(origTs);
  const origAct = body.origActivity ? String(body.origActivity).trim() : "";
  const hasOrigMin = body.origMinutes !== undefined && body.origMinutes !== null && body.origMinutes !== "";
  const origMin = hasOrigMin ? Number(body.origMinutes) : NaN;

  const values = sheet.getDataRange().getValues();
  for (let i = values.length - 1; i >= 1; i--) {
    const r = values[i];
    if (!matchTimeRow_(r, tz, origTs, origMs, origAct, hasOrigMin, origMin)) continue;

    let nextDate = body.date ? String(body.date).trim().slice(0, 10) : fmtDate_(r[0], tz);
    let nextIso = "";
    if (body.timestamp) {
      const dt = new Date(body.timestamp);
      nextIso = isFinite(dt.getTime()) ? Utilities.formatDate(dt, tz, "yyyy-MM-dd'T'HH:mm:ssXXX") : String(body.timestamp);
      if (!body.date && isFinite(dt.getTime())) nextDate = Utilities.formatDate(dt, tz, "yyyy-MM-dd");
    } else if (body.time && /^\d{2}:\d{2}$/.test(String(body.time).trim())) {
      nextIso = nextDate + "T" + String(body.time).trim() + ":00" + tzOffsetStr;
    } else {
      nextIso = fmtIso_(r[1], tz);
    }

    const nextSource = body.source !== undefined ? String(body.source) : String(r[4] || "PWA");
    const nextNote = body.note !== undefined ? String(body.note) : String(r[5] || "");
    sheet.getRange(i + 1, 1, 1, 6).setValues([[nextDate, nextIso, activity, minutes, nextSource, nextNote]]);

    return jsonOut_({
      ok: true,
      entry: {
        date: nextDate,
        timestamp: nextIso,
        activity: activity,
        minutes: minutes,
        source: nextSource,
        note: nextNote
      }
    });
  }
  return jsonOut_({ ok: false, error: "Entry not found" });
}

function handleDeleteTime_(body) {
  const targetTs = String(body.timestamp || "").trim();
  if (!targetTs) {
    return jsonOut_({ ok: false, error: "Missing timestamp" });
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("time_days");
  if (!sheet || sheet.getLastRow() <= 1) {
    return jsonOut_({ ok: false, error: "Sheet 'time_days' empty or not found" });
  }
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const targetMs = Date.parse(targetTs);
  const filterActivity = body.activity ? String(body.activity).trim() : "";
  const hasMinutes = body.minutes !== undefined && body.minutes !== null && body.minutes !== "";
  const filterMinutes = hasMinutes ? Number(body.minutes) : NaN;

  const values = sheet.getDataRange().getValues();
  for (let i = values.length - 1; i >= 1; i--) {
    if (!matchTimeRow_(values[i], tz, targetTs, targetMs, filterActivity, hasMinutes, filterMinutes)) continue;
    sheet.deleteRow(i + 1);
    return jsonOut_({ ok: true, deleted: true, timestamp: targetTs });
  }
  return jsonOut_({ ok: false, error: "Entry not found" });
}

// ---------- AI sessions & usage (one block of rows per computer) ----------

const AI_SESSION_KEEP_DAYS = 3;
const AI_USAGE_KEEP_DAYS = 14;

/**
 * Each computer pushes only what it can see locally and tags it with body.machine
 * ("Mac", "Windows", "Windows WSL", ...). A push replaces the rows of that computer
 * and leaves the others alone. Untagged rows come from the old single-computer
 * version and are dropped on the first push.
 */
function handleSyncAgents_(body) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    return jsonOut_({ ok: false, error: "Busy: another computer is syncing, try again" });
  }
  try {
    return syncAgentsLocked_(body);
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function syncAgentsLocked_(body) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const rows = Array.isArray(body.rows) ? body.rows : [];
  const usage = Array.isArray(body.usage) ? body.usage : [];
  const machine = String(body.machine || "").trim();
  const nowMs = Date.now();

  const sessSheet = ss.getSheetByName("ai_sessions");
  let totalSessions = 0;
  if (sessSheet) {
    const kept = keepOtherMachines_(sessSheet, 15, machine).filter(function (r) {
      const last = new Date(fmtIso_(r[7], tz)).getTime();
      return isFinite(last) && nowMs - last <= AI_SESSION_KEEP_DAYS * 86400000;
    }).map(function (r) {
      r[7] = fmtIso_(r[7], tz);
      r[13] = fmtIso_(r[13], tz);
      // A computer that went to sleep cannot update its own status any more.
      if (r[5] === "进行中" && nowMs - new Date(r[7]).getTime() > 40 * 60000) r[5] = "空闲";
      return r;
    });
    const mine = rows.map(function (r) {
      return [
        r.id || "",
        r.title || "",
        r.project || "",
        r.agent || "",
        r.model || "",
        r.status || "",
        r.parent || "",
        r.lastActive || "",
        Number(r.stepsDone || 0),
        Number(r.stepsTotal || 0),
        r.current || "",
        r.lastDone || "",
        r.next || "",
        r.snapshotAt || "",
        machine
      ];
    });
    const out = mine.concat(kept).sort(function (a, b) {
      return new Date(b[7]).getTime() - new Date(a[7]).getTime();
    });
    writeMachineRows_(sessSheet, 15, out);
    totalSessions = out.length;
  }

  const usageSheet = ss.getSheetByName("ai_usage");
  let totalUsage = 0;
  if (usageSheet) {
    const oldest = Utilities.formatDate(new Date(nowMs - AI_USAGE_KEEP_DAYS * 86400000), tz, "yyyy-MM-dd");
    const kept = keepOtherMachines_(usageSheet, 7, machine).map(function (r) {
      return [fmtDate_(r[0], tz), String(r[1] || ""), Number(r[2]) || 0, Number(r[3]) || 0, Number(r[4]) || 0, "", r[6]];
    }).filter(function (r) {
      return r[0].toLowerCase() !== "total" && r[0] >= oldest;
    });
    const mine = usage.map(function (u) {
      return [u.date || "", u.model || "", Number(u.input || 0), Number(u.output || 0), Number(u.cacheRead || 0), "", machine];
    });
    const out = mine.concat(kept).sort(function (a, b) {
      return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : String(a[1]).localeCompare(String(b[1]));
    });
    totalUsage = out.length;
    out.forEach(function (r, idx) {
      const n = idx + 2;
      r[5] = `=C${n}+D${n}+E${n}`;
    });
    if (out.length > 0) {
      const last = out.length + 1;
      out.push([
        "Total",
        "",
        `=SUM(C2:C${last})`,
        `=SUM(D2:D${last})`,
        `=SUM(E2:E${last})`,
        `=SUM(F2:F${last})`,
        ""
      ]);
    }
    writeMachineRows_(usageSheet, 7, out);
  }

  const quotaItems = Array.isArray(body.quota) ? body.quota : [];
  let savedQuotaCount = 0;
  if (quotaItems.length > 0) {
    const normalizedQuota = quotaItems.map(function (q) {
      if (!q || typeof q !== "object") return q;
      const copy = Object.assign({}, q);
      if (!copy.provider) copy.provider = "Claude";
      if (!copy.snapshotAt && body.snapshotAt) copy.snapshotAt = body.snapshotAt;
      return copy;
    });
    savedQuotaCount = upsertQuotaRows_(ss, tz, normalizedQuota).length;
  }

  return jsonOut_({
    ok: true,
    machine: machine,
    sessions: rows.length,
    usage_rows: usage.length,
    quota_rows: savedQuotaCount,
    total_sessions: totalSessions,
    total_usage_rows: totalUsage,
    snapshotAt: body.snapshotAt || new Date().toISOString()
  });
}

/** Rows tagged with a different computer; the tag sits in the last of `width` columns. */
function keepOtherMachines_(sheet, width, machine) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2 || sheet.getMaxColumns() < width) return [];
  return sheet.getRange(2, 1, lastRow - 1, width).getValues().filter(function (r) {
    const m = String(r[width - 1] || "").trim();
    return m && m !== machine;
  });
}

function writeMachineRows_(sheet, width, out) {
  const cols = sheet.getMaxColumns();
  if (cols < width) sheet.insertColumnsAfter(cols, width - cols);
  sheet.getRange(1, width).setValue("machine");
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) sheet.getRange(2, 1, lastRow - 1, width).clearContent();
  if (out.length > 0) sheet.getRange(2, 1, out.length, width).setValues(out);
}

function handleUpsertGoal_(body) {
  const activity = String(body.activity || "").trim();
  const minutes = Math.round(Number(body.minutes));
  if (!activity || !isFinite(minutes) || minutes <= 0) {
    return jsonOut_({ ok: false, error: "Invalid goal activity or minutes" });
  }
  const period = String(body.period || "").trim().toLowerCase() === "week" ? "week" : "day";
  const kind = String(body.kind || "").trim().toLowerCase() === "max" ? "max" : "min";

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const sheet = getOrCreateSheet_(ss, "time_goals", ["id", "activity", "period", "kind", "minutes", "since"]);

  const todayStr = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  const since = /^\d{4}-\d{2}-\d{2}$/.test(String(body.since || "").trim())
    ? String(body.since).trim()
    : todayStr;
  const goalId = String(body.id || "").trim() || ("g_" + Date.now());

  const values = sheet.getDataRange().getValues();
  const info = buildGoalColMap_(values);
  const m = info.map;
  const numCols = Math.max(values[0] ? values[0].length : 0, 6);

  let matchRow = -1;
  for (let i = info.startRow; i < values.length; i++) {
    const r = values[i];
    const rowId = m.id !== undefined ? String(r[m.id] || "").trim() : ("row_" + (i + 1));
    if (body.id && (rowId === goalId || ("row_" + (i + 1)) === goalId)) {
      matchRow = i + 1;
      break;
    }
    if (!body.id) {
      const rAct = m.activity !== undefined ? String(r[m.activity] || "").trim().toLowerCase() : "";
      const rPer = m.period !== undefined && String(r[m.period] || "").trim().toLowerCase() === "week" ? "week" : "day";
      const rKnd = m.kind !== undefined && String(r[m.kind] || "").trim().toLowerCase() === "max" ? "max" : "min";
      if (rAct === activity.toLowerCase() && rPer === period && rKnd === kind) {
        matchRow = i + 1;
        break;
      }
    }
  }

  const buildRow = (existing) => {
    const row = existing ? existing.slice() : new Array(numCols).fill("");
    while (row.length < numCols) row.push("");
    if (m.id !== undefined) row[m.id] = goalId;
    if (m.activity !== undefined) row[m.activity] = activity;
    if (m.period !== undefined) row[m.period] = period;
    if (m.kind !== undefined) row[m.kind] = kind;
    if (m.minutes !== undefined) row[m.minutes] = minutes;
    if (m.since !== undefined) row[m.since] = since;
    return row;
  };

  if (matchRow > 0) {
    sheet.getRange(matchRow, 1, 1, numCols).setValues([buildRow(values[matchRow - 1])]);
  } else {
    sheet.appendRow(buildRow(null));
  }

  return jsonOut_({
    ok: true,
    goal: { id: goalId, activity: activity, period: period, kind: kind, minutes: minutes, since: since }
  });
}

function handleDeleteGoal_(body) {
  const targetId = String(body.id || "").trim();
  const targetAct = String(body.activity || "").trim().toLowerCase();
  const targetPeriod = String(body.period || "").trim().toLowerCase() === "week" ? "week" : "day";
  const targetKind = String(body.kind || "").trim().toLowerCase() === "max" ? "max" : "min";

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("time_goals");
  if (!sheet || sheet.getLastRow() === 0) {
    return jsonOut_({ ok: false, error: "Sheet 'time_goals' empty or not found" });
  }
  const values = sheet.getDataRange().getValues();
  const info = buildGoalColMap_(values);
  const m = info.map;

  for (let i = values.length - 1; i >= info.startRow; i--) {
    const r = values[i];
    const rowId = m.id !== undefined ? String(r[m.id] || "").trim() : ("row_" + (i + 1));
    if (targetId && (rowId === targetId || ("row_" + (i + 1)) === targetId)) {
      sheet.deleteRow(i + 1);
      return jsonOut_({ ok: true, deleted: true, id: targetId });
    }
    if (!targetId && targetAct) {
      const rAct = m.activity !== undefined ? String(r[m.activity] || "").trim().toLowerCase() : "";
      const rPer = m.period !== undefined && String(r[m.period] || "").trim().toLowerCase() === "week" ? "week" : "day";
      const rKnd = m.kind !== undefined && String(r[m.kind] || "").trim().toLowerCase() === "max" ? "max" : "min";
      if (rAct === targetAct && rPer === targetPeriod && rKnd === targetKind) {
        sheet.deleteRow(i + 1);
        return jsonOut_({ ok: true, deleted: true, id: rowId });
      }
    }
  }
  return jsonOut_({ ok: false, error: "Goal not found" });
}

function handleUpsertActivity_(body) {
  const name = String(body.name || "").trim();
  if (!name) return jsonOut_({ ok: false, error: "Missing activity name" });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = getOrCreateSheet_(ss, "time_activities", [
    "id", "name", "emoji", "color", "category", "categoryLabel", "categoryColor", "aliases"
  ]);
  const act = {
    id: String(body.id || "").trim() || ("act_" + Date.now()),
    name: name,
    emoji: String(body.emoji || "✨").trim(),
    color: String(body.color || "#6fd6e8").trim(),
    category: String(body.category || "work").trim().toLowerCase(),
    categoryLabel: String(body.categoryLabel || "").trim(),
    categoryColor: String(body.categoryColor || "").trim(),
    aliases: String(body.aliases || "").trim()
  };

  const vals = sheet.getDataRange().getValues();
  let matchRow = -1;
  for (let i = 1; i < vals.length; i++) {
    const rid = String(vals[i][0] || "").trim();
    const rname = String(vals[i][1] || "").trim().toLowerCase();
    if ((body.id && (rid === act.id || ("act_row_" + (i + 1)) === act.id)) || rname === act.name.toLowerCase()) {
      matchRow = i + 1;
      break;
    }
  }
  const rowArr = [act.id, act.name, act.emoji, act.color, act.category, act.categoryLabel, act.categoryColor, act.aliases];
  if (matchRow > 0) {
    sheet.getRange(matchRow, 1, 1, 8).setValues([rowArr]);
  } else {
    sheet.appendRow(rowArr);
  }
  return jsonOut_({ ok: true, activity: act });
}

function handleDeleteActivity_(body) {
  const targetId = String(body.id || "").trim();
  const targetName = String(body.name || "").trim().toLowerCase();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("time_activities");
  if (!sheet || sheet.getLastRow() <= 1) return jsonOut_({ ok: false, error: "Activity not found" });
  const vals = sheet.getDataRange().getValues();
  for (let i = vals.length - 1; i >= 1; i--) {
    const rid = String(vals[i][0] || "").trim() || ("act_row_" + (i + 1));
    const rname = String(vals[i][1] || "").trim().toLowerCase();
    if ((targetId && rid === targetId) || (targetName && rname === targetName)) {
      sheet.deleteRow(i + 1);
      return jsonOut_({ ok: true, deleted: true });
    }
  }
  return jsonOut_({ ok: false, error: "Activity not found" });
}

function handleUpsertRoutine_(body) {
  const title = String(body.title || "").trim();
  if (!title) return jsonOut_({ ok: false, error: "Missing routine title" });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const sheet = getOrCreateSheet_(ss, "routines", ["id", "title", "activity", "defaultMinutes", "lastDoneDate"]);
  const rt = {
    id: String(body.id || "").trim() || ("rt_" + Date.now()),
    title: title,
    activity: String(body.activity || "").trim(),
    defaultMinutes: Math.max(1, Math.round(Number(body.defaultMinutes || 15))),
    lastDoneDate: body.lastDoneDate ? fmtDate_(body.lastDoneDate, tz) : ""
  };
  const vals = sheet.getDataRange().getValues();
  let matchRow = -1;
  for (let i = 1; i < vals.length; i++) {
    const rid = String(vals[i][0] || "").trim() || ("rt_row_" + (i + 1));
    if (body.id && rid === rt.id) { matchRow = i + 1; break; }
  }
  const rowArr = [rt.id, rt.title, rt.activity, rt.defaultMinutes, rt.lastDoneDate];
  if (matchRow > 0) sheet.getRange(matchRow, 1, 1, 5).setValues([rowArr]);
  else sheet.appendRow(rowArr);
  return jsonOut_({ ok: true, routine: rt });
}

function handleToggleRoutine_(body) {
  const targetId = String(body.id || "").trim();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const sheet = ss.getSheetByName("routines");
  if (!sheet || sheet.getLastRow() <= 1) return jsonOut_({ ok: false, error: "Routine not found" });
  const doneDate = body.doneDate ? fmtDate_(body.doneDate, tz) : "";
  const vals = sheet.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    const rid = String(vals[i][0] || "").trim() || ("rt_row_" + (i + 1));
    if (rid === targetId) {
      sheet.getRange(i + 1, 5).setValue(doneDate);
      return jsonOut_({ ok: true, id: targetId, lastDoneDate: doneDate });
    }
  }
  return jsonOut_({ ok: false, error: "Routine not found" });
}

function handleDeleteRoutine_(body) {
  const targetId = String(body.id || "").trim();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("routines");
  if (!sheet || sheet.getLastRow() <= 1) return jsonOut_({ ok: false, error: "Routine not found" });
  const vals = sheet.getDataRange().getValues();
  for (let i = vals.length - 1; i >= 1; i--) {
    const rid = String(vals[i][0] || "").trim() || ("rt_row_" + (i + 1));
    if (rid === targetId) {
      sheet.deleteRow(i + 1);
      return jsonOut_({ ok: true, deleted: true });
    }
  }
  return jsonOut_({ ok: false, error: "Routine not found" });
}

function handleUpsertTodo_(body) {
  const title = String(body.title || "").trim();
  if (!title) return jsonOut_({ ok: false, error: "Missing todo title" });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const tzOffsetStr = Utilities.formatDate(new Date(), tz, "XXX");
  const sheet = getOrCreateSheet_(ss, "todos", [
    "id", "title", "dueDate", "dueTime", "activity", "done", "calendarEventId", "createdAt"
  ]);

  const todo = {
    id: String(body.id || "").trim() || ("td_" + Date.now()),
    title: title,
    dueDate: String(body.dueDate || "").trim().slice(0, 10),
    dueTime: String(body.dueTime || "").trim().slice(0, 5),
    activity: String(body.activity || "").trim(),
    done: Boolean(body.done),
    calendarEventId: String(body.calendarEventId || "").trim(),
    createdAt: String(body.createdAt || "").trim() || Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'HH:mm:ssXXX")
  };

  let calendarWarning = "";
  if (body.addCalendarReminder === true && !todo.calendarEventId && /^\d{4}-\d{2}-\d{2}$/.test(todo.dueDate) && /^\d{2}:\d{2}$/.test(todo.dueTime)) {
    try {
      const cal = CalendarApp.getDefaultCalendar();
      if (cal) {
        const start = new Date(todo.dueDate + "T" + todo.dueTime + ":00" + tzOffsetStr);
        const end = new Date(start.getTime() + 30 * 60000);
        const ev = cal.createEvent("📌 " + todo.title, start, end, {
          description: todo.activity ? ("Workflow Hub · Activity: " + todo.activity) : "Workflow Hub Todo Reminder"
        });
        ev.addPopupReminder(0);
        ev.addPopupReminder(10);
        todo.calendarEventId = ev.getId();
      }
    } catch (err) {
      calendarWarning = "待办已保存，但推送 Google 日历提醒失败：" + String(err);
    }
  }

  const vals = sheet.getDataRange().getValues();
  let matchRow = -1;
  for (let i = 1; i < vals.length; i++) {
    const rid = String(vals[i][0] || "").trim() || ("td_row_" + (i + 1));
    if (body.id && rid === todo.id) { matchRow = i + 1; break; }
  }
  const rowArr = [todo.id, todo.title, todo.dueDate, todo.dueTime, todo.activity, todo.done, todo.calendarEventId, todo.createdAt];
  if (matchRow > 0) sheet.getRange(matchRow, 1, 1, 8).setValues([rowArr]);
  else sheet.appendRow(rowArr);

  return jsonOut_({ ok: true, todo: todo, calendarWarning: calendarWarning });
}

function handleToggleTodo_(body) {
  const targetId = String(body.id || "").trim();
  const done = Boolean(body.done);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("todos");
  if (!sheet || sheet.getLastRow() <= 1) return jsonOut_({ ok: false, error: "Todo not found" });
  const vals = sheet.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) {
    const rid = String(vals[i][0] || "").trim() || ("td_row_" + (i + 1));
    if (rid === targetId) {
      sheet.getRange(i + 1, 6).setValue(done);
      return jsonOut_({ ok: true, id: targetId, done: done });
    }
  }
  return jsonOut_({ ok: false, error: "Todo not found" });
}

function handleDeleteTodo_(body) {
  const targetId = String(body.id || "").trim();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("todos");
  if (!sheet || sheet.getLastRow() <= 1) return jsonOut_({ ok: false, error: "Todo not found" });
  const vals = sheet.getDataRange().getValues();
  for (let i = vals.length - 1; i >= 1; i--) {
    const rid = String(vals[i][0] || "").trim() || ("td_row_" + (i + 1));
    if (rid === targetId) {
      sheet.deleteRow(i + 1);
      return jsonOut_({ ok: true, deleted: true });
    }
  }
  return jsonOut_({ ok: false, error: "Todo not found" });
}

function makeImportKey_(dateStr, isoStr, activity, minutes) {
  const ms = Date.parse(isoStr);
  const secKey = isFinite(ms) ? String(Math.round(ms / 1000)) : String(isoStr || "").trim();
  return dateStr + "|" + secKey + "|" + String(activity || "").trim().toLowerCase() + "|" + Math.round(Number(minutes) || 0);
}

function handleImportTimeBatch_(body) {
  const entries = Array.isArray(body.entries) ? body.entries : null;
  if (!entries) {
    return jsonOut_({ ok: false, error: "Invalid entries array" });
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = getOrCreateSheet_(ss, "time_days", ["date", "timestamp", "activity", "minutes", "source", "note"]);
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";

  const existingKeys = new Set();
  if (sheet.getLastRow() > 1) {
    const vals = sheet.getDataRange().getValues();
    for (let i = 1; i < vals.length; i++) {
      const r = vals[i];
      const dStr = fmtDate_(r[0], tz);
      const tStr = fmtIso_(r[1], tz);
      const act = String(r[2] || "").trim();
      const mins = Math.round(Number(r[3]) || 0);
      if (dStr && act && mins > 0) {
        existingKeys.add(makeImportKey_(dStr, tStr, act, mins));
      }
    }
  }

  const toAppend = [];
  let skipped = 0;
  for (let i = 0; i < entries.length; i++) {
    const item = entries[i] || {};
    const act = String(item.activity || "").trim();
    const mins = Math.round(Number(item.minutes));
    if (!act || !isFinite(mins) || mins <= 0) {
      skipped++;
      continue;
    }
    const rawTs = item.timestamp || item.at || "";
    const dt = rawTs ? new Date(rawTs) : new Date();
    const isoStr = isFinite(dt.getTime())
      ? Utilities.formatDate(dt, tz, "yyyy-MM-dd'T'HH:mm:ssXXX")
      : String(rawTs || "");
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || "").trim())
      ? String(item.date).trim()
      : (isFinite(dt.getTime()) ? Utilities.formatDate(dt, tz, "yyyy-MM-dd") : "");
    if (!dateStr) {
      skipped++;
      continue;
    }

    const key = makeImportKey_(dateStr, isoStr, act, mins);
    if (existingKeys.has(key)) {
      skipped++;
      continue;
    }
    existingKeys.add(key);
    const source = String(item.source || "Claude Export");
    const note = String(item.note || "");
    toAppend.push([dateStr, isoStr, act, mins, source, note]);
  }

  if (toAppend.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, 6).setValues(toAppend);
  }

  return jsonOut_({
    ok: true,
    imported: toAppend.length,
    skipped: skipped
  });
}

// ---------- Google Calendar CRUD (Calendar.gs protocol) ----------

function parseYmdInTz_(ymdStr, tz) {
  const s = String(ymdStr || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  try {
    const parsed = Utilities.parseDate(s, tz, "yyyy-MM-dd");
    if (parsed && isFinite(parsed.getTime())) return parsed;
  } catch (err) {
    // fallback below
  }
  const tzOffsetStr = Utilities.formatDate(new Date(), tz, "XXX");
  const dt = new Date(s + "T00:00:00" + tzOffsetStr);
  return isFinite(dt.getTime()) ? dt : null;
}

function serializeCalEvent_(ev, tz) {
  const allDay = ev.isAllDayEvent();
  let start = "";
  let end = "";
  if (allDay) {
    const sDt = ev.getAllDayStartDate();
    const eDt = ev.getAllDayEndDate();
    start = Utilities.formatDate(sDt, tz, "yyyy-MM-dd");
    end = eDt ? Utilities.formatDate(eDt, tz, "yyyy-MM-dd") : "";
    if (!end || end <= start) {
      const nextDt = new Date(sDt.getTime() + 86400000);
      end = Utilities.formatDate(nextDt, tz, "yyyy-MM-dd");
    }
  } else {
    start = ev.getStartTime().toISOString();
    end = ev.getEndTime().toISOString();
  }
  return {
    id: ev.getId(),
    title: ev.getTitle() || "(无标题)",
    start: start,
    end: end,
    allDay: allDay,
    cal: "Google",
    location: ev.getLocation() || "",
    description: ev.getDescription() || "",
    recurring: Boolean(ev.isRecurringEvent())
  };
}

function handleGetCalendar_(params) {
  try {
    const cal = CalendarApp.getDefaultCalendar();
    if (!cal) {
      return jsonOut_({ ok: false, source: "calendar_gs", error: "Default Google Calendar not found" });
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const tz = cal.getTimeZone() || (ss ? ss.getSpreadsheetTimeZone() : "") || "Asia/Tokyo";
    const now = new Date();
    const defaultFrom = Utilities.formatDate(new Date(now.getTime() - 28 * 86400000), tz, "yyyy-MM-dd");
    const defaultTo = Utilities.formatDate(new Date(now.getTime() + 63 * 86400000), tz, "yyyy-MM-dd");
    const fromStr = /^\d{4}-\d{2}-\d{2}$/.test(String(params.from || "").trim())
      ? String(params.from).trim()
      : defaultFrom;
    const toStr = /^\d{4}-\d{2}-\d{2}$/.test(String(params.to || "").trim())
      ? String(params.to).trim()
      : defaultTo;

    const fromBase = parseYmdInTz_(fromStr, tz) || new Date(now.getTime() - 28 * 86400000);
    const toBase = parseYmdInTz_(toStr, tz) || new Date(now.getTime() + 63 * 86400000);
    const startDt = new Date(fromBase.getTime() - 86400000);
    const endDt = new Date(toBase.getTime() + 2 * 86400000);

    const rawEvents = cal.getEvents(startDt, endDt);
    const events = [];
    for (let i = 0; i < rawEvents.length; i++) {
      events.push(serializeCalEvent_(rawEvents[i], tz));
    }
    events.sort((a, b) => String(a.start).localeCompare(String(b.start)));

    return jsonOut_({
      ok: true,
      source: "calendar_gs",
      calendar: cal.getName() || "Google",
      timeZone: tz,
      events: events
    });
  } catch (err) {
    return jsonOut_({ ok: false, source: "calendar_gs", error: String(err) });
  }
}

function handleCreateEvent_(body) {
  const title = String(body.title || "").trim();
  if (!title) {
    return jsonOut_({ ok: false, error: "Missing event title" });
  }
  const cal = CalendarApp.getDefaultCalendar();
  if (!cal) {
    return jsonOut_({ ok: false, error: "Default Google Calendar not found" });
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = cal.getTimeZone() || (ss ? ss.getSpreadsheetTimeZone() : "") || "Asia/Tokyo";
  const scriptTz = Session.getScriptTimeZone() || tz;
  const opts = {
    location: String(body.location || "").trim(),
    description: String(body.description || "").trim()
  };

  let ev;
  if (Boolean(body.allDay)) {
    const dateStr = String(body.date || body.start || "").trim().slice(0, 10);
    const startDt = parseYmdInTz_(dateStr, scriptTz);
    if (!startDt) {
      return jsonOut_({ ok: false, error: "Invalid all-day date" });
    }
    const endStr = String(body.end || "").trim().slice(0, 10);
    const endDt = /^\d{4}-\d{2}-\d{2}$/.test(endStr) ? parseYmdInTz_(endStr, scriptTz) : null;
    if (endDt && endDt.getTime() > startDt.getTime() + 90000000) {
      ev = cal.createAllDayEvent(title, startDt, endDt, opts);
    } else {
      ev = cal.createAllDayEvent(title, startDt, opts);
    }
  } else {
    const startDt = new Date(body.start);
    const endDt = new Date(body.end);
    if (!isFinite(startDt.getTime()) || !isFinite(endDt.getTime()) || endDt.getTime() <= startDt.getTime()) {
      return jsonOut_({ ok: false, error: "Invalid event start/end time" });
    }
    ev = cal.createEvent(title, startDt, endDt, opts);
  }

  return jsonOut_({ ok: true, event: serializeCalEvent_(ev, tz) });
}

function handleUpdateEvent_(body) {
  const id = String(body.id || "").trim();
  const title = String(body.title || "").trim();
  if (!id || !title) {
    return jsonOut_({ ok: false, error: "Missing event id or title" });
  }
  const cal = CalendarApp.getDefaultCalendar();
  if (!cal) {
    return jsonOut_({ ok: false, error: "Default Google Calendar not found" });
  }
  const ev = cal.getEventById(id);
  if (!ev) {
    return jsonOut_({ ok: false, error: "Event not found" });
  }
  if (ev.isRecurringEvent()) {
    return jsonOut_({ ok: false, error: "Recurring events cannot be edited here" });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = cal.getTimeZone() || (ss ? ss.getSpreadsheetTimeZone() : "") || "Asia/Tokyo";
  const scriptTz = Session.getScriptTimeZone() || tz;
  const location = String(body.location || "").trim();
  const description = String(body.description || "").trim();

  if (Boolean(body.allDay)) {
    const dateStr = String(body.date || body.start || "").trim().slice(0, 10);
    const startDt = parseYmdInTz_(dateStr, scriptTz);
    if (!startDt) {
      return jsonOut_({ ok: false, error: "Invalid all-day date" });
    }
    const endStr = String(body.end || "").trim().slice(0, 10);
    const endDt = /^\d{4}-\d{2}-\d{2}$/.test(endStr) ? parseYmdInTz_(endStr, scriptTz) : null;
    if (endDt && endDt.getTime() > startDt.getTime() + 90000000) {
      ev.setAllDayDates(startDt, endDt);
    } else {
      ev.setAllDayDate(startDt);
    }
  } else {
    const startDt = new Date(body.start);
    const endDt = new Date(body.end);
    if (!isFinite(startDt.getTime()) || !isFinite(endDt.getTime()) || endDt.getTime() <= startDt.getTime()) {
      return jsonOut_({ ok: false, error: "Invalid event start/end time" });
    }
    ev.setTime(startDt, endDt);
  }

  ev.setTitle(title);
  ev.setLocation(location);
  ev.setDescription(description);

  return jsonOut_({ ok: true, event: serializeCalEvent_(ev, tz) });
}

function handleDeleteEvent_(body) {
  const id = String(body.id || "").trim();
  if (!id) {
    return jsonOut_({ ok: false, error: "Missing event id" });
  }
  const cal = CalendarApp.getDefaultCalendar();
  if (!cal) {
    return jsonOut_({ ok: false, error: "Default Google Calendar not found" });
  }
  const ev = cal.getEventById(id);
  if (!ev) {
    return jsonOut_({ ok: false, error: "Event not found" });
  }
  if (ev.isRecurringEvent()) {
    return jsonOut_({ ok: false, error: "Recurring events cannot be deleted here" });
  }
  ev.deleteEvent();
  return jsonOut_({ ok: true, deleted: true, id: id });
}

function authorizeCalendar() {
  const cal = CalendarApp.getDefaultCalendar();
  const name = cal ? cal.getName() : "(none)";
  Logger.log("Authorized calendar: " + name);
  return name;
}

// ---------- Money, Budgets & Live CNY/JPY FX Rate ----------

function getFxRate_(forceRefresh) {
  const CACHE_KEY = "FX_CNY_JPY_V1";
  const PROP_KEY = "FX_CNY_JPY_JSON";
  const cache = CacheService.getScriptCache();
  const props = PropertiesService.getScriptProperties();

  if (!forceRefresh) {
    try {
      const cachedRaw = cache.get(CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached && isFinite(Number(cached.cnyToJpy)) && Number(cached.cnyToJpy) > 5 && Number(cached.cnyToJpy) < 100) {
          return cached;
        }
      }
    } catch (err) {
      // ignore cache parse error
    }
  }

  let rate = 0;
  let source = "";
  try {
    const resp = UrlFetchApp.fetch("https://open.er-api.com/v6/latest/CNY", { muteHttpExceptions: true });
    if (resp.getResponseCode() >= 200 && resp.getResponseCode() < 300) {
      const data = JSON.parse(resp.getContentText());
      const jpy = data && data.rates ? Number(data.rates.JPY) : 0;
      if (isFinite(jpy) && jpy > 5 && jpy < 100) {
        rate = Math.round(jpy * 10000) / 10000;
        source = "open.er-api.com";
      }
    }
  } catch (err) {
    // try fallback
  }

  if (!rate) {
    try {
      const resp2 = UrlFetchApp.fetch("https://api.frankfurter.app/latest?from=CNY&to=JPY", { muteHttpExceptions: true });
      if (resp2.getResponseCode() >= 200 && resp2.getResponseCode() < 300) {
        const data2 = JSON.parse(resp2.getContentText());
        const jpy2 = data2 && data2.rates ? Number(data2.rates.JPY) : 0;
        if (isFinite(jpy2) && jpy2 > 5 && jpy2 < 100) {
          rate = Math.round(jpy2 * 10000) / 10000;
          source = "frankfurter.app";
        }
      }
    } catch (err) {
      // fall back to stored value
    }
  }

  if (rate > 0) {
    const out = {
      cnyToJpy: rate,
      updatedAt: new Date().toISOString(),
      source: source
    };
    try {
      const serialized = JSON.stringify(out);
      cache.put(CACHE_KEY, serialized, 21600);
      props.setProperty(PROP_KEY, serialized);
    } catch (err) {
      // ignore
    }
    return out;
  }

  try {
    const savedRaw = props.getProperty(PROP_KEY);
    if (savedRaw) {
      const saved = JSON.parse(savedRaw);
      if (saved && isFinite(Number(saved.cnyToJpy)) && Number(saved.cnyToJpy) > 5) {
        return saved;
      }
    }
  } catch (err) {
    // ignore
  }

  return { cnyToJpy: 21.5, updatedAt: "", source: "fallback" };
}

function readExpenses_(ss, tz) {
  const sheet = ss.getSheetByName("expenses");
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const vals = sheet.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    const id = String(r[0] || "").trim() || ("exp_row_" + (i + 1));
    const amount = Number(r[4]);
    if (!isFinite(amount) || amount <= 0) continue;
    const flow = String(r[3] || "out").trim().toLowerCase() === "in" ? "in" : "out";
    const currency = String(r[5] || "JPY").trim().toUpperCase() === "CNY" ? "CNY" : "JPY";
    const rate = Number(r[6]);
    const validRate = isFinite(rate) && rate > 5 && rate < 100 ? rate : 21.5;
    let amountJpy = Number(r[7]);
    let amountCny = Number(r[8]);
    if (!isFinite(amountJpy) || amountJpy <= 0) {
      amountJpy = currency === "JPY" ? Math.round(amount) : Math.round(amount * validRate);
    }
    if (!isFinite(amountCny) || amountCny <= 0) {
      amountCny = currency === "CNY" ? Math.round(amount * 100) / 100 : Math.round((amount / validRate) * 100) / 100;
    }
    out.push({
      id: id,
      date: fmtDate_(r[1], tz),
      timestamp: fmtIso_(r[2], tz),
      flow: flow,
      amount: amount,
      currency: currency,
      rateCnyToJpy: validRate,
      amountJpy: amountJpy,
      amountCny: amountCny,
      category: String(r[9] || (flow === "in" ? "收入" : "其他")).trim(),
      note: String(r[10] || "").trim(),
      source: String(r[11] || "PWA").trim(),
      accountId: String(r[12] || "").trim(),
      accountName: String(r[13] || "").trim()
    });
  }
  return out;
}

function readBudgets_(ss) {
  const sheet = ss.getSheetByName("budgets");
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const vals = sheet.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    const id = String(r[0] || "").trim() || ("bdg_row_" + (i + 1));
    const category = String(r[1] || "").trim();
    const amount = Number(r[2]);
    if (!category || !isFinite(amount) || amount <= 0) continue;
    const currency = String(r[3] || "JPY").trim().toUpperCase() === "CNY" ? "CNY" : "JPY";
    out.push({
      id: id,
      category: category,
      amount: amount,
      currency: currency
    });
  }
  return out;
}

function handleUpsertExpense_(body) {
  const rawAmt = Number(body.amount);
  if (!isFinite(rawAmt) || rawAmt <= 0) {
    return jsonOut_({ ok: false, error: "Invalid expense amount" });
  }
  const flow = String(body.flow || "out").trim().toLowerCase() === "in" ? "in" : "out";
  const currency = String(body.currency || "JPY").trim().toUpperCase() === "CNY" ? "CNY" : "JPY";
  const amount = currency === "JPY" ? Math.round(rawAmt) : Math.round(rawAmt * 100) / 100;
  const category = String(body.category || (flow === "in" ? "收入" : "其他")).trim();

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const sheet = getOrCreateSheet_(ss, "expenses", [
    "id", "date", "timestamp", "flow", "amount", "currency",
    "rateCnyToJpy", "amountJpy", "amountCny", "category", "note", "source",
    "accountId", "accountName"
  ]);
  if (sheet.getLastRow() >= 1 && sheet.getLastColumn() < 14) {
    sheet.getRange(1, 13, 1, 2).setValues([["accountId", "accountName"]]);
  }

  const targetId = String(body.id || "").trim();
  const vals = sheet.getDataRange().getValues();
  let matchRow = -1;
  let existingRow = null;
  if (targetId) {
    for (let i = 1; i < vals.length; i++) {
      const rid = String(vals[i][0] || "").trim() || ("exp_row_" + (i + 1));
      if (rid === targetId) {
        matchRow = i + 1;
        existingRow = vals[i];
        break;
      }
    }
  }

  let rate = 0;
  if (existingRow && !body.forceRate) {
    const prevRate = Number(existingRow[6]);
    if (isFinite(prevRate) && prevRate > 5 && prevRate < 100) rate = prevRate;
  }
  if (!rate) {
    const bodyRate = Number(body.rateCnyToJpy);
    if (isFinite(bodyRate) && bodyRate > 5 && bodyRate < 100) rate = bodyRate;
  }
  if (!rate) {
    rate = getFxRate_(false).cnyToJpy;
  }
  rate = Math.round(rate * 10000) / 10000;

  const amountJpy = currency === "JPY" ? Math.round(amount) : Math.round(amount * rate);
  const amountCny = currency === "CNY" ? Math.round(amount * 100) / 100 : Math.round((amount / rate) * 100) / 100;

  const now = new Date();
  let dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || "").trim())
    ? String(body.date).trim()
    : "";
  let tsStr = "";
  if (body.timestamp) {
    const dt = new Date(body.timestamp);
    if (isFinite(dt.getTime())) {
      tsStr = Utilities.formatDate(dt, tz, "yyyy-MM-dd'T'HH:mm:ssXXX");
      if (!dateStr) dateStr = Utilities.formatDate(dt, tz, "yyyy-MM-dd");
    }
  }
  if (!tsStr && existingRow) {
    const oldDate = fmtDate_(existingRow[1], tz);
    if (!dateStr) dateStr = oldDate;
    if (dateStr === oldDate) {
      tsStr = fmtIso_(existingRow[2], tz);
    }
  }
  if (!dateStr) dateStr = Utilities.formatDate(now, tz, "yyyy-MM-dd");
  if (!tsStr) {
    const todayStr = Utilities.formatDate(now, tz, "yyyy-MM-dd");
    tsStr = dateStr === todayStr
      ? Utilities.formatDate(now, tz, "yyyy-MM-dd'T'HH:mm:ssXXX")
      : (dateStr + "T12:00:00" + Utilities.formatDate(now, tz, "XXX"));
  }

  const accountId = String(body.accountId !== undefined ? body.accountId : (existingRow ? (existingRow[12] || "") : "")).trim();
  const accountName = String(body.accountName !== undefined ? body.accountName : (existingRow ? (existingRow[13] || "") : "")).trim();

  const exp = {
    id: targetId || ("exp_" + Date.now()),
    date: dateStr,
    timestamp: tsStr,
    flow: flow,
    amount: amount,
    currency: currency,
    rateCnyToJpy: rate,
    amountJpy: amountJpy,
    amountCny: amountCny,
    category: category,
    note: String(body.note || "").trim(),
    source: String(body.source || (existingRow ? existingRow[11] : "PWA") || "PWA").trim(),
    accountId: accountId,
    accountName: accountName
  };

  const rowArr = [
    exp.id, exp.date, exp.timestamp, exp.flow, exp.amount, exp.currency,
    exp.rateCnyToJpy, exp.amountJpy, exp.amountCny, exp.category, exp.note, exp.source,
    exp.accountId, exp.accountName
  ];
  if (matchRow > 0) {
    sheet.getRange(matchRow, 1, 1, 14).setValues([rowArr]);
  } else {
    sheet.appendRow(rowArr);
  }
  return jsonOut_({ ok: true, expense: exp });
}

function handleDeleteExpense_(body) {
  const targetId = String(body.id || "").trim();
  if (!targetId) return jsonOut_({ ok: false, error: "Missing expense id" });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("expenses");
  if (!sheet || sheet.getLastRow() <= 1) return jsonOut_({ ok: false, error: "Expense not found" });
  const vals = sheet.getDataRange().getValues();
  for (let i = vals.length - 1; i >= 1; i--) {
    const rid = String(vals[i][0] || "").trim() || ("exp_row_" + (i + 1));
    if (rid === targetId) {
      sheet.deleteRow(i + 1);
      return jsonOut_({ ok: true, deleted: true, id: targetId });
    }
  }
  return jsonOut_({ ok: false, error: "Expense not found" });
}

function handleUpsertBudget_(body) {
  const category = String(body.category || "").trim();
  const rawAmt = Number(body.amount);
  if (!category || !isFinite(rawAmt) || rawAmt <= 0) {
    return jsonOut_({ ok: false, error: "Invalid budget category or amount" });
  }
  const currency = String(body.currency || "JPY").trim().toUpperCase() === "CNY" ? "CNY" : "JPY";
  const amount = currency === "JPY" ? Math.round(rawAmt) : Math.round(rawAmt * 100) / 100;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = getOrCreateSheet_(ss, "budgets", ["id", "category", "amount", "currency"]);
  const vals = sheet.getDataRange().getValues();
  const targetId = String(body.id || "").trim();
  let matchRow = -1;
  let existingId = "";

  for (let i = 1; i < vals.length; i++) {
    const rid = String(vals[i][0] || "").trim() || ("bdg_row_" + (i + 1));
    const rcat = String(vals[i][1] || "").trim().toLowerCase();
    if ((targetId && rid === targetId) || rcat === category.toLowerCase()) {
      matchRow = i + 1;
      existingId = rid;
      break;
    }
  }

  const budget = {
    id: targetId || existingId || ("bdg_" + Date.now()),
    category: category,
    amount: amount,
    currency: currency
  };
  const rowArr = [budget.id, budget.category, budget.amount, budget.currency];
  if (matchRow > 0) {
    sheet.getRange(matchRow, 1, 1, 4).setValues([rowArr]);
  } else {
    sheet.appendRow(rowArr);
  }
  return jsonOut_({ ok: true, budget: budget });
}

function handleDeleteBudget_(body) {
  const targetId = String(body.id || "").trim();
  const targetCat = String(body.category || "").trim().toLowerCase();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("budgets");
  if (!sheet || sheet.getLastRow() <= 1) return jsonOut_({ ok: false, error: "Budget not found" });
  const vals = sheet.getDataRange().getValues();
  for (let i = vals.length - 1; i >= 1; i--) {
    const rid = String(vals[i][0] || "").trim() || ("bdg_row_" + (i + 1));
    const rcat = String(vals[i][1] || "").trim().toLowerCase();
    if ((targetId && rid === targetId) || (targetCat && rcat === targetCat)) {
      sheet.deleteRow(i + 1);
      return jsonOut_({ ok: true, deleted: true });
    }
  }
  return jsonOut_({ ok: false, error: "Budget not found" });
}

function readAccounts_(ss, tz) {
  const sheet = ss.getSheetByName("accounts");
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const vals = sheet.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    const id = String(r[0] || "").trim() || ("acc_row_" + (i + 1));
    const name = String(r[1] || "").trim();
    const balance = Number(r[3]);
    if (!name || !isFinite(balance)) continue;
    const currency = String(r[4] || "JPY").trim().toUpperCase() === "CNY" ? "CNY" : "JPY";
    out.push({
      id: id,
      name: name,
      emoji: String(r[2] || "💳").trim(),
      balance: balance,
      currency: currency,
      updatedAt: fmtIso_(r[5], tz)
    });
  }
  return out;
}

function handleUpsertAccount_(body) {
  const name = String(body.name || "").trim();
  const rawBal = Number(body.balance);
  if (!name || !isFinite(rawBal)) {
    return jsonOut_({ ok: false, error: "Invalid account name or balance" });
  }
  const currency = String(body.currency || "JPY").trim().toUpperCase() === "CNY" ? "CNY" : "JPY";
  const balance = currency === "JPY" ? Math.round(rawBal) : Math.round(rawBal * 100) / 100;
  const emoji = String(body.emoji || "💳").trim() || "💳";

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const sheet = getOrCreateSheet_(ss, "accounts", ["id", "name", "emoji", "balance", "currency", "updatedAt"]);
  const vals = sheet.getDataRange().getValues();
  const targetId = String(body.id || "").trim();
  let matchRow = -1;
  let existingId = "";

  for (let i = 1; i < vals.length; i++) {
    const rid = String(vals[i][0] || "").trim() || ("acc_row_" + (i + 1));
    const rname = String(vals[i][1] || "").trim().toLowerCase();
    if ((targetId && rid === targetId) || rname === name.toLowerCase()) {
      matchRow = i + 1;
      existingId = rid;
      break;
    }
  }

  let updatedAt = "";
  if (body.updatedAt) {
    const dt = new Date(body.updatedAt);
    if (isFinite(dt.getTime())) updatedAt = Utilities.formatDate(dt, tz, "yyyy-MM-dd'T'HH:mm:ssXXX");
  }
  if (!updatedAt) {
    updatedAt = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'HH:mm:ssXXX");
  }

  const acc = {
    id: targetId || existingId || ("acc_" + Date.now()),
    name: name,
    emoji: emoji,
    balance: balance,
    currency: currency,
    updatedAt: updatedAt
  };
  const rowArr = [acc.id, acc.name, acc.emoji, acc.balance, acc.currency, acc.updatedAt];
  if (matchRow > 0) {
    sheet.getRange(matchRow, 1, 1, 6).setValues([rowArr]);
  } else {
    sheet.appendRow(rowArr);
  }
  return jsonOut_({ ok: true, account: acc });
}

function handleDeleteAccount_(body) {
  const targetId = String(body.id || "").trim();
  const targetName = String(body.name || "").trim().toLowerCase();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("accounts");
  if (!sheet || sheet.getLastRow() <= 1) return jsonOut_({ ok: false, error: "Account not found" });
  const vals = sheet.getDataRange().getValues();
  for (let i = vals.length - 1; i >= 1; i--) {
    const rid = String(vals[i][0] || "").trim() || ("acc_row_" + (i + 1));
    const rname = String(vals[i][1] || "").trim().toLowerCase();
    if ((targetId && rid === targetId) || (targetName && rname === targetName)) {
      sheet.deleteRow(i + 1);
      return jsonOut_({ ok: true, deleted: true });
    }
  }
  return jsonOut_({ ok: false, error: "Account not found" });
}

// ---------- AI Quotas (ai_quota) ----------

function readAiQuota_(ss, tz) {
  const sheet = ss.getSheetByName("ai_quota");
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const vals = sheet.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    const id = String(r[0] || "").trim() || ("q_row_" + (i + 1));
    const provider = String(r[1] || "").trim();
    const label = String(r[2] || "").trim();
    if (!provider || !label) continue;
    const rawPct = r[3];
    const rawUsed = r[4];
    const rawLimit = r[5];
    const pctNum = (rawPct === "" || rawPct === null || rawPct === undefined) ? null : Number(rawPct);
    const usedNum = (rawUsed === "" || rawUsed === null || rawUsed === undefined) ? null : Number(rawUsed);
    const limitNum = (rawLimit === "" || rawLimit === null || rawLimit === undefined) ? null : Number(rawLimit);
    out.push({
      id: id,
      provider: provider,
      label: label,
      percentUsed: isFinite(pctNum) && pctNum !== null ? pctNum : null,
      used: isFinite(usedNum) && usedNum !== null ? usedNum : null,
      limit: isFinite(limitNum) && limitNum !== null ? limitNum : null,
      unit: String(r[6] || "percent").trim() || "percent",
      resetsAt: fmtIso_(r[7], tz),
      snapshotAt: fmtIso_(r[8], tz),
      note: String(r[9] || "").trim()
    });
  }
  return out;
}

function upsertQuotaRows_(ss, tz, items) {
  const sheet = getOrCreateSheet_(ss, "ai_quota", [
    "id", "provider", "label", "percentUsed", "used", "limit", "unit", "resetsAt", "snapshotAt", "note"
  ]);
  const vals = sheet.getDataRange().getValues();
  const saved = [];
  const nowIso = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'HH:mm:ssXXX");

  for (let k = 0; k < items.length; k++) {
    const item = items[k];
    if (!item || typeof item !== "object") continue;
    const provider = String(item.provider || "").trim();
    const label = String(item.label || "").trim();
    if (!provider || !label) continue;

    const targetId = String(item.id || "").trim();
    let matchRow = -1;
    let existingId = "";
    for (let i = 1; i < vals.length; i++) {
      const rid = String(vals[i][0] || "").trim();
      const rprov = String(vals[i][1] || "").trim().toLowerCase();
      const rlbl = String(vals[i][2] || "").trim().toLowerCase();
      if ((targetId && rid === targetId) || (rprov === provider.toLowerCase() && rlbl === label.toLowerCase())) {
        matchRow = i + 1;
        existingId = rid;
        break;
      }
    }

    const rawUsed = (item.used === "" || item.used === null || item.used === undefined) ? null : Number(item.used);
    const rawLimit = (item.limit === "" || item.limit === null || item.limit === undefined) ? null : Number(item.limit);
    const usedVal = (rawUsed !== null && isFinite(rawUsed)) ? rawUsed : null;
    const limitVal = (rawLimit !== null && isFinite(rawLimit)) ? rawLimit : null;

    let pctVal = (item.percentUsed === "" || item.percentUsed === null || item.percentUsed === undefined) ? null : Number(item.percentUsed);
    if (pctVal === null || !isFinite(pctVal)) {
      if (usedVal !== null && limitVal !== null && limitVal > 0) {
        pctVal = Math.round((usedVal / limitVal) * 1000) / 10;
      } else {
        pctVal = null;
      }
    } else {
      pctVal = Math.round(pctVal * 10) / 10;
    }

    let snapStr = "";
    if (item.snapshotAt) {
      const dt = new Date(item.snapshotAt);
      snapStr = isFinite(dt.getTime()) ? Utilities.formatDate(dt, tz, "yyyy-MM-dd'T'HH:mm:ssXXX") : String(item.snapshotAt);
    } else {
      snapStr = nowIso;
    }

    let resetsStr = "";
    if (item.resetsAt) {
      const rdt = new Date(item.resetsAt);
      resetsStr = isFinite(rdt.getTime()) ? Utilities.formatDate(rdt, tz, "yyyy-MM-dd'T'HH:mm:ssXXX") : String(item.resetsAt);
    }

    const slug = provider.toLowerCase().replace(/[^a-z0-9]+/g, "") || "ai";
    const rowObj = {
      id: targetId || existingId || ("q_" + slug + "_" + Date.now() + "_" + k),
      provider: provider,
      label: label,
      percentUsed: pctVal,
      used: usedVal,
      limit: limitVal,
      unit: String(item.unit || "percent").trim() || "percent",
      resetsAt: resetsStr,
      snapshotAt: snapStr,
      note: String(item.note || "").trim()
    };

    const rowArr = [
      rowObj.id,
      rowObj.provider,
      rowObj.label,
      rowObj.percentUsed === null ? "" : rowObj.percentUsed,
      rowObj.used === null ? "" : rowObj.used,
      rowObj.limit === null ? "" : rowObj.limit,
      rowObj.unit,
      rowObj.resetsAt,
      rowObj.snapshotAt,
      rowObj.note
    ];

    if (matchRow > 0) {
      sheet.getRange(matchRow, 1, 1, 10).setValues([rowArr]);
      vals[matchRow - 1] = rowArr;
    } else {
      sheet.appendRow(rowArr);
      vals.push(rowArr);
    }
    saved.push(rowObj);
  }
  return saved;
}

function handleUpsertQuota_(body) {
  let items = [];
  if (Array.isArray(body.items)) items = body.items;
  else if (Array.isArray(body.quota)) items = body.quota;
  else items = [body];

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = ss.getSpreadsheetTimeZone() || "Asia/Tokyo";
  const saved = upsertQuotaRows_(ss, tz, items);
  if (!saved.length) {
    return jsonOut_({ ok: false, error: "Invalid quota item: provider and label required" });
  }
  return jsonOut_({ ok: true, items: saved, quota: saved[0] });
}

function handleDeleteQuota_(body) {
  const targetId = String(body.id || "").trim();
  const targetProv = String(body.provider || "").trim().toLowerCase();
  const targetLbl = String(body.label || "").trim().toLowerCase();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("ai_quota");
  if (!sheet || sheet.getLastRow() <= 1) return jsonOut_({ ok: false, error: "Quota not found" });
  const vals = sheet.getDataRange().getValues();
  for (let i = vals.length - 1; i >= 1; i--) {
    const rid = String(vals[i][0] || "").trim() || ("q_row_" + (i + 1));
    const rprov = String(vals[i][1] || "").trim().toLowerCase();
    const rlbl = String(vals[i][2] || "").trim().toLowerCase();
    if ((targetId && rid === targetId) || (targetProv && targetLbl && rprov === targetProv && rlbl === targetLbl)) {
      sheet.deleteRow(i + 1);
      return jsonOut_({ ok: true, deleted: true, id: rid });
    }
  }
  return jsonOut_({ ok: false, error: "Quota not found" });
}
