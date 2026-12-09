package com.area.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import com.area.mobile.data.ApiResult
import com.area.mobile.data.AreaApi
import com.area.mobile.data.ServerConfig
import com.area.mobile.ui.ServerAddressScreen
import com.area.mobile.ui.ServerStatus
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val config = ServerConfig(applicationContext)
        val api = AreaApi(config)

        setContent {
            MaterialTheme {
                var address by remember { mutableStateOf(config.address) }
                var status by remember { mutableStateOf<ServerStatus>(ServerStatus.Untested) }
                val scope = rememberCoroutineScope()

                ServerAddressScreen(
                    address = address,
                    status = status,
                    onAddressChange = {
                        address = it
                        status = ServerStatus.Untested
                    },
                    onSubmit = {
                        if (!ServerConfig.isValid(address)) {
                            status = ServerStatus.BadAddress
                        } else {
                            config.address = address
                            address = config.address
                            status = ServerStatus.Testing
                            scope.launch {
                                status = when (val r = api.ping()) {
                                    is ApiResult.Ok -> ServerStatus.Reachable
                                    is ApiResult.Failed -> ServerStatus.Unreachable(r.reason)
                                }
                            }
                        }
                    },
                )
            }
        }
    }
}
