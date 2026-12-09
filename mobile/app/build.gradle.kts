plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.area.mobile"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.area.mobile"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1"
    }

    buildTypes {
        release {
            // MVP: signed with the debug key so the APK installs from the CI artifact.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    buildFeatures { compose = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    // Contract 8.1: both tokens in EncryptedSharedPreferences, keyed from the
    // Android Keystore. This is the first claim SEC-AUTH has to demonstrate.
    implementation("androidx.security:security-crypto:1.0.0")
}
