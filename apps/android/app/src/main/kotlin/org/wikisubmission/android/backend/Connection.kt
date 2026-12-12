package org.wikisubmission.android.backend

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow

/**
 * Whether the phone has a connection, as the iOS app's `Connection`: the system's default network,
 * watched from launch. What waited for the account goes when one returns (`returned`), rather
 * than at the next launch. The network says one is there, never that the site answers, so a read
 * still handles its own failure.
 */
class Connection {
  private val state = MutableStateFlow(true)

  /** True until the system says otherwise, so nothing is held back before its first answer. */
  val online: StateFlow<Boolean> = state

  @Volatile private var costly = false

  /** Whether the connection is metered (cellular, a hotspot), where the Library's text waits for Wi-Fi. */
  val metered: Boolean get() = costly
  private val back = MutableSharedFlow<Unit>(extraBufferCapacity = 1, onBufferOverflow = BufferOverflow.DROP_OLDEST)

  /** A connection returned, or a metered one gave way to one that is not. */
  val returned: SharedFlow<Unit> = back

  /** Starts watching; once, at launch. */
  fun start(context: Context) {
    val manager = context.getSystemService(ConnectivityManager::class.java) ?: return
    manager.registerDefaultNetworkCallback(
      object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
          take(
            online = capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED),
            costly = !capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED),
          )
        }

        override fun onLost(network: Network) = take(online = false, costly = false)
      },
    )
  }

  /** What the system said. A change for the better tells `returned`. */
  @Synchronized
  fun take(online: Boolean, costly: Boolean) {
    val better = online && (!state.value || (this.costly && !costly))
    state.value = online
    this.costly = costly
    if (better) back.tryEmit(Unit)
  }
}
