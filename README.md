# KREISKICKER Motion Capture Studio — Alpha 1.6

Browserbasiertes lokales Motion Capture für Godot 4 und Mixamo-GLB-Rigs.

## Start mit GitHub Pages
1. Repository Settings > Pages.
2. Build and deployment: Deploy from a branch.
3. Branch: main, Ordner: / (root), Save.
4. Sobald GitHub Pages bereit ist, die dort angezeigte HTTPS-Adresse öffnen.
Alternativ lokal: im Repository-Ordner `python -m http.server 8000`, dann http://localhost:8000 im Browser aufrufen. Nicht per file:// öffnen.

## Aufnahme
- Demo prüft die Timeline ohne Webcam.
- Live-Kamera starten, Kameraberechtigung erlauben, gesamten Körper einschließlich Füße im Bild halten. Gut beleuchteter, ruhiger Hintergrund. Nur eine Person.
- Frontal, aufrecht stehen und Neutralpose kalibrieren drücken. Dies kalibriert die horizontale Orientierung, nicht die Anatomie.
- Lite für schwächere Geräte, Full als Standard, Heavy für langsamere/genauere Analyse.
- Bei Sprüngen Konfidenz erhöhen; für schnelle Schüsse die Glättung reduzieren. Vorschau-Spiegelung verändert nicht die exportierten Körperseiten.
- Aufnahme starten, Bewegung ausführen, Stop. Alternativ ein lokales MP4/unterstütztes Video laden und frameweise analysieren.
- Timeline: IN/OUT, schneiden, Frame löschen, Undo, Bone-Rotation in Grad für Frame oder Bereich, Glättung und Loop-Übergang.

## Originales Kreiskicker-Rig
Importiere dein geriggtes Spieler-GLB (nicht nur OBJ/ungeriggtes Mesh). Mixamo-Bone-Namen werden automatisch erkannt; andere Namen im Mapping manuell zuweisen. Das mitgelieferte Rig ist ein generisches Mixamo-artiges Referenzskelett, kein Original-Kreiskicker-Modell. Das Original war nicht verfügbar. Rest-Pose und Knochenhierarchie bleiben beim Export erhalten. Nicht zugeordnete Bones werden nicht animiert. Nutze das Modell in seiner unveränderten Rest-Pose.

## Godot 4
Animiertes GLB exportieren und in Godot importieren. AnimationPlayer bzw. AnimationLibrary im importierten Modell prüfen; für bestehende Spieler dieselbe Rest-Pose, Bone-Namen und Hierarchie verwenden. JSON enthält lokale absolute Quaternionen und Rest-Transforms. Der optionale Importer godot/mocap_take_importer.gd bricht bei Rest-Transform-Abweichungen ab. BVH nur für das mitgelieferte Referenzrig, in Zentimetern.

## Tracking Alpha 1.2
- MediaPipe Pose Landmarker: 33 Körperpunkte, Weltkoordinaten, GPU/CPU-Fallback.
- Per-Joint-Konfidenz, adaptiver Landmark-Filter, Quaternion-Glättung, Halten unsicherer Gelenke und Torso-/Beckenorientierung aus mehreren Punkten.
- In-place-Animation: keine globale Laufdistanz, keine Foot-Lock-IK, kein vollständiges Fingertracking. Verdeckungen, Bodenkontakt, schnelle Drehungen und Bewegungen auf dem Boden bleiben bei einer Kamera schwierig. Die Messung ist geschätzt, kein optisches Mehrkamerasystem.
- Aufnahme-FPS ist ein Zielwert; verworfene Frames werden gezählt. Video und Modell werden lokal verarbeitet, externe Bibliotheken und KI-Gewichte über CDN geladen.
- Browser-, iPhone-Webcam- und Godot-Laufzeittests sind noch erforderlich; diese Alpha ist keine validierte Produktionslösung.

Abhängigkeiten: Three.js 0.169.0, MediaPipe Tasks Vision 0.10.22-rc.20250304. Internetverbindung erforderlich. Kamera nur auf HTTPS oder localhost.

