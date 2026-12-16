package hu.filctoll.web

import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import hu.filctoll.data.Attendance
import hu.filctoll.data.CourseType
import hu.filctoll.data.ExamResult
import hu.filctoll.data.ManualSubject
import hu.filctoll.data.TimetableSlot
import hu.filctoll.ui.MainViewModel
import org.json.JSONArray
import org.json.JSONObject

/**
 * JavaScript → Kotlin híd a WebView számára.
 * Minden felületi művelet JSON payloaddal érkezik az `invoke(action, payloadJson)` metóduson át.
 */
class WebBridge(
    private val vm: MainViewModel,
    private val host: HostActions,
) {
    interface HostActions {
        fun pushLatestState()
        fun requestLocationPermission()
        fun requestBackgroundLocation()
        fun requestCalendarPermission()
        fun requestNotificationPermission()
        fun requestBatteryExemption()
        fun openAppSettings()
        fun pickIcsFile()
        fun pickBackupImportFile()
        fun pickBackupExportFile()
        fun pickCsvExportFile()
        fun setSystemBarsTheme(dark: Boolean)
    }

    private val main = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun requestState() {
        main.post { host.pushLatestState() }
    }

    @JavascriptInterface
    fun invoke(action: String, payloadJson: String?) {
        val data = runCatching {
            if (payloadJson.isNullOrBlank()) JSONObject() else JSONObject(payloadJson)
        }.getOrElse { JSONObject() }

        main.post { handle(action, data) }
    }

    private fun handle(action: String, data: JSONObject) {
        when (action) {
            // ---- Szinkronizálás & követés ----
            "syncNow" -> vm.syncNow(quiet = data.optBoolean("quiet", false))
            "setTracking" -> vm.setTracking(data.optBoolean("enabled", false))
            "setNotifyPresent" -> vm.setNotifyPresent(data.optBoolean("value", false))
            "setOnlyPracticeLab" -> vm.setOnlyPracticeLab(data.optBoolean("value", false))
            "setStatsFrom" -> vm.setStatsFrom(data.optLong("millis", 0L))
            "setKeywordFilter" -> vm.setKeywordFilter(data.optString("text", ""))
            "setAccentColor" -> {
                val hex = data.optString("hex", "")
                runCatching { Color.parseColor(hex) }.onSuccess { vm.setAccentColor(it) }
            }
            "setSystemTheme" -> host.setSystemBarsTheme(data.optBoolean("dark", false))
            "setTrackingWindow" -> {
                val days = mutableSetOf<Int>()
                val arr = data.optJSONArray("days") ?: JSONArray()
                for (i in 0 until arr.length()) days += arr.optInt(i)
                vm.setTrackingWindow(
                    enabled = data.optBoolean("enabled", false),
                    from = data.optInt("from", 8 * 60),
                    to = data.optInt("to", 18 * 60),
                    days = days,
                )
            }

            // ---- Órák & jelenlét ----
            "confirmSession" -> {
                val id = data.optLong("sessionId", 0L)
                val att = parseAttendance(data.optString("attendance", ""))
                vm.confirm(id, att)
            }
            "saveSession" -> {
                val id = data.optLong("sessionId", 0L)
                val session = vm.sessions.value.firstOrNull { it.id == id } ?: return
                val att = parseAttendance(data.optString("attendance", ""))
                val loc = if (data.has("location") && !data.isNull("location")) {
                    data.optString("location")
                } else null
                vm.saveSession(session, att, loc)
            }
            "acceptAll" -> vm.acceptAll()
            "confirmAllBackfilled" -> {
                val att = parseAttendance(data.optString("attendance", "")) ?: return
                vm.confirmAllBackfilled(att)
            }

            // ---- Tárgyak (korlát, típus, kézi órarend) ----
            "setLimit" -> {
                val title = data.optString("title", "")
                val max = if (data.isNull("max")) null else data.optInt("max")
                if (title.isNotEmpty()) vm.setLimit(title, max)
            }
            "setCourseType" -> {
                val title = data.optString("title", "")
                val type = parseCourseType(data.optString("type", ""))
                if (title.isNotEmpty()) vm.setCourseType(title, type)
            }
            "saveManualSubject" -> {
                val id = data.optLong("id", 0L)
                val name = data.optString("name", "")
                val limit = if (data.isNull("limit") || !data.has("limit")) null else data.optInt("limit")
                val type = parseCourseType(data.optString("type", "")) ?: CourseType.detect(name)
                val slotsArr = data.optJSONArray("slots") ?: JSONArray()
                val slots = buildList {
                    for (i in 0 until slotsArr.length()) {
                        val s = slotsArr.optJSONObject(i) ?: continue
                        add(
                            TimetableSlot(
                                id = s.optLong("id", 0L),
                                day = s.optInt("day", 1).coerceIn(1, 7),
                                from = s.optInt("from", 8 * 60),
                                to = s.optInt("to", 10 * 60),
                                location = s.optString("location", ""),
                                interval = s.optInt("interval", 1).coerceIn(1, 4),
                                anchorWeek = s.optLong("anchorWeek", 0L),
                            )
                        )
                    }
                }
                vm.saveManualSubject(ManualSubject(id, name, slots), limit, type)
            }
            "deleteManualSubject" -> {
                val id = data.optLong("id", 0L)
                val sub = vm.manualSubjects.value.firstOrNull { it.id == id } ?: return
                vm.deleteManualSubject(sub)
            }

            // ---- ZH-eredmények ----
            "saveExam" -> {
                val exam = ExamResult(
                    id = data.optLong("id", 0L),
                    subject = data.optString("subject", "").trim(),
                    name = data.optString("name", "").trim(),
                    score = data.optDouble("score", 0.0),
                    maxScore = data.optDouble("maxScore", 100.0),
                    date = data.optLong("date", 0L),
                )
                if (exam.subject.isNotEmpty() && exam.name.isNotEmpty() && exam.maxScore > 0) {
                    vm.saveExam(exam)
                }
            }
            "deleteExam" -> vm.deleteExam(data.optLong("id", 0L))

            // ---- Helyszínek ----
            "setPlaceToCurrentLocation" -> {
                val id = if (data.isNull("placeId") || !data.has("placeId")) null else data.optLong("placeId")
                vm.setPlaceToCurrentLocation(id)
            }
            "setRadius" -> {
                val id = data.optLong("placeId", 0L)
                val radius = data.optDouble("radius", 150.0).toFloat()
                if (id > 0) vm.setRadius(id, radius)
            }
            "deletePlace" -> {
                val id = data.optLong("placeId", 0L)
                if (id > 0) vm.deletePlace(id)
            }

            // ---- Naptárak & iCal feedek ----
            "toggleCalendar" -> vm.toggleCalendar(data.optLong("id", 0L))
            "enableCalendarSync" -> {
                val id = data.optLong("id", 0L)
                val cal = vm.calendars.value.firstOrNull { it.id == id } ?: return
                vm.enableCalendarSync(cal)
            }
            "addFeedUrl" -> {
                val url = data.optString("url", "").trim()
                if (url.isNotEmpty()) vm.addFeedUrl(url)
            }
            "refreshFeeds" -> vm.refreshFeeds()
            "removeFeed" -> vm.removeFeed(data.optLong("id", 0L))
            "pickIcsFile" -> host.pickIcsFile()

            // ---- Mentés & export ----
            "exportBackup" -> host.pickBackupExportFile()
            "importBackup" -> host.pickBackupImportFile()
            "exportCsv" -> host.pickCsvExportFile()

            // ---- PC-s nézet ----
            "setPcView" -> vm.setPcView(data.optBoolean("enabled", false))
            "approvePcDevice" -> vm.approvePcDevice(data.optString("token", ""))
            "rejectPcDevice" -> vm.rejectPcDevice(data.optString("token", ""))
            "forgetPcDevices" -> vm.forgetPcDevices()

            // ---- Frissítés ----
            "checkForUpdate" -> vm.checkForUpdate(quiet = data.optBoolean("quiet", false))
            "downloadAndInstall" -> vm.downloadAndInstall()

            // ---- Engedélyek ----
            "requestLocationPermission" -> host.requestLocationPermission()
            "requestBackgroundLocation" -> host.requestBackgroundLocation()
            "requestCalendarPermission" -> host.requestCalendarPermission()
            "requestNotificationPermission" -> host.requestNotificationPermission()
            "requestBatteryExemption" -> host.requestBatteryExemption()
            "openAppSettings" -> host.openAppSettings()
        }
    }

    private fun parseAttendance(value: String): Attendance? =
        runCatching { if (value.isBlank()) null else Attendance.valueOf(value) }.getOrNull()

    private fun parseCourseType(value: String): CourseType? =
        runCatching { if (value.isBlank()) null else CourseType.valueOf(value) }.getOrNull()
}
