#!/usr/bin/env bash
# Gör xtools .app till en App Store-ipa: asset-katalog (accord i stället för actool), Info.plist-nycklar som Xcode
# sätter (DT*), App Store-profil, entitlements och signering med distributionscertifikatet (rcodesign).
#   bash ios-linux/paketera.sh <signmapp med cert.der + profil.mobileprovision> <privat nyckel (PEM)> [knuffrakan]
# Skriver ~/xt/ut-<APPNAMN>/<APPNAMN>.ipa (variant.sh; Knuffrakan). Nyckeln läses bara av rcodesign,
# skrivs aldrig ut eller kopieras. accord och rcodesign ligger i ~/bin (PATH via env.sh).
set -euo pipefail
SIGN=${1:?signmapp}
NYCKEL=${2:?nyckel}
HAR=$(cd "$(dirname "$0")" && pwd)
. "$HAR/variant.sh" "${3:-knuffrakan}"
REPO=$(cd "$HAR/.." && pwd)
PROJ="${PROJ:-$HOME/xt/$APPNAMN}"
# En utmapp per app: två byggen får köra samtidigt (BYGGKO), och rm -rf nedan får aldrig tömma ett annat bygge
UT="${UTMAPP:-$HOME/xt/ut-$APPNAMN}"
SDKX="$HOME/.swiftpm/swift-sdks/darwin.artifactbundle/Xcode.app"

rm -rf "$UT" && mkdir -p "$UT/Payload" "$UT/tmp"
cp -a "$PROJ/xtool/$APPNAMN.app" "$UT/Payload/"
APP="$UT/Payload/$APPNAMN.app"
rm -rf "$APP/_CodeSignature" "$APP/embedded.mobileprovision"
chmod 755 "$APP/$APPNAMN"   # xtool lämnar binären utan x-bit i WSL (bygge 6 gick ändå igenom); Xcode-ipa:er har 755
find "$APP/Frameworks" -name _CodeSignature -type d -prune -exec rm -rf {} +

# 1. asset-katalogen: appens Assets.xcassets (AppIcon 1024, Splash) + bakgrundsfärgen för startskärmen.
#    --include-all-app-icons: övriga *.appiconset (AppIcon-Krasch, p7) blir alternativa ikoner (CFBundleAlternateIcons),
#    som produktsidetestet (PPO) i App Store Connect kräver att bygget har.
KAT="$UT/tmp/Assets.xcassets"
cp -a "$REPO/app/ios/App/App/Assets.xcassets" "$KAT"
cp -a "$HAR/mall/LaunchBackground.colorset" "$KAT/"
accord --compile "$APP" --platform iphoneos --minimum-deployment-target 15.0 \
  --app-icon AppIcon --include-all-app-icons --target-device iphone --target-device ipad \
  --output-partial-info-plist "$UT/tmp/partial.plist" "$KAT" > "$UT/tmp/accord-resultat.plist"
ls -la "$APP" | grep -E 'Assets.car|AppIcon' || true