## Update Alpha 1.2 — Kamera und Retargeting
- Sport, Balanced und Stable: vorkonfigurierte Konfidenz, Glättung und Aufnahme-FPS.
- Framezeitbasierte adaptive Filterung, Landmark-Hysterese, Ablehnung einzelner Ausreißer, kontrollierte Wiedererkennung nach Trackingverlust.
- Hüft- und Schulterorientierung getrennt berechnet, Rotation über die Wirbelsäule verteilt. Terminal-Bone-Fallback für Mixamo-Varianten ohne Hand-/Kopf-Endbone; Handflächen-Roll nur bei vorhandenen Fingerknochen und ausreichender Sichtbarkeit, Fuß-Roll aus Knöchel/Ferse geschätzt.
- Neutralpose aus 5–12 hochwertigen Frames: frontal und aufrecht stehen, nicht bewegen, dann kalibrieren. Die Kalibrierung betrifft die Blickrichtung.
- Diagnose zeigt Trackingqualität pro Körperpartie, berechnete/gehaltene Bones und KI-Latenz. Nach Trackingverlust bleibt die letzte Pose sichtbar; die Rückkehr wird begrenzt geglättet. Schwache Frames werden nicht als neue Aufnahme-Frames gespeichert.
- Videoanalyse verwendet Quellzeit statt Rechnergeschwindigkeit für die Rig-Filterung. Live-Analyse passt ihr Tempo an die Erkennungslatenz an.
- Für schnelle Fußballbewegungen Sport, für ruhige Posen Stable. Bei fehlenden Hand-/Fußdetails Original-Rig und Mapping kontrollieren. Kein garantierter Bodenkontakt, keine exakte Fingerpose, kein Root-Motion-Tracking. Webcam-/Godot-Tests mit Originalrig stehen aus.

## Alpha 1.4 — Live Capture
- Live-Vorschau ohne Aufnahme: Live-Kamera starten; erst bei gewünschtem Take Aufnahme drücken. Status zeigt Kamera aus, KI lädt, Live, Pause oder Aufnahme.
- Front-/Rückkamera wechseln, Live-Vorschau pausieren und fortsetzen. Kameraberechtigung wird vor dem KI-Download angefordert; alternative Kamera-Constraints bei Gerätefehlern.
- Neue Videoframes statt wiederholter Analyse desselben Bildes (requestVideoFrameCallback, mit Browser-Fallback). Auto-Eingangsauflösung 480/640 längste Kante, High bis 960; 3D-Rendering auf 30 FPS begrenzt, Pixeldichte reduziert. Verarbeitung bleibt lokal; die tatsächlich erreichbare Rate hängt von Gerät und Modell ab.
- Gesichtsorientierung aus Nase und Ohren, weniger rekursive Matrixupdates; synthetischer Rig-Regressionstest prüft Kalibrierung, Armhebung, gehaltene verdeckte Gelenke und Quaternionen. Der Pages-Build führt npm test aus.
- Pages-Quelle GitHub Actions. Aktueller Deployment-Status im Actions-Tab. Keine echte Webcam-Messung, kein Original-Kreiskicker-Rig-Test in dieser Umgebung.

## Alpha 1.5 — Original Kreiskicker Gold Rig
Originalquelle: Kreiskicker Gold 0.6 VAR Mobile Test 0.2, assets/field/field_mixamo.glb. Die 49 Gelenke wurden mit assets/keeper/keeper_soccer_pack.glb und assets/allendorf/kits/generic_field.glb verglichen: Gelenknamen, Hierarchie, lokale Translation und Quaternionrotation identisch. Standardrig ist die Originalhierarchie, numerische Werte auf 9 Nachkommastellen gerundet. Die sichtbaren zylindrischen Knochen sind eine neue Vorschaugeometrie, nicht das originale Spieler-Mesh. Originales generic_field.glb kann lokal importiert werden. Fingerknochen bleiben vorhanden, ihre Einzelbewegungen werden nicht erfasst. Export GLB/JSON für Originalrig, BVH nur für optionales generisches Referenzrig. Godot-Laufzeitprüfung weiterhin erforderlich.

