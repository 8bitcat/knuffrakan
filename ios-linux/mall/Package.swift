// swift-tools-version: 5.9
// Mall: appen som SwiftPM-app (forbered.sh fyller i namnet efter varianten, variant.sh) för xtool (bygge utan Mac, i WSL).
// Samma beroenden som app/ios/App/CapApp-SPM/Package.swift (Capacitor 8.6.2 + Kurvkungens åtta plugins); plugins/
// fylls av ios-linux/forbered.sh med kopior ur app/node_modules.
import PackageDescription

let package = Package(
    name: "@APPNAMN@",
    platforms: [.iOS(.v15)],
    products: [
        .library(name: "@APPNAMN@", targets: ["@APPNAMN@"]),
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", exact: "8.6.2"),
        .package(name: "CapacitorCommunityInAppReview", path: "plugins/in-app-review"),
        .package(name: "CapacitorApp", path: "plugins/app"),
        .package(name: "CapacitorLocalNotifications", path: "plugins/local-notifications"),
        .package(name: "CapacitorPushNotifications", path: "plugins/push-notifications"),
        .package(name: "CapgoCapacitorUpdater", path: "plugins/capacitor-updater"),
        .package(name: "CapgoNativePurchases", path: "plugins/native-purchases"),
        // 1.2: iOS delningsruta (flerspel8.dela, tornet 2026-12-15)
        .package(name: "CapacitorShare", path: "plugins/share"),
        // 1.2: Game Center, lokal plugin i app/plugins/kurvkungen-gamecenter (forbered.sh kopierar den hit)
        .package(name: "KurvkungenGamecenter", path: "plugins/kurvkungen-gamecenter"),
    ],
    targets: [
        .target(
            name: "@APPNAMN@",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm"),
                .product(name: "CapacitorCommunityInAppReview", package: "CapacitorCommunityInAppReview"),
                .product(name: "CapacitorApp", package: "CapacitorApp"),
                .product(name: "CapacitorLocalNotifications", package: "CapacitorLocalNotifications"),
                .product(name: "CapacitorPushNotifications", package: "CapacitorPushNotifications"),
                .product(name: "CapgoCapacitorUpdater", package: "CapgoCapacitorUpdater"),
                .product(name: "CapgoNativePurchases", package: "CapgoNativePurchases"),
                .product(name: "CapacitorShare", package: "CapacitorShare"),
                .product(name: "KurvkungenGamecenter", package: "KurvkungenGamecenter"),
            ]
        ),
    ]
)
