plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Die Oberfläche ist die Web-Version: web/ wandert beim Bauen als assets/web/ in die App.
val webAssets = layout.buildDirectory.dir("generated/webAssets")
val copyWeb = tasks.register<Sync>("copyWeb") {
    from(rootProject.file("web")) { exclude("firebase-config.js", "sw.js") }
    into(webAssets.map { it.dir("web") })
}

android {
    namespace = "com.hsk.learn"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.hsk.mandarin"
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 1)
        versionName = "1.0." + (System.getenv("GITHUB_RUN_NUMBER") ?: "0")
    }

    signingConfigs {
        getByName("debug") {
            storeFile = file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        debug {
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    sourceSets.getByName("main").assets.srcDir(webAssets.get().asFile)

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    // nur noch, um den Fortschritt der früheren App-Version zu lesen
    implementation("androidx.datastore:datastore-preferences:1.1.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // Abgleich mit der Web-App (Anmeldung und Datenbank). Ohne assets/firebase.json bleibt die App lokal.
    implementation(platform("com.google.firebase:firebase-bom:33.5.1"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    // Anmeldung mit dem Google-Konto des Geräts
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")

    testImplementation("junit:junit:4.13.2")
    // org.json ist in lokalen Tests sonst nur eine leere Hülle
    testImplementation("org.json:json:20240303")
}