## Alpha 1.6 — Mac / Webcam
- Automatische Standardkamera ohne erzwungenen Front-/Rückkamera-Modus auf Desktop. Kameraauswahl über enumerateDevices, aktualisiert nach Freigabe und bei Gerätewechsel.
- FaceTime HD, USB-Webcams und Continuity Camera können ausgewählt werden, sofern macOS und Browser diese als Videoeingabegeräte bereitstellen. Gewählte Geräte werden per deviceId angefordert. Nur Video, kein Mikrofon.
- Mac: in Safari/Chrome den Kamerazugriff für die HTTPS-Webseite erlauben; gegebenenfalls Systemeinstellungen → Datenschutz & Sicherheit → Kamera prüfen. Kameranamen erscheinen häufig erst nach Freigabe. Status zeigt aktive Kamera und verfügbare Auflösung/FPS.
- Safari-Fallback auf die Videozeit, wenn requestVideoFrameCallback ausbleibt. Original-Kreiskicker-Rig unverändert. Kein physischer Mac-Webcam-Test durchgeführt.

## Alpha 1.7 — Kamera aktivieren
Der grüne Button im Kopfbereich ruft getUserMedia unmittelbar beim Klick auf, auch wenn das 3D-Studio noch nicht geladen ist. Standardkamera ohne erzwungene Auflösung oder Ausrichtung; Mikrofon bleibt aus. Ein bereits geöffneter Stream wird an die Tracking-Engine übergeben. Falls die KI nicht lädt, bleibt das Kamerabild sichtbar. Kamera- und Berechtigungsfehler werden angezeigt. Physischer Mac-Test noch offen.

## Alpha 1.8 — Sprachsteuerung
Mikrofon im Studio ausdrücklich aktivieren. Deutsche Sprachbefehle Start, Stopp, Zeige, Löschen, Rückgängig, Live, Pause, Kalibrieren und Mikrofon aus. Start ersetzt vorhandenen Take ohne Dialog, vorheriger Stand bleibt im Undo-Verlauf; Löschen ist rückgängig machbar. Kein automatischer Mikrofonstart, nur vollständige bekannte Befehle, keine Audioaufnahme im Take. Je nach Browser kann der Sprachdienst Audio online verarbeiten. Chrome empfohlen, Safari je nach Unterstützung. Physischer Mikrofontest noch offen.

## Alpha 1.9 — Mikrofonfreigabe und Live-Pegel
Der Button fordert getUserMedia({audio:true,video:false}) direkt an. Freigabestatus, Gerätename und tatsächlicher RMS-Pegel (dBFS, −60 bis 0) über Web Audio; keine Wiedergabe über Lautsprecher und keine Speicherung des Audios im Take. Spracherkennung und Pegel haben getrennte Zustände, sodass der Pegel auch bei fehlgeschlagenem Sprachdienst weiterläuft. Beim Deaktivieren oder Verlassen werden alle Mikrofontracks beendet. Browser können bereits erteilte Berechtigungen ohne erneuten Dialog verwenden. Physischer Mac-Test noch offen.

## Alpha 2.0 — Kopf- und Hals-Tracking
3D-Pose-Landmarks (Nase/Ohren, ersatzweise Augen/Mund), relative Neutralpose zum Brustkorb, begrenzte Dreh-, Nick- und Neigungswinkel, 30 % Halsanteil und vollständiges Head-Retargeting. Bei verdecktem Gesicht wird die letzte lokale Kopfpose gehalten. Anzeige von Kopfkonfidenz und relativen Winkeln. Kein separates Face-Mesh-Modell und keine Mimik/Augenbewegungen; volle Körpererkennung weiterhin nötig. Synthetische Tests prüfen alle drei Achsen und verdeckte Gesichtspunkte. Physische Webcam-Prüfung offen.

## Alpha 2.1 — Tastatursteuerung
R startet bzw. stoppt die Aufnahme im aktiven Browserfenster. Kein Dialog beim Tastaturstart; vorhandener Take landet im Rückgängig-Verlauf. Gedrückthalten, Eingabefelder und System-Tastenkombinationen lösen keine Aufnahme aus. Große Anzeige wechselt zwischen R · AUFNEHMEN und R · STOPPEN. Kamera und KI müssen bereit sein. Sprachsteuerung, Original-Rig und Kopf-Tracking bleiben unverändert.

