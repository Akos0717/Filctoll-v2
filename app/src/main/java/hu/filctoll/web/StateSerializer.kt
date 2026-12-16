package hu.filctoll.web

import hu.filctoll.calendar.CalendarInfo
import hu.filctoll.calendar.IcsFeed
import hu.filctoll.data.CourseType
import hu.filctoll.data.ExamResult
import hu.filctoll.data.ManualSubject
import hu.filctoll.data.Place
import hu.filctoll.data.Session
import hu.filctoll.data.Settings
import hu.filctoll.sync.PcViewServer
import hu.filctoll.ui.DayStats
import hu.filctoll.ui.MainViewModel
import hu.filctoll.ui.PermissionState
import hu.filctoll.ui.SubjectStats
import hu.filctoll.ui.UpdateState
import hu.filctoll.ui.WeekdayStats
import org.json.JSONArray
import org.json.JSONObject

/**
 * A natív Android-állapot teljes JSON-sorosítása a WebView HTML/CSS/JS felülete számára.
 */
object StateSerializer {

    data class Snapshot(
        val now: Long,
        val settings: Settings,
        val permissions: PermissionState,
        val syncing: Boolean,
        val feedBusy: Boolean,
        val sessions: List<Session>,
        val places: List<Place>,
        val limits: Map<String, Int>,
        val courseTypes: Map<String, CourseType>,
        val manualSubjects: List<ManualSubject>,
        val exams: List<ExamResult>,
        val calendars: List<CalendarInfo>,
        val feeds: List<IcsFeed>,
        val feedCounts: Map<Long, Int>,
        val pcView: PcViewServer.State,
        val update: UpdateState,
    )

    fun toJson(s: Snapshot): String {
        val historyFrom = s.settings.historyFrom(s.now)
        val subjects = MainViewModel.subjectStats(
            sessions = s.sessions,
            limits = s.limits,
            statsFrom = historyFrom,
            now = s.now,
            types = s.courseTypes,
            extraTitles = s.manualSubjects.map { it.name },
        )
        val weekdays = WeekdayStats.compute(
            sessions = s.sessions,
            stats = subjects,
            historyFrom = historyFrom,
            now = s.now,
        )

        return JSONObject().apply {
            put("now", s.now)
            put("historyFrom", historyFrom)
            put("syncing", s.syncing)
            put("feedBusy", s.feedBusy)
            put("settings", settingsJson(s.settings))
            put("permissions", permissionsJson(s.permissions))
            put("sessions", JSONArray().apply { s.sessions.forEach { put(sessionJson(it)) } })
            put("subjects", JSONArray().apply { subjects.forEach { put(subjectJson(it)) } })
            put("weekdays", JSONArray().apply { weekdays.forEach { put(weekdayJson(it)) } })
            put("places", JSONArray().apply { s.places.forEach { put(placeJson(it)) } })
            put("manualSubjects", JSONArray().apply { s.manualSubjects.forEach { put(manualSubjectJson(it)) } })
            put("exams", JSONArray().apply { s.exams.forEach { put(examJson(it)) } })
            put("calendars", JSONArray().apply { s.calendars.forEach { put(calendarJson(it)) } })
            put("feeds", JSONArray().apply { s.feeds.forEach { put(feedJson(it, s.feedCounts[it.id] ?: 0)) } })
            put("pcView", pcViewJson(s.pcView))
            put("update", updateJson(s.update))
        }.toString()
    }

    private fun settingsJson(s: Settings) = JSONObject().apply {
        put("trackingEnabled", s.trackingEnabled)
        put("trackingStart", s.trackingStart)
        put("statsFrom", s.statsFrom)
        put("calendarIds", JSONArray(s.calendarIds.toList()))
        put("keywordFilter", s.keywordFilter)
        put("notifyPresent", s.notifyPresent)
        put("onlyPracticeLab", s.onlyPracticeLab)
        put("windowEnabled", s.windowEnabled)
        put("windowFrom", s.windowFrom)
        put("windowTo", s.windowTo)
        put("windowDays", JSONArray(s.windowDays.sorted()))
        put("accentColor", String.format("#%06X", 0xFFFFFF and s.accentColor))
        put("accentColorInt", s.accentColor)
    }

    private fun permissionsJson(p: PermissionState) = JSONObject().apply {
        put("calendar", p.calendar)
        put("location", p.location)
        put("fineLocation", p.fineLocation)
        put("backgroundLocation", p.backgroundLocation)
        put("notifications", p.notifications)
        put("batteryUnrestricted", p.batteryUnrestricted)
        put("essentialsGranted", p.essentialsGranted)
    }

