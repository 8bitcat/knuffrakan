import Foundation
import UIKit
import GameKit
import Capacitor

// Game Center för Backstreet Racing (1.1). JS når den som window.Capacitor.Plugins.GameCenter (js/gamecenter.js).
//   login()                         tyst inloggning: sätter GKLocalPlayer.authenticateHandler en gång. Apple visar själv
//                                   sin banner («Välkommen tillbaka»). Vill Apple visa en inloggningsruta sparas den och
//                                   visas först när spelaren själv öppnar Game Center (show), aldrig vid start.
//   status()                        samma svar som login, utan att starta något
//   submitScore({leaderboardId, value})
//   reportAchievement({achievementId, percent, banner?})
//   show({kind: dashboard|leaderboards|achievements, leaderboardId?})
// Väntade fel (inte inloggad, ingen anslutning, Game Center avstängt) ger resolve med ok:false/error, aldrig reject,
// så att spelet aldrig får ett ohanterat fel. Bara fel i anropet (id saknas) ger reject.
// Händelser: "authChanged" (samma data som login) och "closed" (Game Center-rutan stängd).
@objc(GameCenterPlugin)
public class GameCenterPlugin: CAPPlugin, CAPBridgedPlugin, GKGameCenterControllerDelegate {
    public let identifier = "GameCenterPlugin"
    public let jsName = "GameCenter"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "login", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submitScore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reportAchievement", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "delaBild", returnType: CAPPluginReturnPromise)
    ]

    // allt nedan läses och skrivs bara på huvudtråden
    private var handlerSatt = false
    private var harSvar = false
    private var vantar: [CAPPluginCall] = []
    private var senasteFel: String?
    private var inloggningsruta: UIViewController?

    private func lage() -> [String: Any] {
        let p = GKLocalPlayer.local
        var r: [String: Any] = ["available": true, "authenticated": p.isAuthenticated, "canSignIn": inloggningsruta != nil]
        if p.isAuthenticated {
            r["displayName"] = p.displayName
            r["underage"] = p.isUnderage
        }
        if let e = senasteFel { r["error"] = e }
        return r
    }

    // 1.4 (s7 Dela segern): delningsrutan med målgångsbilden. delaBild({base64, text?, url?}) → {ok, delad}
    @objc func delaBild(_ call: CAPPluginCall) {
        guard let b64 = call.getString("base64"), let data = Data(base64Encoded: b64), let bild = UIImage(data: data) else {
            call.reject("base64 saknas eller är ingen bild"); return
        }
        var saker: [Any] = [bild]
        if let t = call.getString("text"), !t.isEmpty { saker.append(t) }
        if let u = call.getString("url"), let url = URL(string: u) { saker.append(url) }
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController else { call.resolve(["ok": false]); return }
            let ruta = UIActivityViewController(activityItems: saker, applicationActivities: nil)
            if let pop = ruta.popoverPresentationController {
                pop.sourceView = vc.view
                pop.sourceRect = CGRect(x: vc.view.bounds.midX, y: vc.view.bounds.midY, width: 1, height: 1)
                pop.permittedArrowDirections = []
            }
            ruta.completionWithItemsHandler = { _, klar, _, _ in call.resolve(["ok": true, "delad": klar]) }
            vc.present(ruta, animated: true)
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(self.lage()) }
    }

    @objc func login(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.harSvar || GKLocalPlayer.local.isAuthenticated {
                call.resolve(self.lage())
                return
            }
            self.vantar.append(call)
            self.startaInloggning()
        }
    }

    private func startaInloggning() {
        guard !handlerSatt else { return }
        handlerSatt = true
        // Apple anropar den här igen när läget ändras (inloggad i Inställningar, tillbaka från bakgrunden …)
        GKLocalPlayer.local.authenticateHandler = { [weak self] ruta, fel in
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.harSvar = true
                self.inloggningsruta = GKLocalPlayer.local.isAuthenticated ? nil : ruta
                self.senasteFel = GKLocalPlayer.local.isAuthenticated ? nil : (fel.map { $0.localizedDescription } ?? (ruta != nil ? "sign-in-needed" : "not-authenticated"))
                let s = self.lage()
                let w = self.vantar
                self.vantar = []
                for c in w { c.resolve(s) }
                self.notifyListeners("authChanged", data: s)
            }
        }
    }

    private func tal(_ call: CAPPluginCall, _ nyckel: String) -> Double? {
        if let d = call.getDouble(nyckel), d.isFinite { return d }
        if let i = call.getInt(nyckel) { return Double(i) }
        if let s = call.getString(nyckel), let d = Double(s), d.isFinite { return d }
        return nil
    }

    @objc func submitScore(_ call: CAPPluginCall) {
        guard let id = call.getString("leaderboardId"), !id.isEmpty else { call.reject("leaderboardId saknas"); return }
        guard let v = tal(call, "value"), abs(v) < 9.0e18 else { call.reject("value saknas eller är inget tal"); return }
        guard GKLocalPlayer.local.isAuthenticated else { call.resolve(["ok": false, "error": "not-authenticated"]); return }
        GKLeaderboard.submitScore(Int(v.rounded()), context: 0, player: GKLocalPlayer.local, leaderboardIDs: [id]) { fel in
            if let fel = fel { call.resolve(["ok": false, "error": fel.localizedDescription]) } else { call.resolve(["ok": true]) }
        }
    }

    @objc func reportAchievement(_ call: CAPPluginCall) {
        guard let id = call.getString("achievementId"), !id.isEmpty else { call.reject("achievementId saknas"); return }
        let procent = max(0.0, min(100.0, tal(call, "percent") ?? 100.0))
        guard GKLocalPlayer.local.isAuthenticated else { call.resolve(["ok": false, "error": "not-authenticated"]); return }
        let a = GKAchievement(identifier: id)
        a.percentComplete = procent
        a.showsCompletionBanner = call.getBool("banner") ?? true
        GKAchievement.report([a]) { fel in
            if let fel = fel { call.resolve(["ok": false, "error": fel.localizedDescription]) } else { call.resolve(["ok": true]) }
        }
    }

    @objc func show(_ call: CAPPluginCall) {
        let typ = call.getString("kind") ?? "dashboard"
        let topplista = call.getString("leaderboardId") ?? ""
        DispatchQueue.main.async {
            guard var overst = self.bridge?.viewController else { call.resolve(["shown": false, "error": "no-view"]); return }
            while let p = overst.presentedViewController { overst = p }
            if !GKLocalPlayer.local.isAuthenticated {
                // spelaren bad själv om Game Center: nu får Apples inloggningsruta visas
                if let ruta = self.inloggningsruta {
                    overst.present(ruta, animated: true)
                    call.resolve(["shown": true, "signIn": true])
                } else {
                    call.resolve(["shown": false, "error": "not-authenticated"])
                }
                return
            }
            let gc: GKGameCenterViewController
            if !topplista.isEmpty {
                gc = GKGameCenterViewController(leaderboardID: topplista, playerScope: .global, timeScope: .allTime)
            } else {
                switch typ {
                case "leaderboards": gc = GKGameCenterViewController(state: .leaderboards)
                case "achievements": gc = GKGameCenterViewController(state: .achievements)
                default: gc = GKGameCenterViewController(state: .dashboard)
                }
            }
            gc.gameCenterDelegate = self
            overst.present(gc, animated: true)
            call.resolve(["shown": true])
        }
    }

    public func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
        gameCenterViewController.dismiss(animated: true)
        notifyListeners("closed", data: [:])
    }
}
