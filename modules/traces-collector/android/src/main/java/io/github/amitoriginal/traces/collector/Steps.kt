package io.github.amitoriginal.traces.collector

import android.content.Context
import android.content.Intent
import android.health.connect.HealthConnectManager
import android.os.Build
import androidx.annotation.RequiresApi
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.FloorsClimbedRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.time.TimeRangeFilter
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId

/** Reads steps, distance and floors of whole days from Health Connect. It never writes there. */
internal object Steps {
  val kinds = setOf(HealthPermission.getReadPermission(StepsRecord::class), HealthPermission.getReadPermission(DistanceRecord::class), HealthPermission.getReadPermission(FloorsClimbedRecord::class))
  /** Steps come first, because without them the others are of no use. */
  val wanted = kinds + HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY

  /** The page where someone allows what they have refused for good. */
  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  fun settings(context: Context): Intent = Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS).putExtra(Intent.EXTRA_PACKAGE_NAME, context.packageName)

  fun isAvailable(context: Context) = HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE

  /** Steps alone are enough. Distance and floors are more than many phones count. */
  suspend fun access(context: Context): String {
    if (!isAvailable(context)) return "unavailable"
    val granted = HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions()
    return if (HealthPermission.getReadPermission(StepsRecord::class) in granted) "granted" else "unasked"
  }

  /** One entry for each day from one to another that has anything. Health Connect counts two devices only once. */
  suspend fun read(context: Context, from: Instant, to: Instant): List<Map<String, Any>> {
    val zone = ZoneId.systemDefault()
    val first: LocalDate = from.atZone(zone).toLocalDate()
    val client = HealthConnectClient.getOrCreate(context)
    val granted = client.permissionController.getGrantedPermissions()
    val metrics = buildSet {
      if (HealthPermission.getReadPermission(StepsRecord::class) in granted) add(StepsRecord.COUNT_TOTAL)
      if (HealthPermission.getReadPermission(DistanceRecord::class) in granted) add(DistanceRecord.DISTANCE_TOTAL)
      if (HealthPermission.getReadPermission(FloorsClimbedRecord::class) in granted) add(FloorsClimbedRecord.FLOORS_CLIMBED_TOTAL)
    }
    if (metrics.isEmpty()) return emptyList()
    val range = TimeRangeFilter.between(first.atStartOfDay(), to.atZone(zone).toLocalDateTime())
    return client.aggregateGroupByPeriod(AggregateGroupByPeriodRequest(metrics, range, Period.ofDays(1))).mapNotNull { day ->
      val values = listOfNotNull(
        day.result[StepsRecord.COUNT_TOTAL]?.let { "steps" to it.toDouble() },
        day.result[DistanceRecord.DISTANCE_TOTAL]?.let { "metres" to it.inMeters },
        day.result[FloorsClimbedRecord.FLOORS_CLIMBED_TOTAL]?.let { "floors" to it },
      )
      if (values.isEmpty()) null else mapOf("date" to day.startTime.toLocalDate().toString()) + values
    }
  }
}

/** Opens Health Connect's own question, up to Android 13. The answer is looked up afterwards, so nothing comes back here. */
internal class AskForSteps : AppContextActivityResultContract<String, Unit> {
  private val contract = PermissionController.createRequestPermissionResultContract()
  override fun createIntent(context: Context, input: String): Intent = contract.createIntent(context, Steps.wanted)
  override fun parseResult(input: String, resultCode: Int, intent: Intent?) = Unit
}
