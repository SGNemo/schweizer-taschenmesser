package io.github.sgnemo.taschenmesser.exchangefiles

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.WebView
import androidx.activity.result.ActivityResult
import androidx.core.content.FileProvider
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.security.SecureRandom

@InvokeArg
class PickArgs {
    lateinit var dir: String
    var cap: Long = 0
}

@InvokeArg
class FileArgs {
    lateinit var root: String
    lateinit var path: String
    lateinit var name: String
    var mime: String = ""
}

/**
 * Device exchange on the phone (package 2c). Reached from Rust only – the web view has no command
 * of this plugin; every path comes from Rust and is checked again here:
 *  * `pick`: the system picker (several files); each one is copied into the cache folder Rust
 *    names (`<cache>/exchange-out/`) as `<32 hex>` plus `<32 hex>.name`, up to the cap; returns
 *    the tokens. Rust queues them by token.
 *  * `share`: the share sheet for one received file, as a read grant on a copy in
 *    `cacheDir/exchange-share/` (the received file itself stays where it is).
 *  * `save`: the system's „Speichern unter“ dialog; the file is copied where the user chose.
 *  * `readClip` (package 4): the clipboard's text, read once on the user's tap on „Zwischenablage
 *    senden“ (never in the background), with the source app's „vertraulich“ mark.
 * Nothing is logged; copies run off the main thread.
 */
@TauriPlugin
class ExchangeFilesPlugin(private val activity: Activity) : Plugin(activity) {
    private var pickDir: File? = null
    private var pickCap: Long = 0
    private var saveSource: File? = null

    /** Inside `root` (canonical), never `root` itself. */
    private fun inside(file: File, root: File): Boolean {
        val f = file.canonicalPath
        val r = root.canonicalPath
        return f.startsWith(r + File.separator)
    }

    /**
     * The clipboard's text and whether the app that copied it marked it sensitive
     * (`ClipDescription.EXTRA_IS_SENSITIVE`, Android 13+; read by its key so older versions answer `false`).
     * Called by Rust only, on the user's tap; nothing is kept here. At most [MAX_CLIP] characters
     * (the page refuses more than a card holds anyway). No text (empty, an image or file, nothing): `text` absent.
     */
    @Command
    fun readClip(invoke: Invoke) {
        val out = JSObject()
        try {
            val cm = activity.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
            val clip = cm?.primaryClip
            val item = clip?.takeIf { it.itemCount > 0 }?.getItemAt(0)
            // only text the user copied as text: a copied file or image (`content://`) or an intent is never read
            // or sent as its address
            val text = item?.text?.toString()
            if (!text.isNullOrEmpty()) out.put("text", text.take(MAX_CLIP))
            val extras = clip?.description?.extras
            out.put("sensitive", extras?.getBoolean(SENSITIVE_KEY, false) == true)
        } catch (_: Exception) {
            // no access (the app is not in front): nothing to send
            out.put("sensitive", false)
        }
        invoke.resolve(out)
    }

