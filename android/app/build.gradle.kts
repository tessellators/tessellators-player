import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// Release signing: android/keystore.properties (never committed, see docs/BUILDING.md), or the
// file named in KEYSTORE_PROPERTIES (scripts/release.ps1 builds in a fresh clone and points here).
// storeFile is absolute or relative to the folder of that file.
// Without either, release builds are unsigned.
val signingFile = System.getenv("KEYSTORE_PROPERTIES")?.let { file(it) } ?: rootProject.file("keystore.properties")
// One version for all apps: desktop/package.json, "X.Y.Z" or a beta "X.Y.Z-beta".
// versionCode = (X*10000 + Y*100 + Z) * 10, plus 9 for a stable release: a beta sorts below its
// stable release, and every code is above v0.2.0's 200, so updates install over it.
val appVersion = Regex("\"version\"\\s*:\\s*\"(\\d+)\\.(\\d+)\\.(\\d+)(-beta)?\"")
    .find(rootProject.file("../desktop/package.json").readText())
    ?: error("no x.y.z or x.y.z-beta version in desktop/package.json")
val (vMajor, vMinor, vPatch) = appVersion.groupValues.subList(1, 4).map { it.toInt() }
val vBeta = appVersion.groupValues[4].isNotEmpty()

val signing = Properties().apply { if (signingFile.exists()) signingFile.inputStream().use { load(it) } }

android {
    namespace = "io.github.tessellators.player"
    compileSdk {
        version = release(37) { minorApiLevel = 1 }
    }

    defaultConfig {
        applicationId = "io.github.tessellators.player"
        minSdk = 33
        targetSdk = 37
        versionCode = (vMajor * 10000 + vMinor * 100 + vPatch) * 10 + if (vBeta) 0 else 9
        versionName = "$vMajor.$vMinor.$vPatch" + if (vBeta) "-beta" else ""
    }

    signingConfigs {
        if (signing.isNotEmpty()) {
            create("release") {
                storeFile = signingFile.resolveSibling(signing.getProperty("storeFile"))
                storePassword = signing.getProperty("storePassword")
                keyAlias = signing.getProperty("keyAlias")
                keyPassword = signing.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (signing.isNotEmpty()) signingConfig = signingConfigs.getByName("release")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }
}

// the address rule is tested with the same list as on the desktop
tasks.withType<Test>().configureEach { inputs.file(rootProject.file("../testdata/address-rule.json")) }

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2026.12.00")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.core:core-ktx:1.20.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.11.1")
    implementation("androidx.datastore:datastore-preferences:1.3.0")

    implementation("androidx.media3:media3-session:1.11.1")
    implementation("androidx.media3:media3-common:1.11.1")

    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-guava:1.11.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.13.0")
    implementation("com.squareup.okhttp3:okhttp:5.5.1")
    implementation("com.materialkolor:material-kolor:5.0.1")
    implementation("io.coil-kt.coil3:coil-compose:3.7.0")
    implementation("io.coil-kt.coil3:coil-network-okhttp:3.7.0")
    debugImplementation("io.coil-kt.coil3:coil-svg:3.7.0")
    testImplementation("junit:junit:4.13.2")
    constraints {
        // comes with Media3; versions before 33.7.2 have a known weakness (CVE-2026-102554)
        implementation("com.google.guava:guava:33.8.0-android")
    }
}
