/**
 * Paste this into your Google Sheet -> Extensions -> Apps Script,
 * then Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone)
 * and set GOOGLE_APPS_SCRIPT_WEBHOOK_URL=<Web App URL> in Backend/.env
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var payload = JSON.parse(e.postData.contents);
    if (payload.action !== "upsert_section" || !payload.sheetName) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "Invalid payload" })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(payload.sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(payload.sheetName);
    }

    var headers = payload.headers || [];
    if (sheet.getLastRow() === 0 && headers.length > 0) {
      sheet.appendRow(headers);
    }

    var rows = payload.rows || [];
    if (rows.length === 0) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: true, updated: 0, inserted: 0 })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    var lastRow = sheet.getLastRow();
    var idMap = {};
    if (lastRow > 1) {
      var idValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < idValues.length; i++) {
        var existingId = String(idValues[i][0] || "");
        if (existingId) idMap[existingId] = i + 2;
      }
    }

    var toAppend = [];
    var updatedCount = 0;
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      var id = String(row[0] || "");
      if (id && idMap[id]) {
        sheet.getRange(idMap[id], 1, 1, row.length).setValues([row]);
        updatedCount++;
      } else {
        toAppend.push(row);
      }
    }

    if (toAppend.length > 0) {
      sheet
        .getRange(sheet.getLastRow() + 1, 1, toAppend.length, toAppend[0].length)
        .setValues(toAppend);
    }

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, updated: updatedCount, inserted: toAppend.length })
    ).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