## Alpha 2.2 — Animationsbibliothek und Glättung
Automatisches Speichern eines Takes in der Sitzung beim Stoppen oder abgeschlossener Videoanalyse; Clips auswählen, umbenennen, aktualisieren, duplizieren oder entfernen. Mehrere Clips desselben Rig-Signaturtyps als eigenständige AnimationClips in einem GLB. Projekt-JSON zur dauerhaften lokalen Sicherung und späteren Wiederaufnahme; Bibliothek ansonsten nur in der aktuellen Sitzung. Editierbarer nicht-destruktiver Glättungsregler (0–100 %, Standard 35 %), zeitgewichtetes Quaternion-Mittel, schnelle Bewegungen weniger stark glätten, kurze Lücken interpolieren, lange Trackingausfälle halten. Rohdaten unverändert, Glättung in Vorschau und Export. Kein physischer Kamera- oder Godot-Test; In-place, keine Fuß-IK oder Fingerverfolgung.

### 2.2.1
On-demand Einzelbildglättung mit begrenztem Cache für lange Clips, Sicherung beim Kamerastopp/Trackingfehler, vollständige Undo-Metadaten, kompatible Rig-Clips gemeinsam exportieren, expliziter Exportfehler statt stiller Kürzung bei über 36.000 Frames. Exporttest prüft mehrere echte GLB-Animationen.

## Alpha 2.3 — Full Body Rotation
Fußorientierung aus Knöchel, Ferse und Fußspitze (3D), neutrale Kalibrierung pro Fuß, Kniebeuge- und Beinrotationshilfe aus der Beugeebene, Hüftrotation und kumulierter Drehwinkel, Qualitätsanzeigen je Fuß/Knie. Die eigentliche Fußpose verwendet Quaternionen und bleibt bei nicht sichtbaren Punkten abhängig von der vorhandenen Konfidenzlogik. Einzelne Zehen werden nicht gemessen; kein Floor-IK, kein Root-Motion-Tracking. Bei Rückenansicht oder verdeckten Beinen kann die monokulare KI Tracking verlieren. Synthetische Tests, echter Webcam-Test offen.

## Alpha 2.4 — Motion Stability
Robuste gelernte Segmentlängen für die Erkennung von unsicheren Landmark-Ausreißern, unabhängige Hüft-/Schulterpaar-Prüfung, Erhaltung des zuletzt gemessenen Rumpftwists bei kurzzeitiger Verdeckung eines Paars, schnellere sichere Gelenkbewegung mit sanftem Wiedereinstieg nach Verdeckung. Diagnose zeigt Teiltracking, gefilterte Ausreißer und gehaltene Gelenke. Keine zusätzliche Kamera, kein Foot-IK; physischer Test offen.

## Alpha 2.5 — experimentelle Standfuß-Stabilisierung
Bodenreferenz aus kalibrierter frontaler 2D-Pose; Kontakt anhand ruhender Fersen/Fußspitzen in Bodennähe und Sichtbarkeit, mit Hysterese. Analytische Zwei-Bone-IK (Oberschenkel/Unterschenkel) hält die Knöchelposition bei erkanntem Standkontakt teilweise fest, berücksichtigt Beinlängen und Knieebene, erhält die Fußorientierung und löst den Anker bei Bewegung oder schlechter Sicht. Regler 0–100 %, Standard 40 %, nur nach Kalibrierung wirksam; Korrektur wird in den aufgenommenen Quaternionen gespeichert. Keine tatsächliche 3D-Bodenvermessung, keine Root-Translation, keine garantierte Fußfixierung bei Laufbewegungen oder Kamerabewegung. Synthetische Tests, realer Webcam-Test offen.

## Alpha 2.6 — Local Clip Studio
IndexedDB pro Clip: abgeschlossene Aufnahmen, importierte Clips, bestätigte Bearbeitungen, Umbenennung, Glättung und Löschvorgänge werden lokal transaktional gespeichert. Beim Start Wiederherstellung kompatibler und anderer Rig-Clips in der Bibliothek; Rigwechsel sichert den aktiven Take. Status zeigt laufende, erfolgreiche oder fehlgeschlagene Sicherung. Kein Cloud-Upload, keine Audio-/Video-Speicherung, Speicher ist browser- und originabhängig und kann vom Browser gelöscht werden. Projekt-JSON als Backup behalten. Laufende, noch nicht abgeschlossene Aufnahmen werden nicht fortlaufend gesichert.

