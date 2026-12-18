// swift-tools-version: 5.9
// Lokal Capacitor-plugin för Game Center (Kurvkungen 1.2). Paketnamnet och produkten måste heta
// KurvkungenGamecenter: det är namnet som cap sync räknar fram ur npm-namnet kurvkungen-gamecenter
// (CapApp-SPM/Package.swift) och som ios-linux/mall/Package.swift använder.
import PackageDescription

let package = Package(
    name: "KurvkungenGamecenter",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "KurvkungenGamecenter",
            targets: ["GameCenterPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "GameCenterPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "ios/Sources/GameCenterPlugin",
            linkerSettings: [.linkedFramework("GameKit")])
    ]
)
