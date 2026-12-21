package io.github.sgnemo.taschenmesser.shareintent

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.WebView
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.security.SecureRandom
import java.util.UUID

/** Longest shared text we hand to the web view; anything beyond is cut off. */
private const val MAX_CHARS = 20_000

/** Bank files waiting for the web app at most (two shared at once give two lines). */
private const val MAX_FILES = 5

/**
 * Extra of the launcher shortcuts (res/xml/shortcuts.xml), the quick-settings tile and the home-screen widgets
 * (`home-widgets` plugin, `OpenApp.kt`): which screen to open. Only the fixed values below are passed on; anything
 * else is ignored.
 */
internal const val EXTRA_OPEN = "io.github.sgnemo.taschenmesser.shareintent.OPEN"
internal const val OPEN_CAPTURE = "capture"
private val OPEN_TARGETS = setOf(OPEN_CAPTURE, "search", "today", "planner", "weather", "calendar", "mail", "chat")

/**
 * A button of a Nemo reminder (planner „Erinnern um“) opens the app with the notification plugin's extras: the
 * notification's id and the button's id. Only these two buttons are kept; the plugin's own `tap`/`dismiss` are not.
 */
private const val NOTIFICATION_ID_EXTRA = "NotificationId"
private const val NOTIFICATION_ACTION_EXTRA = "NotificationUserAction"
private val ANSWER_ACTIONS = setOf("done", "later15")
/** Marks an intent whose answer was kept, so a reload of the page does not keep it twice. */
private const val ANSWER_TAKEN = "io.github.sgnemo.taschenmesser.shareintent.ANSWER_TAKEN"
/** Answers waiting for the web app at most (one tap each; more would be a stuck page). */
private const val MAX_ANSWERS = 20

@InvokeArg
class PathArgs {
    lateinit var path: String
}

@InvokeArg
class CopyArgs {
    lateinit var dir: String
    var cap: Long = 0
}

/**
 * Keeps the latest text or link another app shared (ACTION_SEND, text/plain) until the web app
 * fetches it with `takePending`. The launching intent is read in `load`, later shares (the
 * activity is singleTask) arrive in `onNewIntent`. A launcher shortcut or the quick-settings tile
 * leaves only a screen name (`open`) the same way.
 *
 * Bank files (finance, package 4b) come by "Teilen" (ACTION_SEND with a stream) or "Öffnen mit"
 * (ACTION_VIEW). Before anything is read: only a `content://` URI of another app's provider, a
 * fitting extension (also for `application/octet-stream`) and at most 5 MB by the provider's size
 * column ([IntakeRules]). Only then the file is copied – counting, stopped at 5 MB – into the
 * private `filesDir/intake/` under a random name; the web app takes the path with
 * `takePendingFile`, reads it with `readFile` and deletes it with `releaseFile` once the line is
 * answered. A refused file is handed over without a path (the line says why). Copies left from an
 * earlier run are deleted at start. Nothing is logged; no network.
 *
 * Images and other files for the device exchange (package 3: `ACTION_SEND` of any type the bank intake does
 * not own, `ACTION_SEND_MULTIPLE`): only the `content://` URIs of other apps are held (at most 20, in memory,
 * nothing read); `takePending` says how many (`files`) and how many were left out (`left`). Nothing is
 * copied until the user taps „An deinen PC senden“: then Rust – never the web view, this command has no
 * permission – calls `copyShared` with the folder it names (`<cache>/exchange-out`, checked here again) and
 * the room the exchange queue has left; each file is copied off the main thread as `<32 hex>` plus
 * `<32 hex>.name`, a copy over the room is deleted, and Rust queues the tokens. A new share replaces the held
 * URIs; the app's end forgets them.
 *
 * Reminder buttons („Erledigt“, „+15 Min“): tauri-plugin-notification opens the activity with the notification's
 * id and the button's id. That plugin hands them only to a listener the page has not registered yet on a cold
 * start, so they are kept here too (id and button only, in memory) until the web app takes them with
 * `takeAnswers`; the page maps the id back to its reminder.
 */
@TauriPlugin
class ShareIntentPlugin(private val activity: Activity) : Plugin(activity) {
    private var pending: JSObject? = null
    private var pendingOpen: String? = null
    private val answers = ArrayDeque<JSObject>()
    private val files = ArrayDeque<JSObject>()
    private val lock = Any()
    @Volatile private var copying = 0
    /** Files held for the device exchange (package 3); nothing of them is read before `copyShared`. */
    private var exchange: List<Uri> = emptyList()
    private var exchangeLeft = 0
    private var exchangeNew = false

    private val intake: File get() = File(activity.filesDir, "intake")