## Alpha 2.7 — Dual Person
MediaPipe numPoses 1/2, getrennte Rig-Instanzen und unabhängige Retargeting-Filter, Zuordnung über vorherige Bildposition/Größe/Bewegung (keine biometrische Identifikation), zwei farbige Kamera-Overlays, zweite Figur bei fehlender Erkennung ausgeblendet. Ansicht Skelett, Modell, beides. Originales Feldspieler-GLB lokal importieren; SkinnedMesh-Klon für B, ohne Import vereinfachte Vorschaugeometrie. Bei Duo-Aufnahme entsteht ein zweiter separater Clip mit Suffix _B, jeweils relativ zum ersten gültigen Frame; kein synchronisiertes Duo-Szenenformat. Bei Kreuzungen und Verdeckung sind Zuordnungswechsel möglich. Physische Webcam- und Importprüfung offen.

## Alpha 2.7.1 — echtes Spielermodell
Die vereinfachte Rig-Geometrie wird nicht mehr als Spielermodell angezeigt. Import validiert SkinnedMesh und Bones. GLB-Datei wird beim Import lokal in IndexedDB (Schema 2, zusätzlicher models-Store) gespeichert und beim Neustart automatisch geladen. Beide Figuren verwenden dasselbe echte Mesh. Das Original aus Kreiskicker Gold 0.6 `assets/allendorf/kits/generic_field.glb` (306800 Bytes, SHA-256 bc49cd65c91452b538111dd104eba72441c75424921c850a7f70b54649af81fd) ist separat bereitzustellen; kein eingebetteter Server-Asset. Lokaler Import einmal erforderlich. Browserdatenlöschung entfernt die Kopie.

## Alpha 2.8 — Lower Body Fix
Bildgestützte Unterkörperkorrektur: sichtbare Knie-, Knöchel- und Fersen-/Zehenrichtungen werden unter Berücksichtigung des Kamera-Seitenverhältnisses mit der 3D-Schätzung kombiniert. Segmentlängen bleiben bei der Korrektur gleich, Tiefe kommt weiterhin aus dem Pose-Modell. Unabhängige Beinschwellen, schnellere Beinfilter, zeitlich stabilisierte Knieebene, Hold bei unsichtbarem Fuß und getrennte Beinqualitätsanzeige. Regler standardmäßig 65 %, experimentelle Fußfixierung standardmäßig 0 %, damit freie Schritte nicht gebremst werden. Originales Spielermesh, Duo-Modus und Exporte erhalten. Kein garantierter Tiefen- oder Root-Motion-Fix; reale Webcam-Prüfung offen.

## Alpha 2.8.1 — Stance & Posture
Pelvis-relative ankle targets scaled to avatar leg lengths, analytic two-bone IK for each leg, independent stance-width strength 80%, retains existing foot orientation and fixed segment lengths. Sagittal torso tilt correction with 7° dead zone and calibrated neutral pitch bias, default 85%; larger intended lean still tracked. Both rigs supported. In-place limitation: no pelvis translation, extreme stance or squat constrained by reach. Real camera test pending.

## Alpha 2.9 — Natural Motion
Korrigiert falsches Rotationsvorzeichen aus 2.8.1 (Test zuvor fehlgeschlagen). Breitere initiale Standpose ohne Änderung der Bind-Pose. Mindeststandbreite 185 % des Hüftgelenkabstands nur bei annähernd gestreckten, ähnlich hohen Beinen, mit IK und neutraler Knieebene; freie Schritte bleiben möglich. Handrotation aus Handgelenk, Zeigefinger, kleinem Finger und optional Daumen, angepasst an das Kreiskicker-Rig mit Thumb/Index/Middle-Ketten; unsichere Hände halten. Adaptive Gelenkfilter und interpolierte Live-Vorschau bis 60 FPS (keine zusätzliche KI-Inferenz). Einzelne Finger nicht separat erfasst. Webcam-Test offen.

