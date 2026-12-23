/**
 * Google Apps Script backend for:
 * "குருவிநத்தம் குருவி பாய்ஸ் - மாபெரும் கிரிக்கெட் போட்டி"
 *
 * SETUP:
 * 1. Create a new Google Sheet.
 * 2. Open Extensions -> Apps Script.
 * 3. Replace the contents of Code.gs with this file and click Save.
 * 4. (Optional) Project Settings -> Script Properties -> Add API_SECRET if desired.
 * 5. Click Deploy -> New deployment -> Select type: Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. Copy the Web App URL (ending in /exec) into your server's .env file as:
 *    GOOGLE_SHEET_WEBAPP_URL=https://script.google.com/macros/s/.../exec
 */

var SHEET_NAME = 'Teams';
var HEADERS = ['ID', 'RegCode', 'TeamName', 'CaptainName', 'CaptainPhone', 'CreatedAt'];

function getOrCreateSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.getSheets()[0];
    if (sheet.getLastRow() === 0) {
      sheet.setName(SHEET_NAME);
    }
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    var headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#0d214d');
    headerRange.setFontColor('#ffd028');
    sheet.setFrozenRows(1);
    // Format phone column as plain text so leading digits/zeros stay intact
    sheet.getRange('E:E').setNumberFormat('@');
  }
  return sheet;
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function isAuthorized_(secret) {
  var expected = PropertiesService.getScriptProperties().getProperty('API_SECRET');
  if (!expected) return true; // Optional: open if API_SECRET is not set
  return String(secret || '') === String(expected);
}

function formatRegCode_(id) {
  var num = String(id);
  while (num.length < 3) {
    num = '0' + num;
  }
  return 'KKB-' + num;
}

function normalizePhone_(raw) {
  var digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.indexOf('91') === 0) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.indexOf('0') === 0) {
    digits = digits.slice(1);
  }
  return digits;
}

function rowToTeam_(row) {
  return {
    id: Number(row[0]),
    regCode: String(row[1] || formatRegCode_(row[0])),
    teamName: String(row[2] || ''),
    captainName: String(row[3] || ''),
    captainPhone: String(row[4] || '').replace(/^'/, ''),
    createdAt: String(row[5] || '')
  };
}

function readAllTeams_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getDisplayValues();
  var teams = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[0] || !row[2]) continue;
    teams.push(rowToTeam_(row));
  }
  return teams;
}

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    if (!isAuthorized_(params.secret)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized' });
    }

    var sheet = getOrCreateSheet_();
    var action = String(params.action || 'list').toLowerCase();

    if (action === 'health') {
      return jsonResponse_({ ok: true, sheet: sheet.getName(), count: Math.max(0, sheet.getLastRow() - 1) });
    }

    if (action === 'get') {
      var targetId = Number(params.id);
      if (!targetId) {
        return jsonResponse_({ ok: false, error: 'Invalid ID' });
      }
      var all = readAllTeams_(sheet);
      for (var i = 0; i < all.length; i++) {
        if (all[i].id === targetId) {
          return jsonResponse_({ ok: true, team: all[i] });
        }
      }
      return jsonResponse_({ ok: false, error: 'Not found', notFound: true });
    }

    // Default: list newest first with optional search query
    var teams = readAllTeams_(sheet);
    var total = teams.length;
    teams.sort(function (a, b) { return b.id - a.id; });

    var q = String(params.q || '').trim().toLowerCase();
    var filtered = teams;
    if (q) {
      filtered = teams.filter(function (t) {
        return (
          t.teamName.toLowerCase().indexOf(q) !== -1 ||
          t.captainName.toLowerCase().indexOf(q) !== -1 ||
          t.captainPhone.toLowerCase().indexOf(q) !== -1 ||
          t.regCode.toLowerCase().indexOf(q) !== -1
        );
      });
    }

    return jsonResponse_({
      ok: true,
      total: total,
      filteredCount: filtered.length,
      teams: filtered
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var body = JSON.parse(rawBody);

    if (!isAuthorized_(body.secret)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized' });
    }

    var sheet = getOrCreateSheet_();
    var action = String(body.action || 'add').toLowerCase();

    if (action === 'add') {
      var teamName = String(body.teamName || '').trim().replace(/\s+/g, ' ');
      var captainName = String(body.captainName || '').trim().replace(/\s+/g, ' ');
      var captainPhone = normalizePhone_(body.captainPhone);

      if (teamName.length < 2 || captainName.length < 2 || !/^[0-9]{10}$/.test(captainPhone)) {
        return jsonResponse_({ ok: false, error: 'Invalid input fields' });
      }

      // Compute next numeric ID safely
      var teams = readAllTeams_(sheet);
      var maxId = 0;
      for (var i = 0; i < teams.length; i++) {
        if (teams[i].id > maxId) maxId = teams[i].id;
      }
      var nextId = maxId + 1;
      var regCode = formatRegCode_(nextId);
      var createdAt = String(body.createdAt || new Date().toISOString());

      // Append row (leading apostrophe guarantees phone stays text)
      sheet.appendRow([nextId, regCode, teamName, captainName, "'" + captainPhone, createdAt]);
      var lastRow = sheet.getLastRow();
      sheet.getRange(lastRow, 5).setNumberFormat('@');

      return jsonResponse_({
        ok: true,
        team: {
          id: nextId,
          regCode: regCode,
          teamName: teamName,
          captainName: captainName,
          captainPhone: captainPhone,
          createdAt: createdAt
        }
      });
    }

    if (action === 'delete') {
      var deleteId = Number(body.id);
      if (!deleteId) {
        return jsonResponse_({ ok: false, error: 'Invalid ID' });
      }
      var lastRowIdx = sheet.getLastRow();
      if (lastRowIdx <= 1) {
        return jsonResponse_({ ok: false, error: 'Not found', notFound: true });
      }
      var ids = sheet.getRange(2, 1, lastRowIdx - 1, 1).getValues();
      for (var r = ids.length - 1; r >= 0; r--) {
        if (Number(ids[r][0]) === deleteId) {
          sheet.deleteRow(r + 2);
          return jsonResponse_({ ok: true, deleted: true, id: deleteId });
        }
      }
      return jsonResponse_({ ok: false, error: 'Not found', notFound: true });
    }

    return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {}
  }
}