    override fun load(webView: WebView) {
        // A held share from an earlier run: the app was closed before the line was answered.
        intake.listFiles()?.forEach { it.delete() }
        remember(activity.intent)
    }

    override fun onNewIntent(intent: Intent) {
        remember(intent)
    }

    private fun remember(intent: Intent?) {
        if (intent == null) return
        if (rememberAnswer(intent)) return
        val open = intent.getStringExtra(EXTRA_OPEN)
        if (open != null) {
            // Consumed like a share, so recreating the activity does not open the screen again.
            intent.removeExtra(EXTRA_OPEN)
            if (open in OPEN_TARGETS) pendingOpen = open
            return
        }
        // Any new share (text, bank file, files) drops files still held for the exchange: an abandoned share of
        // files can never go out later. (A text not yet taken stays, as before.)
        if (intent.action == Intent.ACTION_SEND || intent.action == Intent.ACTION_SEND_MULTIPLE ||
            intent.action == Intent.ACTION_VIEW
        ) {
            synchronized(lock) {
                exchange = emptyList()
                exchangeLeft = 0
                exchangeNew = false
            }
        }
        if (rememberExchange(intent)) return
        if (rememberFile(intent)) return
        if (intent.action != Intent.ACTION_SEND) return
        // Text of any type (the `*/*` filter of package 3 also brings e.g. `application/json` with only a text).
        val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.take(MAX_CHARS) ?: ""
        val title = (intent.getStringExtra(Intent.EXTRA_SUBJECT)
            ?: intent.getStringExtra(Intent.EXTRA_TITLE) ?: "").take(MAX_CHARS)
        if (text.isBlank() && title.isBlank()) return
        // Consume the extras so that recreating the activity does not deliver the same share twice.
        intent.removeExtra(Intent.EXTRA_TEXT)
        intent.removeExtra(Intent.EXTRA_SUBJECT)
        intent.removeExtra(Intent.EXTRA_TITLE)
        pending = JSObject().apply {
            put("title", title)
            put("text", text)
        }
    }

    private fun rememberAnswer(intent: Intent): Boolean {
        val action = intent.getStringExtra(NOTIFICATION_ACTION_EXTRA) ?: return false
        val id = intent.getIntExtra(NOTIFICATION_ID_EXTRA, Int.MIN_VALUE)
        if (action !in ANSWER_ACTIONS || id == Int.MIN_VALUE) return false
        // The plugin's extras stay: its own handler still dismisses the notification.
        if (intent.getBooleanExtra(ANSWER_TAKEN, false)) return true
        intent.putExtra(ANSWER_TAKEN, true)
        synchronized(lock) {
            if (answers.size >= MAX_ANSWERS) answers.removeFirst()
            answers.addLast(JSObject().apply {
                put("id", id)
                put("action", action)
            })
        }
        return true
    }

    @Suppress("DEPRECATION")
    private fun streamOf(intent: Intent): Uri? =
        if (Build.VERSION.SDK_INT >= 33) {
            intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            intent.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri
        }

    @Suppress("DEPRECATION")
    private fun streamsOf(intent: Intent): List<Uri> {
        val list: List<Uri>? = if (Build.VERSION.SDK_INT >= 33) {
            intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
        }
        return list.orEmpty()
    }

    /**
     * Files for the device exchange (package 3); `true` when the intent was one (held or dropped). Only
     * `content://` URIs of other apps, at most [IntakeRules.MAX_EXCHANGE]; nothing is read here.
     */
    private fun rememberExchange(intent: Intent): Boolean {
        val uris = when (intent.action) {
            Intent.ACTION_SEND_MULTIPLE -> streamsOf(intent)
            Intent.ACTION_SEND ->
                if (IntakeRules.forExchange(intent.type)) listOfNotNull(streamOf(intent)) else return false
            else -> return false
        }
        // a single share without a stream is a text share (as before)
        if (uris.isEmpty()) return intent.action == Intent.ACTION_SEND_MULTIPLE
        // consumed, so recreating the activity does not hold the same files twice
        intent.removeExtra(Intent.EXTRA_STREAM)
        val foreign = uris.filter { IntakeRules.acceptUri(it.scheme, it.authority, activity.packageName) }
        holdForExchange(foreign, uris.size)
        return true
    }

    /** Holds [foreign] URIs for „An deinen PC senden“ (memory only, nothing read); [total] counts those left out too. */
    private fun holdForExchange(foreign: List<Uri>, total: Int) {
        synchronized(lock) {
            exchange = foreign.take(IntakeRules.MAX_EXCHANGE)
            exchangeLeft = total - exchange.size
            exchangeNew = true
        }
    }

