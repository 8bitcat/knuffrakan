# Appvärdena för bygget i WSL (kopierat från mobilfabriken/ios-linux 2026-12-13). Knuffrakan har bara en variant.
#   . ios-linux/variant.sh [knuffrakan]     sätter VARIANT APPNAMN BUNDLE APPID NAMN SCHEMA
# APPNAMN = SwiftPM-produkten (körbara filen, modulen, ~/xt/<APPNAMN>, ~/xt/ut-<APPNAMN>/<APPNAMN>.ipa).
# APPID = appens Apple ID i App Store Connect. NAMN = namnet under ikonen (CFBundleDisplayName).
VARIANT=${1:-knuffrakan}
case "$VARIANT" in
  knuffrakan) APPNAMN=Knuffrakan; BUNDLE=io.eightbitcat.knuffrakan; APPID=6845650949; NAMN="Crash Racing"; SCHEMA=knuffrakan ;;
  *) echo "okänd variant «$VARIANT» (bara knuffrakan)" >&2; return 1 2>/dev/null || exit 1 ;;
esac
export VARIANT APPNAMN BUNDLE APPID NAMN SCHEMA