## Alpha 3.0 — separate Hand-KI und Kniebeuge-Retargeting
MediaPipe HandLandmarker zusätzlich zum Körpermodell, 21 Punkte je Hand, getrennte 3D-Handflächenorientierung, räumliche Zuordnung über die Körper-Handgelenke (bis vier Hände), CPU-Fallback und Body-Fallback. Hand-KI optional, kann die Inferenz verlangsamen. Kniebeugewinkel wird über das Kosinusgesetz in eine zum Avatar passende Knöcheldistanz übertragen, IK-Kniepol aus gemessener Beugeebene statt aus vorheriger Rig-Pose. Mindeststandbreite nur bei fast gestreckten Beinen. Keine Einzel-Fingeranimation, kein Root-Motion; monokulare Tiefe und verdeckte Hände/Beine bleiben Grenzen. Physischer Test noch offen.

## Alpha 3.1 — Motion Polish
Adaptiver Quaternion-Filter nach dem gesamten Retargeting einschließlich Knie-IK, Handgelenk und Standkorrektur, mit kleinem Winkel-Totbereich, zeitbasierter Geschwindigkeitsbegrenzung und eigenem Regler (65%). Standkorrektur weich einblenden und beim Anheben rasch lösen. Kniepol kontinuierlich mischen statt hart umschalten. Live-Interpolation startet nach Abschluss der Inferenz statt vor ihr, mit weichem Übergang. Der finale Filter betrifft Aufnahme und Vorschau; zusätzlicher nichtdestruktiver Editierregler bleibt unverändert. Kein physischer Webcam-Test.

## Alpha 3.2 — Tracking-Fix (Handgelenke, Beine, Tiefe)
- Handgelenke: Die Handflächen-Ruhelage wird jetzt aus dem echten Hand-Mesh bestimmt (Hauptachsen der Hand-Vertices), nicht mehr aus den Fingerspitzen-Bones. Beim Kreiskicker-Rig lagen diese um 95° (links) bzw. 61° (rechts) falsch – daher die dauerhaft verdrehten Hände. Für das eingebaute 49-Bone-Rig sind die gemessenen Achsen hinterlegt.
- Unterarm übernimmt die Hälfte der Hand-Drehung (Pronation/Supination) → weniger „Bonbonpapier“-Verdrehung am Handgelenk.
- Hand-KI läuft auf einem Ausschnitt um jedes Handgelenk statt auf dem ganzen Bild: bei Ganzkörper-Aufnahmen werden die kleinen Hände deutlich öfter erkannt (Test: 231 statt 35 Hand-Frames). Plötzliche Handflächen/Handrücken-Verwechslungen werden ignoriert.
- Beine: Knie/Knöchel im Bild bleiben auch bei niedriger KI-Sichtbarkeit nutzbar (dunkle Hose, Füße am Bildrand). Vorher froren die Beine dann in der engen Ruhepose ein.
- Standbreite wird relativ zur Beckenmitte und Beinlänge übertragen (vorher zu eng, weil MediaPipe-Hüftpunkte weiter auseinander liegen als die Rig-Hüftgelenke).
- Nicht erkannte Beine gehen weich in die neutrale Standpose, Füße ohne Ferse/Zehen bleiben flach am Boden.
- Die Bild-Korrektur der Beine drückt die Tiefe (Knie nach vorn) nicht mehr flach; gebeugte Knie bleiben gebeugt, solange nicht beide Füße belastet am Boden stehen.

## Alpha 3.2.1 — Smooth Live View
Live-Tracking versucht einen separaten Web Worker mit OffscreenCanvas und den unveränderten Pose-/Handmodellen. Ein einziges ausstehendes Kamerabild, keine Warteschlange; Rendering unabhängig bis zur Bildschirmrate, lineare zeitbasierte Interpolation, geringere Retina-Renderlast, gedrosselte Timeline-Aktualisierung. Auto-Auflösung passt sich der gemessenen Inferenzdauer an. Bei Worker-Fehlern automatischer Kompatibilitätsmodus mit abwechselnden Hand-Ausschnitten (ein Crop pro Live-Frame; Video-Frameanalyse weiterhin alle Crops), begrenzter Cache und UI-Thread-Pacing. View-FPS und KI-FPS getrennt angezeigt. Die Worker-Kompatibilität und reale FPS auf dem Mac sind noch nicht praktisch verifiziert; keine garantierten 60 FPS.