    /** A shared or opened file; `true` when the intent was a file (handled or dropped). */
    private fun rememberFile(intent: Intent): Boolean {
        val uri = when (intent.action) {
            Intent.ACTION_SEND -> streamOf(intent)
            Intent.ACTION_VIEW -> intent.data?.takeIf { intent.type != null || it.scheme == "content" }
            else -> null
        } ?: return false
        if (intent.action == Intent.ACTION_VIEW && uri.scheme != "content") return false
        // A text/plain share (the old filter) is a bank file only by a fitting name; otherwise it stays
        // a text share, as before 4b.
        val textType = intent.type == "text/plain"
        val foreign = IntakeRules.acceptUri(uri.scheme, uri.authority, activity.packageName)
        if (textType && !foreign) return false
        // Consume it, so recreating the activity does not take the same file twice.
        intent.removeExtra(Intent.EXTRA_STREAM)
        if (intent.action == Intent.ACTION_VIEW) intent.data = null
        if (!foreign) return true
        // A text/plain stream needs its name now (text share or bank file), and so does a single share of a generic
        // type (a bank file or any other file, package 4); every other one is described in the copy thread, so a slow
        // provider (a cloud drive) never holds the app's main thread for it. Accepted: a generic share asks its
        // provider for the name on the main thread, as `text/plain` always did.
        val generic = intent.action == Intent.ACTION_SEND && IntakeRules.genericType(intent.type)
        val early = if (textType || generic) describe(uri) else null
        if (generic && early != null && IntakeRules.exchangeInstead(intent.type, early.first)) {
            // not a bank export by its name: the device exchange takes it (or says what it needs)
            holdForExchange(listOf(uri), 1)
            return true
        }
        if (textType && early != null && !IntakeRules.fittingName(early.first)) return false
        synchronized(lock) { copying++ }
        Thread {
            try {
                offer(take(uri, early ?: describe(uri)))
            } finally {
                synchronized(lock) { copying-- }
            }
        }.start()
        return true
    }

    /** Checks name and size first; copies only a fitting file. A refusal carries no path, nothing was read. */
    private fun take(uri: Uri, described: Pair<String, Long?>): JSObject {
        val (name, size) = described
        if (!IntakeRules.fittingName(name)) {
            // "kenne ich nicht": the size does not matter.
            return JSObject().apply {
                put("name", name)
                put("size", 0)
            }
        }
        if (!IntakeRules.sizeAllowed(size)) {
            return JSObject().apply {
                put("name", name)
                put("size", IntakeRules.MAX_BYTES + 1)
            }
        }
        return copy(uri, name, size ?: 0)
    }

