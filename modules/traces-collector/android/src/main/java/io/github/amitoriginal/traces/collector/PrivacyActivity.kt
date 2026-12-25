package io.github.amitoriginal.traces.collector

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/** Leads from Health Connect to the page in the app that says what Traces does with the data. */
class PrivacyActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("traces://about")).setPackage(packageName))
    finish()
  }
}
