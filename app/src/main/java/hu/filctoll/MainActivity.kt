package hu.filctoll

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.webkit.WebViewAssetLoader
import hu.filctoll.ui.MainViewModel
import hu.filctoll.web.StateSerializer
import hu.filctoll.web.WebBridge
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.time.LocalDate

/**
 * Fő Activity: teljes képernyős, edge-to-edge WebView-ban futtatja a HTML/CSS/JS felületet,
 * és a [WebBridge] segítségével közvetlenül a natív Android-szolgáltatásokhoz (Room, GPS/Geofence,
 * naptár, értesítések, PC-s nézet, GitHub-frissítő) kapcsolódik.
 */
class MainActivity : ComponentActivity(), WebBridge.HostActions {

    private val vm: MainViewModel by viewModels()
    private lateinit var webView: WebView

    private var pageReady = false
    private var latestStateJson: String? = null
    private var safeTopPx = 0
    private var safeBottomPx = 0

    // ---- Engedélykérők ----

    private val locationLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        vm.refreshPermissions()
    }

    private val bgLocationLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        vm.refreshPermissions()
    }

    private val calendarLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        vm.refreshPermissions()
        vm.loadCalendars()
    }

    private val notificationLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        vm.refreshPermissions()
    }

    // ---- Fájlválasztók (SAF) ----

    private val icsPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) vm.addFeedFile(uri)
    }

    private val backupImportPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) vm.importBackup(uri)
    }

    private val backupExportPicker = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        if (uri != null) vm.exportBackup(uri)
    }

    private val csvExportPicker = registerForActivityResult(
        ActivityResultContracts.CreateDocument("text/csv")
    ) { uri ->
        if (uri != null) vm.exportCsv(uri)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isNavigationBarContrastEnforced = false
        }
        val savedDark = getSharedPreferences("ui_prefs", MODE_PRIVATE).getBoolean("dark_theme", false)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor(if (savedDark) "#111318" else "#F0F4F9"))
            overScrollMode = WebView.OVER_SCROLL_NEVER
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = false
            }
            addJavascriptInterface(WebBridge(vm, this@MainActivity), "FilctollAndroid")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

                override fun onPageFinished(view: WebView, url: String?) {
                    pageReady = true
                    injectSafeInsets()
                    pushLatestState()
                }
            }
        }

        setContentView(webView)
        setSystemBarsTheme(savedDark)

        ViewCompat.setOnApplyWindowInsetsListener(webView) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val density = resources.displayMetrics.density
            safeTopPx = (bars.top / density).toInt()
            safeBottomPx = (bars.bottom / density).toInt()
            if (pageReady) injectSafeInsets()
            insets
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!pageReady) {
                    finish()
                    return
                }
                webView.evaluateJavascript("window.__filctollBack ? window.__filctollBack() : false") { result ->
                    if (result != "true") {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            }
        })

        observeState()
        intent?.data?.let { vm.handleIncoming(it) }
        webView.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.data?.let { vm.handleIncoming(it) }
    }

    override fun onResume() {
        super.onResume()
        vm.onResume()
    }

    override fun onDestroy() {
        webView.removeJavascriptInterface("FilctollAndroid")
        webView.destroy()
        super.onDestroy()
    }

    private fun observeState() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                launch {
                    val partA = combine(
                        vm.now,
                        vm.settings,
                        vm.permissions,
                        vm.syncing,
                        vm.feedBusy,
                    ) { now, settings, perms, syncing, feedBusy ->
                        PartA(now, settings, perms, syncing, feedBusy)
                    }
                    val partB = combine(
                        vm.sessions,
                        vm.places,
                        vm.limits,
                        vm.courseTypes,
                        vm.manualSubjects,
                    ) { sessions, places, limits, types, manual ->
                        PartB(sessions, places, limits, types, manual)
                    }
                    val partC = combine(
                        vm.exams,
                        vm.calendars,
                        vm.feeds,
                        vm.feedCounts,
                        vm.pcViewState,
                    ) { exams, calendars, feeds, feedCounts, pcView ->
                        PartC(exams, calendars, feeds, feedCounts, pcView)
                    }

                    combine(partA, partB, partC, vm.update) { a, b, c, upd ->
                        StateSerializer.Snapshot(
                            now = a.now,
                            settings = a.settings,
                            permissions = a.perms,
                            syncing = a.syncing,
                            feedBusy = a.feedBusy,
                            sessions = b.sessions,
                            places = b.places,
                            limits = b.limits,
                            courseTypes = b.types,
                            manualSubjects = b.manual,
                            exams = c.exams,
                            calendars = c.calendars,
                            feeds = c.feeds,
                            feedCounts = c.feedCounts,
                            pcView = c.pcView,
                            update = upd,
                        )
                    }.collect { snapshot ->
                        val json = withContext(Dispatchers.Default) { StateSerializer.toJson(snapshot) }
                        latestStateJson = json
                        if (pageReady) {
                            webView.evaluateJavascript("window.__filctollState && window.__filctollState($json)", null)
                        }
                    }
                }

                launch {
                    vm.messages.collect { msg ->
                        if (pageReady) {
                            val quoted = JSONObject.quote(msg)
                            webView.evaluateJavascript("window.__filctollToast && window.__filctollToast($quoted)", null)
                        }
                    }
                }
            }
        }
    }

    private fun injectSafeInsets() {
        webView.evaluateJavascript(
            "document.documentElement.style.setProperty('--safe-top','${safeTopPx}px');" +
                "document.documentElement.style.setProperty('--safe-bottom','${safeBottomPx}px');",
            null
        )
    }

    // ---- WebBridge.HostActions ----

    override fun pushLatestState() {
        val json = latestStateJson ?: return
        if (pageReady) {
            webView.evaluateJavascript("window.__filctollState && window.__filctollState($json)", null)
        }
    }

    override fun requestLocationPermission() {
        locationLauncher.launch(
            arrayOf(
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION,
            )
        )
    }

    override fun requestBackgroundLocation() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            bgLocationLauncher.launch(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
        } else {
            vm.refreshPermissions()
        }
    }

    override fun requestCalendarPermission() {
        calendarLauncher.launch(
            arrayOf(
                Manifest.permission.READ_CALENDAR,
                Manifest.permission.WRITE_CALENDAR,
            )
        )
    }

    override fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notificationLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            vm.refreshPermissions()
        }
    }

    @SuppressLint("BatteryLife")
    override fun requestBatteryExemption() {
        runCatching {
            startActivity(
                Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:$packageName")
                }
            )
        }.onFailure { openAppSettings() }
    }

    override fun openAppSettings() {
        startActivity(
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:$packageName")
            }
        )
    }

    override fun pickIcsFile() {
        icsPicker.launch(arrayOf("text/calendar", "application/octet-stream", "*/*"))
    }

    override fun pickBackupImportFile() {
        backupImportPicker.launch(arrayOf("application/json", "text/plain", "*/*"))
    }

    override fun pickBackupExportFile() {
        backupExportPicker.launch("filctoll-${LocalDate.now()}.json")
    }

    override fun pickCsvExportFile() {
        csvExportPicker.launch("hianyzasok-${LocalDate.now()}.csv")
    }

    override fun setSystemBarsTheme(dark: Boolean) {
        getSharedPreferences("ui_prefs", MODE_PRIVATE).edit().putBoolean("dark_theme", dark).apply()
        val bg = Color.parseColor(if (dark) "#111318" else "#F0F4F9")
        window.decorView.setBackgroundColor(bg)
        if (::webView.isInitialized) {
            webView.setBackgroundColor(bg)
        }
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }

    private data class PartA(
        val now: Long,
        val settings: hu.filctoll.data.Settings,
        val perms: hu.filctoll.ui.PermissionState,
        val syncing: Boolean,
        val feedBusy: Boolean,
    )

    private data class PartB(
        val sessions: List<hu.filctoll.data.Session>,
        val places: List<hu.filctoll.data.Place>,
        val limits: Map<String, Int>,
        val types: Map<String, hu.filctoll.data.CourseType>,
        val manual: List<hu.filctoll.data.ManualSubject>,
    )

    private data class PartC(
        val exams: List<hu.filctoll.data.ExamResult>,
        val calendars: List<hu.filctoll.calendar.CalendarInfo>,
        val feeds: List<hu.filctoll.calendar.IcsFeed>,
        val feedCounts: Map<Long, Int>,
        val pcView: hu.filctoll.sync.PcViewServer.State,
    )
}