    /** Name and size from the provider (OpenableColumns); nothing of the content is read. */
    private fun describe(uri: Uri): Pair<String, Long?> {
        var name: String? = null
        var size: Long? = null
        try {
            activity.contentResolver.query(
                uri,
                arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE),
                null,
                null,
                null,
            )?.use { c ->
                if (c.moveToFirst()) {
                    val n = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val s = c.getColumnIndex(OpenableColumns.SIZE)
                    if (n >= 0 && !c.isNull(n)) name = c.getString(n)
                    if (s >= 0 && !c.isNull(s)) size = c.getLong(s)
                }
            }
        } catch (_: Exception) {
            // A provider that refuses the query: the name is unknown, the file is refused as "unknown".
        }
        return IntakeRules.cleanName(name ?: uri.lastPathSegment) to size
    }

    /**
     * Copies into the private intake folder; a file over 5 MB leaves only its refusal, a failed copy (access revoked,
     * I/O) a line without a path ("Das hat nicht geklappt.").
     */
    private fun copy(uri: Uri, name: String, size: Long): JSObject {
        intake.mkdirs()
        val target = File(intake, UUID.randomUUID().toString())
        val ok = try {
            activity.contentResolver.openInputStream(uri)?.use { input ->
                target.outputStream().use { out -> IntakeRules.copyLimited(input, out) }
            }
        } catch (_: Exception) {
            null
        }
        if (ok != true) {
            target.delete()
            return JSObject().apply {
                put("name", name)
                put("size", if (ok == false) IntakeRules.MAX_BYTES + 1 else size)
            }
        }
        return JSObject().apply {
            put("name", name)
            put("size", target.length())
            put("path", target.absolutePath)
        }
    }

    private fun offer(file: JSObject) {
        synchronized(lock) {
            if (files.size >= MAX_FILES) {
                files.removeFirst().optString("path").takeIf { it.isNotEmpty() }?.let { release(it) }
            }
            files.addLast(file)
        }
    }

    private fun release(path: String): Boolean {
        if (!IntakeRules.insideDir(path, intake)) return false
        File(path).delete()
        return true
    }

    @Command
    fun takePending(invoke: Invoke) {
        val shared = pending ?: JSObject()
        pendingOpen?.let { shared.put("open", it) }
        synchronized(lock) {
            if (exchangeNew) {
                exchangeNew = false
                shared.put("files", exchange.size)
                shared.put("left", exchangeLeft)
            }
        }
        pending = null
        pendingOpen = null
        invoke.resolve(shared)
    }

    /** The reminder buttons tapped since the last call, oldest first (`answers`: id and button). */
    @Command
    fun takeAnswers(invoke: Invoke) {
        val list = JSArray()
        synchronized(lock) {
            answers.forEach { list.put(it) }
            answers.clear()
        }
        invoke.resolve(JSObject().apply { put("answers", list) })
    }

    /** The oldest waiting bank file (`file`), or `waiting` while a copy still runs. */
    @Command
    fun takePendingFile(invoke: Invoke) {
        val out = JSObject()
        synchronized(lock) {
            val next = files.removeFirstOrNull()
            if (next != null) out.put("file", next)
            else if (copying > 0) out.put("waiting", true)
        }
        invoke.resolve(out)
    }

    /** The bytes of a held copy, base64; only a file directly in `filesDir/intake/`. */
    @Command
    fun readFile(invoke: Invoke) {
        val args = invoke.parseArgs(PathArgs::class.java)
        val file = File(args.path)
        if (!IntakeRules.insideDir(args.path, intake) || !file.isFile || file.length() > IntakeRules.MAX_BYTES) {
            invoke.reject("path")
            return
        }
        val data = try {
            Base64.encodeToString(file.readBytes(), Base64.NO_WRAP)
        } catch (_: Exception) {
            invoke.reject("io")
            return
        }
        invoke.resolve(JSObject().apply { put("data", data) })
    }

    /** Deletes a held copy; refuses any path outside `filesDir/intake/`. */
    @Command
    fun releaseFile(invoke: Invoke) {
        val args = invoke.parseArgs(PathArgs::class.java)
        if (release(args.path)) invoke.resolve() else invoke.reject("path")
    }

    /**
     * Rust only (no permission grants it to the web view): copies the held exchange files into [CopyArgs.dir]
     * (`exchange-out` inside the app's cache, checked here), together at most [CopyArgs.cap] bytes, off the
     * main thread. Answers the tokens and how many did not fit (`tooLarge`) or could not be read
     * (`unreadable`). The held files go with the call: a second tap copies nothing twice.
     */
    @Command
    fun copyShared(invoke: Invoke) {
        val args = invoke.parseArgs(CopyArgs::class.java)
        val dir = File(args.dir)
        if (!IntakeRules.exchangeDir(dir, activity.cacheDir)) {
            invoke.reject("dir")
            return
        }
        val uris = synchronized(lock) {
            val held = exchange
            exchange = emptyList()
            held
        }
        Thread {
            dir.mkdirs()
            val tokens = JSArray()
            var tooLarge = 0
            var unreadable = 0
            var used = 0L
            for (uri in uris) {
                val token = randomToken()
                val target = File(dir, token)
                val room = minOf(args.cap - used, IntakeRules.MAX_EXCHANGE_FILE)
                val ok: Boolean? = try {
                    if (room < 0) {
                        false
                    } else {
                        activity.contentResolver.openInputStream(uri)?.use { input ->
                            target.outputStream().use { out -> IntakeRules.copyLimited(input, out, room) }
                        }
                    }
                } catch (_: Exception) {
                    null
                }
                when (ok) {
                    true -> {
                        try {
                            File(dir, "$token.name").writeText(IntakeRules.fitName(displayName(uri)))
                            tokens.put(token)
                            used += target.length()
                        } catch (_: Exception) {
                            target.delete()
                            File(dir, "$token.name").delete()
                            unreadable++
                        }
                    }
                    false -> {
                        target.delete()
                        tooLarge++
                    }
                    null -> {
                        target.delete()
                        unreadable++
                    }
                }
            }
            invoke.resolve(JSObject().apply {
                put("tokens", tokens)
                put("tooLarge", tooLarge)
                put("unreadable", unreadable)
            })
        }.start()
    }

    /** The provider's display name (Rust cleans it before it is shown or sent); never a document id of the URI. */
    private fun displayName(uri: Uri): String {
        return try {
            activity.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { c -> if (c.moveToFirst() && !c.isNull(0)) c.getString(0) else null }
                ?: ""
        } catch (_: Exception) {
            ""
        }
    }

    private fun randomToken(): String {
        val b = ByteArray(16)
        SecureRandom().nextBytes(b)
        return b.joinToString("") { "%02x".format(it) }
    }
}
