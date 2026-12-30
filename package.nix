# SPDX-License-Identifier: AGPL-3.0-or-later
# Moonlight Vows. Copyright (C) 2026 Carol and Josh (jhdrummer3).
{ lib, stdenv, gjs, gtk3, gobject-introspection, wrapGAppsHook3, gst_all_1, at-spi2-core, libsoup_3, glib-networking
, gsettings-desktop-schemas, python3, espeak-ng, procps, piper-tts }:

stdenv.mkDerivation {
  pname = "moonlight-vows";
  version = "1.0.0";
  src = lib.cleanSource ./.;
  nativeBuildInputs = [ wrapGAppsHook3 gobject-introspection ];
  buildInputs = [ gjs gtk3 at-spi2-core libsoup_3 glib-networking gsettings-desktop-schemas
    gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good ];
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    d=$out/share/moonlight-vows
    mkdir -p $d/www $d/linux $out/bin
    cp www/tale.js www/sounds.js www/arcade.js www/game.js www/draw.js $d/www/
    cp linux/main.js linux/makesounds.js linux/speak_helper.py linux/app_voices.py $d/linux/
    cat > $out/bin/moonlight-vows <<SH
    #!${stdenv.shell}
    exec ${gjs}/bin/gjs $d/linux/main.js "\$@"
    SH
    chmod +x $out/bin/moonlight-vows
    install -Dm644 data/org.sona.MoonlightVows.desktop $out/share/applications/org.sona.MoonlightVows.desktop
    install -Dm644 data/org.sona.MoonlightVows.svg $out/share/icons/hicolor/scalable/apps/org.sona.MoonlightVows.svg
    runHook postInstall
  '';
  preFixup = ''
    gappsWrapperArgs+=(--prefix PATH : ${lib.makeBinPath [ python3 espeak-ng procps gjs ]} --set-default BP_PIPER ${piper-tts}/bin/piper)
  '';
  meta = {
    description = "Moonlight Vows: a romantic fantasy for adults, with dates, a wedding, a family, role plays and games, played by ear. An accessible audio game";
    license = lib.licenses.agpl3Plus;
    mainProgram = "moonlight-vows";
    platforms = lib.platforms.linux;
  };
}
