package com.yqxyy.english

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import com.bilibili.pure.ui.login.LoginScreen
import com.bilibili.pure.ui.theme.BilibiliPureTheme

class BiliStudyLoginActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            BilibiliPureTheme {
                LoginScreen(onBack={ finish() },onLoginSuccess={ setResult(RESULT_OK);finish() })
            }
        }
    }
}