## Alpha 3.3 — Responsive 360° Tracking
Live-Standard Lite (Full/Heavy optional), 30-Hz-Ziel unabhängig von Aufnahme-FPS, Vorschauübergang auf 12–55 ms begrenzt, Standardfilter 0.35/40 %. Torso-Evidenz unterstützt Seitenansichten mit einem sichtbaren Schulter-/Hüft-Paar; 3D-Schulter- und Hüftachsen werden schneller ausgewertet, inklusive Tiefenanteil und Plausibilitätsprüfung bei möglichen Links-Rechts-Sprüngen. Frontal kalibrierte A-/T-/Neutralpose setzt die Referenzrichtung, nicht die Arm-Ruheposition des Meshs. Hand-Cache folgt der aktuellen Handgelenkposition bei kleinen Bewegungen, läuft schneller ab; kurze Detektionsaussetzer und bestätigte Handflächenwechsel werden abgefedert. Abwechselnde Hand-Crops bei hoher Last. Monokular bleiben verdeckte Gelenke und 180°-Mehrdeutigkeiten Grenzen; keine garantierte Vollkörpererkennung durch den Rücken. Physischer Kamera-Test offen.

## Alpha 3.4 — iPhone-Kamera am Mac
Native Apple Integrationskamera über getUserMedia/enumerateDevices. Eigener iPhone-Button, erkennt OS-Gerätenamen mit iPhone/Continuity Camera/Integrationskamera (keine Garantie bei benutzerdefinierten Namen, deshalb manuelle Auswahl weiterhin möglich); Schreibtischansicht ausgeschlossen. Exakte Geräte-ID, Auflösungsfallback ohne automatisches Wechseln auf andere Kameras, Kamera-Status und Pause/Wiederaufnahme, keine Unterbrechung einer laufenden Aufnahme durch Gerätewechsel. iPhone XR+, iOS 16+, macOS 13+, gleicher Apple Account mit 2FA, WLAN/Bluetooth an, iPhone gesperrt, USB oder kabellos. Apple: https://support.apple.com/de-de/102546. Browser kann die Apple-Funktion nicht eigenständig einschalten; praktische Hardware-Prüfung offen.

## Alpha 3.4.1 — Camera Formats
Kameraformat Auto/16:9/9:16/4:3 mit nativer Auflösungs-/Seitenverhältnis-Anfrage über MediaStreamTrack.applyConstraints und Vorschau ohne Beschnitt. Tatsächlich gelieferte Auflösung und Ausrichtung werden angezeigt; nicht verfügbares Format wird klar als Vorschau gekennzeichnet. Zoomregler und weitester Ausschnitt nur bei vom Kameratreiber gemeldeter Zoom-Spanne; keine simulierte Ultraweitwinkel-Optik. Apple-Integrationskamera kann Haupt-/Ultraweitwinkel ggf. im macOS-Videomenü unter Folgemodus umschalten. Physische Ausrichtung ändern, wenn macOS Hochformat nicht über Browser-Constraints zulässt. Tracking wird bei Signalgrößenänderung neu initialisiert, Kamera-Overlay bleibt deckungsgleich. Aktive Aufnahme nicht per Format-/Zoomregler unterbrechen. Hardwaretest noch offen.

## Alpha 3.4.2 — Native Camera Fix
Keine Auflösungs-/Seitenverhältnis-Constraints für erkannte iPhone-Integrationskamera; native Geräte-ID und gewünschte Framerate bleiben erhalten. Vorschauformat getrennt vom Kamerasignal, korrekt eingepasste Panelgröße ohne Beschnitt. Optional native Formatanfrage nur bei anderen Kameras. Echte separat benannte Ultraweitwinkel-Kamera auswählbar, andernfalls nur gemeldete Zoom-Spanne; angefragter Zoom wird anhand getSettings bestätigt. Wenn weder Objektiv noch Zoom unter 1× freigegeben werden, öffnet der Button die macOS-Anleitung (kein simulierter Weitwinkel). https://support.apple.com/de-de/111102. Hardwareprüfung offen.