# 2. Info.plist: ikonnycklarna från accord + startskärm + de nycklar Xcode alltid sätter (DT*)
python3 - "$APP/Info.plist" "$UT/tmp/partial.plist" "$SDKX" <<'PY'
import plistlib, sys, glob
info_p, partial_p, X = sys.argv[1:4]
info = plistlib.load(open(info_p, 'rb'))
info.update(plistlib.load(open(partial_p, 'rb')))
info['UILaunchScreen'] = {'UIColorName': 'LaunchBackground', 'UIImageName': 'Splash', 'UIImageRespectsSafeAreaInsets': False}
ver = plistlib.load(open(X + '/Contents/version.plist', 'rb'))
sdk = glob.glob(X + '/Contents/Developer/Platforms/iPhoneOS.platform/Developer/SDKs/iPhoneOS*.sdk')[0]
sysver = plistlib.load(open(sdk + '/System/Library/CoreServices/SystemVersion.plist', 'rb'))
sdkset = plistlib.load(open(sdk + '/SDKSettings.plist', 'rb'))
x = ver['CFBundleShortVersionString'].split('.') + ['0', '0']
info.update({
    'DTPlatformName': 'iphoneos',
    'DTPlatformVersion': sdkset['Version'],
    'DTPlatformBuild': sysver['ProductBuildVersion'],
    'DTSDKName': sdkset['CanonicalName'],
    'DTSDKBuild': sysver['ProductBuildVersion'],
    'DTXcode': f'{int(x[0]):02d}{x[1]}{x[2]}'[-4:].rjust(4, '0'),
    'DTXcodeBuild': ver['ProductBuildVersion'],
    'DTCompiler': 'com.apple.compilers.llvm.clang.1_0',
    'BuildMachineOSBuild': '25C56',
})
plistlib.dump(info, open(info_p, 'wb'), fmt=plistlib.FMT_XML)
print('Info.plist:', {k: info[k] for k in ['CFBundleIdentifier', 'CFBundleShortVersionString', 'CFBundleVersion', 'DTXcode', 'DTXcodeBuild', 'DTSDKName']},
      'ikon:', info['CFBundleIcons']['CFBundlePrimaryIcon']['CFBundleIconName'])
PY

# 2b. lld skriver minos (15.0) som SDK-version i LC_BUILD_VERSION → ITMS-90725. Sätt SDK:ts version (före signering).
SDKVER=$(python3 -c "import plistlib,glob,sys; print(plistlib.load(open(glob.glob(sys.argv[1]+'/Contents/Developer/Platforms/iPhoneOS.platform/Developer/SDKs/iPhoneOS*.sdk')[0]+'/SDKSettings.plist','rb'))['Version'])" "$SDKX")
python3 "$HAR/macho-sdk.py" "$APP/$APPNAMN" "$SDKVER"

# 3. profil + entitlements (teamets id ur profilen)
cp "$SIGN/profil.mobileprovision" "$APP/embedded.mobileprovision"
python3 - "$SIGN/profil.mobileprovision" "$PROJ/App.entitlements" "$UT/tmp/ent.plist" <<'PY'
import plistlib, sys
raw = open(sys.argv[1], 'rb').read()
prof = plistlib.loads(raw[raw.index(b'<?xml'):raw.index(b'</plist>') + 8])
pe = prof['Entitlements']
team = prof['TeamIdentifier'][0]
ent = plistlib.load(open(sys.argv[2], 'rb'))
ent.update({
    'application-identifier': pe['application-identifier'],
    'com.apple.developer.team-identifier': team,
    'get-task-allow': False,
    'beta-reports-active': True,
})
saknas = [k for k in ent if k not in pe]
if saknas:  # ITMS-90163 (School Tycoon 13 dec): stoppa här i stället för att Apple avvisar bygget
    sys.exit('STOPP: profilen tillåter inte ' + ', '.join(saknas) + ' – slå på kapabiliteten på app-id:t och skapa om profilen '
             '(aps-environment = PUSH_NOTIFICATIONS), eller ta bort nyckeln ur App.entitlements. Se APPLE-FEL.md.')
plistlib.dump(ent, open(sys.argv[3], 'wb'), fmt=plistlib.FMT_XML)
print('entitlements:', sorted(ent), 'team', team, 'profil', prof['Name'])
PY

# 4. signera (ramverken först, sedan appen med entitlements)
for fw in "$APP"/Frameworks/*.framework; do
  rcodesign sign --pem-file "$NYCKEL" --certificate-der-file "$SIGN/cert.der" "$fw" > "$UT/tmp/sign-$(basename "$fw").log" 2>&1
done
rcodesign sign --shallow --pem-file "$NYCKEL" --certificate-der-file "$SIGN/cert.der" \
  --entitlements-xml-file "$UT/tmp/ent.plist" "$APP" > "$UT/tmp/sign-app.log" 2>&1
rcodesign verify "$APP/$APPNAMN" 2>&1 | tail -2 || true

# 5. ipa
(cd "$UT" && rm -f "$APPNAMN.ipa" && zip -qry "$APPNAMN.ipa" Payload)
ls -la "$UT/$APPNAMN.ipa"
