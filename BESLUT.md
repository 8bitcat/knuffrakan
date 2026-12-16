# BESLUT – Knuffrakan

- 2026-12-16: Ljudfelet på iPhone (Capacitors status 0 kastade alla ljudfiler, 54b9c31) släppt som självuppdatering 0.28.4 (3fef99a, inget nytt App Store-bygge). Bevis: tools/iphoneljud.mjs låtsas status 0 – gamla koden laddar 0 av 46 filer, nya alla 37 (lokalt och mot Pages); musictest + apptest gröna; paketets sha256 stämmer. Musiken i appen går via <audio>/syntes, inte fetch, så den rördes inte. Pushat med 8bitcats token per kommando (aktivt gh-konto är carlpalsson, byttes inte). Lyssning på riktig telefon: Carl behöver starta appen två gånger (hämtar + byter paket).