## Alpha 3.5 — Anatomical Motion Fix
Aus der bereitgestellten GLB-Bibliothek: Take_001 42.57 s / 1278 Keyframes, Take_002 15.9 s / 478 Keyframes bei 30 fps. In Take_001 sehr enger Fußabstand (ca. 0.02 Rig-Einheiten), in Take_002 Sprung rechtes Handgelenk ca. 118° pro Frame. Beide Clips ausschließlich Rotationstracks. Änderungen: Becken richtet sich weitgehend vertikal aus, Oberkörper übernimmt Schulter-Neigung; instabile Knie-Beugeebenen nahe Standphase auf anatomische Richtung korrigiert; anatomisch begrenzte Handgelenk-Flexion und Twist, zeitbasierte Gelenkgeschwindigkeitsgrenzen nach allen IK-Korrekturen auch bei Motion Polish 0. GLB-Export begrenzt abrupte Rotationswechsel nach Resampling ohne gespeicherte Takes zu überschreiben. Bestehende Takes können erneut exportiert werden; keine Rekonstruktion verloren gegangener Bewegung. Keine Root-Translation: Hocken, große Schritte und Bodenhöhe bleiben eingeschränkt. Einzelauswertung auf echter Kamera noch offen.

## Alpha 3.5.1 — Stable Leg Axes
Die IK-Ausrichtung von Oberschenkel und Unterschenkel basiert auf festem Restsegment und lateraler Beckenachse statt auf der zuvor gedrehten Pose. Die anatomische Knieebene wird mit der Beckenachse gemischt, bei gestreckten Beinen stärker stabilisiert. Kein zusätzlicher inkrementeller Beinroll aus der Vorstufe, wenn Bein-IK aktiv ist. Fix gilt für das Original-Rig und die Referenz. Kein Eingriff in Mesh, Skinning oder Bind-Pose. Synthetischer Regressionstest für Restachsen, Zielrichtung und beidseitige Knieebene. Reale Webcam- und Mesh-Prüfung offen.

## Alpha 3.5.2 — Clip Naming
Namensfeld für die nächste Aufnahme und aktueller Take-Name direkt oberhalb der Aufnahmetasten. Vor Start vergebener Name wird beim Stoppen übernommen; bestehende automatische Sicherung bleibt als Schutz vor Datenverlust aktiv. Nach Stop Name bearbeiten und explizit speichern; vorhandene Clips per Stift-Schaltfläche direkt umbenennen (Metadaten, identische ID/Frames/Rig). Keine IndexedDB-Migration, kein Löschen/Reset der Bibliothek. Namensfeld auch für Videoanalyse und Demo nutzbar. Doppelte Namen bleiben unterschiedliche IDs; GLB-Export vergibt weiterhin eindeutige Animationsnamen.

## Alpha 3.5.3 — Codex Clip Info
Optionale Freitextbeschreibung (max. 4000 Zeichen) vor Aufnahme und am aktuellen/gespeicherten Clip; Stift bearbeitet Name und Beschreibung ohne ID, Rig oder Frames zu ändern. Alte Clips ohne Beschreibung bleiben gültig; IndexedDB unverändert. Projekt-/Take-JSON enthält Beschreibung. Einzel- und Bibliotheks-GLB enthalten pro Animation `extras.kreiskicker` mit exaktem exportiertem Animationsnamen, Beschreibung, Dauer, FPS, Loop und In-place-Kennzeichnung. Zusätzlich wird `<Dateiname>_Codex_Info.json` heruntergeladen; diese Datei zusammen mit GLB an Codex geben. Godot muss glTF extras nicht als Animation-Metadaten importieren; JSON ist die zuverlässige Zuordnung. Codex muss Hinweise beim Einbau bewusst berücksichtigen, nicht automatisch ausgeführt. Keine Änderung der Animationskurven durch diese Funktion.

## Alpha 3.5.4 — ZIP Export
Jede Exportaktion erzeugt genau eine ZIP-Datei (ZIP32 Store, CRC32, UTF-8, ohne zusätzliche CDN-Abhängigkeit). Einzel- und Bibliotheks-GLB-ZIP: GLB, Codex-Info-JSON, README_Codex.txt, MotionCapture_Projekt.json. Clips mit anderem Rig bleiben in der Projektsicherung, auch wenn sie nicht im GLB des aktuellen Rigs abspielbar sind. Take-JSON, BVH und Bibliothekssicherung ebenfalls als ZIP. Studio-eigene ZIPs und bisherige JSON-Dateien können direkt importiert werden; extern komprimierte ZIPs vor Import entpacken. Kein IndexedDB-Schemawechsel. Keine Löschung vorhandener Clips.
