package io.github.sgnemo.taschenmesser.exchangefiles

import androidx.core.content.FileProvider

/** Own subclass so the manifest entry does not collide with other FileProviders of the app. */
class ExchangeFileProvider : FileProvider()
