// swift-tools-version: 5.9
// Lokal Capacitor-plugin för Game Center (Backstreet Racing 1.1). Paketnamnet och produkten måste heta
// KnuffrakanGamecenter: det är namnet som cap sync räknar fram ur npm-namnet knuffrakan-gamecenter
// (CapApp-SPM/Package.swift) och som ios-linux/mall/Package.swift använder.
import PackageDescription

let package = Package(
    name: "KnuffrakanGamecenter",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "KnuffrakanGamecenter",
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