    @Command
    fun pick(invoke: Invoke) {
        val args = invoke.parseArgs(PickArgs::class.java)
        val dir = File(args.dir)
        if (!inside(dir, activity.cacheDir) || dir.name != "exchange-out") {
            invoke.reject("dir")
            return
        }
        pickDir = dir
        pickCap = args.cap
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        }
        try {
            startActivityForResult(invoke, intent, "picked")
        } catch (e: ActivityNotFoundException) {
            invoke.reject("unavailable")
        }
    }

    @ActivityCallback
    fun picked(invoke: Invoke, result: ActivityResult) {
        val dir = pickDir
        val data = result.data
        if (result.resultCode != Activity.RESULT_OK || dir == null || data == null) {
            invoke.resolve(picked(emptyList(), 0, 0))
            return
        }
        val uris = mutableListOf<Uri>()
        val clip = data.clipData
        if (clip != null) {
            for (i in 0 until clip.itemCount) clip.getItemAt(i).uri?.let { uris.add(it) }
        } else {
            data.data?.let { uris.add(it) }
        }
        val cap = pickCap
        Thread {
            dir.mkdirs()
            val tokens = mutableListOf<String>()
            var tooLarge = 0
            var unreadable = 0
            var used = 0L
            for (uri in uris.take(MAX_FILES)) {
                when (val copied = copy(uri, dir, cap - used)) {
                    is Copy.Done -> {
                        tokens.add(copied.token)
                        used += copied.size
                    }
                    Copy.TooLarge -> tooLarge++
                    Copy.Failed -> unreadable++
                }
            }
            unreadable += (uris.size - MAX_FILES).coerceAtLeast(0)
            invoke.resolve(picked(tokens, tooLarge, unreadable))
        }.start()
    }

    private sealed class Copy {
        class Done(val token: String, val size: Long) : Copy()
        object TooLarge : Copy()
        object Failed : Copy()
    }

    /** Copies one picked file, at most `room` bytes; a file over it leaves nothing behind. */
    private fun copy(uri: Uri, dir: File, room: Long): Copy {
        val token = randomToken()
        val target = File(dir, token)
        val name = displayName(uri)
        return try {
            val size = activity.contentResolver.openInputStream(uri)?.use { input ->
                target.outputStream().use { out ->
                    val buf = ByteArray(1 shl 16)
                    var total = 0L
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        total += n
                        if (total > room || total > MAX_FILE) return@use -1L
                        out.write(buf, 0, n)
                    }
                    total
                }
            } ?: return Copy.Failed.also { target.delete() }
            if (size < 0) {
                target.delete()
                Copy.TooLarge
            } else {
                File(dir, "$token.name").writeText(name)
                Copy.Done(token, size)
            }
        } catch (e: Exception) {
            target.delete()
            Copy.Failed
        }
    }

    /** The picked file's own name (at most 255 bytes; Rust cleans it before it is shown or sent). */
    private fun displayName(uri: Uri): String {
        var name = ""
        try {
            activity.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { c -> if (c.moveToFirst()) name = c.getString(0) ?: "" }
        } catch (e: Exception) {
            name = ""
        }
        val bytes = name.toByteArray(Charsets.UTF_8)
        if (bytes.size <= 255) return name
        // cut on a character boundary
        var cut = name
        while (cut.toByteArray(Charsets.UTF_8).size > 255) cut = cut.dropLast(1)
        return cut
    }

    private fun randomToken(): String {
        val b = ByteArray(16)
        SecureRandom().nextBytes(b)
        return b.joinToString("") { "%02x".format(it) }
    }

    private fun picked(tokens: List<String>, tooLarge: Int, unreadable: Int): JSObject {
        val out = JSObject()
        val list = JSArray()
        tokens.forEach { list.put(it) }
        out.put("tokens", list)
        out.put("tooLarge", tooLarge)
        out.put("unreadable", unreadable)
        return out
    }

    /**
     * A received file Rust named: inside the folder of received files (`…/exchange/files`, itself
     * inside the app's own data), a plain file.
     */
    private fun received(args: FileArgs): File? {
        val root = File(args.root)
        val file = File(args.path)
        if (root.name != "files" || root.parentFile?.name != "exchange") return null
        if (!inside(root, File(activity.applicationInfo.dataDir))) return null
        if (!inside(file, root) || !file.isFile) return null
        return file
    }

    /** The last shared copy goes when the app starts again (the chooser says nothing when done). */
    override fun load(webView: WebView) {
        Thread { File(activity.cacheDir, "exchange-share").deleteRecursively() }.start()
    }

    @Command
    fun share(invoke: Invoke) {
        val args = invoke.parseArgs(FileArgs::class.java)
        val file = received(args) ?: return invoke.reject("gone")
        val name = safeName(args.name) ?: return invoke.reject("name")
        Thread {
            try {
                val dir = File(activity.cacheDir, "exchange-share")
                // one shared copy at a time: the last one goes
                dir.listFiles()?.forEach { it.delete() }
                dir.mkdirs()
                val copy = File(dir, name)
                file.inputStream().use { input -> copy.outputStream().use { input.copyTo(it) } }
                val uri = FileProvider.getUriForFile(
                    activity,
                    "${activity.packageName}.exchangefiles.fileprovider",
                    copy
                )
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = args.mime.ifEmpty { "application/octet-stream" }
                    putExtra(Intent.EXTRA_STREAM, uri)
                    // the grant reaches the chosen app through the chooser only with clip data
                    clipData = ClipData.newRawUri(null, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                activity.runOnUiThread {
                    try {
                        activity.startActivity(Intent.createChooser(send, null))
                        invoke.resolve()
                    } catch (e: ActivityNotFoundException) {
                        invoke.reject("unavailable")
                    }
                }
            } catch (e: Exception) {
                invoke.reject("failed")
            }
        }.start()
    }

    @Command
    fun save(invoke: Invoke) {
        val args = invoke.parseArgs(FileArgs::class.java)
        val file = received(args) ?: return invoke.reject("gone")
        saveSource = file
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = args.mime.ifEmpty { "application/octet-stream" }
            putExtra(Intent.EXTRA_TITLE, safeName(args.name) ?: return invoke.reject("name"))
        }
        try {
            startActivityForResult(invoke, intent, "saved")
        } catch (e: ActivityNotFoundException) {
            invoke.reject("unavailable")
        }
    }

    @ActivityCallback
    fun saved(invoke: Invoke, result: ActivityResult) {
        val source = saveSource
        val target = result.data?.data
        saveSource = null
        val out = JSObject()
        if (result.resultCode != Activity.RESULT_OK || source == null || target == null) {
            out.put("saved", false)
            invoke.resolve(out)
            return
        }
        Thread {
            try {
                activity.contentResolver.openOutputStream(target)?.use { o ->
                    source.inputStream().use { it.copyTo(o) }
                } ?: throw IllegalStateException()
                out.put("saved", true)
                invoke.resolve(out)
            } catch (e: Exception) {
                invoke.reject("failed")
            }
        }.start()
    }

    /** A plain file name for the copy: no folder parts (Rust cleaned it already, never empty). */
    private fun safeName(name: String): String? {
        val base = name.substringAfterLast('/').substringAfterLast('\\').trim()
        return if (base.isEmpty() || base == "." || base == "..") null else base
    }

    private companion object {
        const val MAX_FILES = 20
        const val MAX_FILE = 4L * 1024 * 1024 * 1024

        /** `ClipDescription.EXTRA_IS_SENSITIVE` (API 33); the key itself, so older SDK levels compile and read `false`. */
        const val SENSITIVE_KEY = "android.content.extra.IS_SENSITIVE"

        /** More than a card can carry (16 KiB UTF-8) is cut here; the page says it is too long. */
        const val MAX_CLIP = 20_000
    }
}