    private fun sessionJson(s: Session) = JSONObject().apply {
        put("id", s.id)
        put("eventId", s.eventId)
        put("calendarId", s.calendarId)
        put("title", s.title)
        put("location", s.location)
        put("begin", s.begin)
        put("end", s.end)
        put("detection", s.detection.name)
        put("detectionNote", s.detectionNote ?: JSONObject.NULL)
        put("confirmed", s.confirmed?.name ?: JSONObject.NULL)
        put("effective", s.effective?.name ?: JSONObject.NULL)
        put("needsConfirmation", s.needsConfirmation)
        put("isBackfilled", s.isBackfilled)
    }

    private fun subjectJson(st: SubjectStats) = JSONObject().apply {
        put("title", st.title)
        put("type", st.type.name)
        put("typeOverridden", st.typeOverridden)
        put("present", st.present)
        put("absent", st.absent)
        put("excused", st.excused)
        put("undecided", st.undecided)
        put("unconfirmed", st.unconfirmed)
        put("limit", st.limit ?: JSONObject.NULL)
        put("upcoming", st.upcoming)
        put("total", st.total)
        put("remaining", st.remaining ?: JSONObject.NULL)
        put("secured", st.secured)
    }

    private fun weekdayJson(w: DayStats) = JSONObject().apply {
        put("day", w.day.value)
        put("upcomingDays", w.upcomingDays)
        put("skippable", w.skippable ?: JSONObject.NULL)
        put("allSecured", w.allSecured)
        put("hasUnlimited", w.hasUnlimited)
        put("exceeded", w.exceeded)
        put("courses", JSONArray().apply {
            w.courses.forEach { c ->
                put(JSONObject().apply {
                    put("title", c.stats.title)
                    put("type", c.stats.type.name)
                    put("start", String.format("%02d:%02d", c.start.hour, c.start.minute))
                    put("absent", c.stats.absent)
                    put("limit", c.stats.limit ?: JSONObject.NULL)
                    put("remaining", c.remaining ?: JSONObject.NULL)
                    put("secured", c.stats.secured)
                })
            }
        })
    }

    private fun placeJson(p: Place) = JSONObject().apply {
        put("id", p.id)
        put("key", p.key)
        put("label", p.label)
        put("lat", p.lat ?: JSONObject.NULL)
        put("lng", p.lng ?: JSONObject.NULL)
        put("address", p.address ?: JSONObject.NULL)
        put("radius", p.radius.toDouble())
        put("source", p.source.name)
        put("hasCoordinates", p.hasCoordinates)
        put("isDefault", p.isDefault)
    }

    private fun manualSubjectJson(m: ManualSubject) = JSONObject().apply {
        put("id", m.id)
        put("name", m.name)
        put("slots", JSONArray().apply {
            m.slots.forEach { sl ->
                put(JSONObject().apply {
                    put("id", sl.id)
                    put("day", sl.day)
                    put("from", sl.from)
                    put("to", sl.to)
                    put("location", sl.location)
                    put("interval", sl.interval)
                    put("anchorWeek", sl.anchorWeek)
                })
            }
        })
    }

    private fun examJson(e: ExamResult) = JSONObject().apply {
        put("id", e.id)
        put("subject", e.subject)
        put("name", e.name)
        put("score", e.score)
        put("maxScore", e.maxScore)
        put("date", e.date)
        put("percent", e.percent)
    }

    private fun calendarJson(c: CalendarInfo) = JSONObject().apply {
        put("id", c.id)
        put("name", c.name)
        put("account", c.account)
        put("syncEnabled", c.syncEnabled)
        put("upcomingCount", c.upcomingCount)
    }

    private fun feedJson(f: IcsFeed, count: Int) = JSONObject().apply {
        put("id", f.id)
        put("name", f.name)
        put("url", f.url ?: JSONObject.NULL)
        put("lastSync", f.lastFetched)
        put("lastError", f.lastError ?: JSONObject.NULL)
        put("upcomingCount", count)
    }

    private fun pcViewJson(p: PcViewServer.State) = JSONObject().apply {
        put("running", p.running)
        put("url", p.url ?: JSONObject.NULL)
        put("error", p.error ?: JSONObject.NULL)
        put("lastAccess", p.lastAccess)
        put("approvedCount", p.approvedCount)
        put("pending", JSONArray().apply {
            p.pending.forEach { d ->
                put(JSONObject().apply {
                    put("token", d.token)
                    put("address", d.address)
                    put("since", d.since)
                })
            }
        })
    }

    private fun updateJson(u: UpdateState) = JSONObject().apply {
        put("currentVersion", u.currentVersion)
        put("checking", u.checking)
        put("checked", u.checked)
        put("updateAvailable", u.updateAvailable)
        put("progress", u.progress?.toDouble() ?: JSONObject.NULL)
        put("error", u.error ?: JSONObject.NULL)
        put("latest", u.latest?.let { r ->
            JSONObject().apply {
                put("version", r.version)
                put("title", r.title)
                put("notes", r.notes)
                put("apkName", r.assetName)
                put("size", r.size)
            }
        } ?: JSONObject.NULL)
    }
}
