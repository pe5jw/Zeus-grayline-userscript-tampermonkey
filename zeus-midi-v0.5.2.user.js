// ==UserScript==
// @name         OpenHPSDR Zeus — MIDI control (browser, sideload)
// @namespace    https://github.com/brianbruff/openhpsdr-zeus
// @version      0.5.2
// @description  MIDI- en audio-bediening voor een ongewijzigde Zeus-installatie. Live MIDI-monitor, zones-editor voor accelererende encoders, kanaalfilter, raw-JSON bewerken, optimistic PTT, en audio-device-selector (input/output, optioneel MOX-aware voor VAC/digi-modes). Werkt in Chrome, Edge, Firefox via Tampermonkey/Violentmonkey.
// @author       Sideload patch
// @match        http://localhost:6060/*
// @match        http://localhost:6443/*
// @match        https://localhost:*/*
// @match        http://127.0.0.1:6060/*
// @match        http://127.0.0.1:6443/*
// @match        https://127.0.0.1:*/*
// @match        http://*:6060/*
// @match        http://*:6443/*
// @match        https://*:6060/*
// @match        https://*:6443/*
// @match        https://*/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

/*
 * --------------------------------------------------------------------
 * 0.5.0 — Wat is nieuw t.o.v. 0.4.6 (THRA-aanpak overgenomen)
 * --------------------------------------------------------------------
 * - PTT/TUN knop-modi per mapping (zoals THRA midi-config.html):
 *   - MOX/PTT: 'momentary' (vasthouden = TX, loslaten = RX) of
 *     'toggle' (klik = TX aan, klik = TX uit).
 *   - TUN: 'momentary', 'toggle', of 'pulse' (korte TX-burst voor
 *     automatische tuner zoals AH-4; duur instelbaar in ms).
 *   Nieuwe kind 'button-ptt' en 'button-tun' per mapping. Bestaande
 *   MoxHold/Mox/Tun-mappings worden automatisch gemigreerd.
 * - Tijdgebaseerde encoder-acceleratie (THRA-stijl): dt tussen ticks
 *   bepaalt de vermenigvuldiger (dt<30ms → x10, dt<80ms → x4,
 *   dt<150ms → x2, langzaam → x1). Werkt samen met zones. Schakelbaar
 *   per mapping via 'Accel'-vinkje in de editor.
 * - isNoteOff bewust doorgegeven aan dispatch: momentary PTT/TUN
 *   reageert nu correct op Note-On én Note-Off (en op CC=0 als release).
 * - Re-learn via ↺ badge in de mapping-tabel: klik op het MIDI-signaal
 *   van een bestaande mapping om alleen het signaal opnieuw te leren,
 *   met behoud van mode, zones, accel en andere opties.
 *
 * 0.4.6 — Wat is nieuw t.o.v. 0.4.5
 * --------------------------------------------------------------------
 * - Tune-step volgt nu Zeus' TuningStepWidget. De encoder gebruikt
 *   dezelfde step die je in Zeus selecteert (1 Hz / 10 Hz / 50 Hz /
 *   100 Hz / 500 Hz / 1 kHz / 5 kHz) — exact zoals het muiswiel op
 *   de waterval dat doet. Zeus slaat de actieve step op in
 *   localStorage ('zeus.toolbar.favorites') en die lezen we bij
 *   elke encoder-tick. Geen extra server-call nodig.
 * - De tune-step-rij in het paneel toont nu de actieve step in
 *   groen + een bronlabel: '(Zeus)' als Zeus' step gevonden wordt,
 *   '(eigen)' als fallback met oranje waarschuwing. Het eigen
 *   invoerveld verschijnt alleen bij fallback.
 * - Step-indicator update mee elke keer als pollConnectivity loopt
 *   (~5 sec), zodat een wijziging in Zeus' TuningStepWidget snel
 *   in het paneel verschijnt.
 *
 * 0.4.5 — Wat is nieuw t.o.v. 0.4.4
 * --------------------------------------------------------------------
 * - MIDI-device-detectie hersteld zonder reboot:
 *   1. Herverbind-knop (rotatie-icoon naast device-dropdown) die de
 *      MIDI-stack volledig opnieuw initialiseert (requestMIDIAccess)
 *      zonder dat een browser-herlaad of reboot nodig is.
 *   2. Periodieke health-check elke 10 seconden die het gekozen device
 *      op aanwezigheid checkt. Na 3 opeenvolgende missers triggert een
 *      automatische hardReconnect.
 *   3. Status-indicator onder de device-dropdown:
 *      groen = device online en luistert
 *      oranje = device gevonden maar niet actief
 *      rood = device niet gevonden
 *   4. statechange-handler heeft nu een 400ms pauze bij reconnect
 *      zodat de Windows-MIDI-driver tijd heeft de poort volledig te
 *      registreren voor we rebinden.
 *
 * 0.4.4 — Wat is nieuw t.o.v. 0.4.3
 * --------------------------------------------------------------------
 * - Fix inklappen: bij '–' werd het venster wel ingeklapt qua
 *   inhoud maar bleef qua afmeting groot, omdat inline width/height
 *   sterker waren dan de CSS-regel. Nu bewaren we de inline-
 *   afmetingen tijdelijk en herstellen ze pas bij '+'.
 * - Compactere collapsed-header: kleinere padding, font, knoppen,
 *   en versie-label verborgen. Resultaat: een echt klein TX/RX-
 *   statusbalkje wanneer ingeklapt.
 * - savePanelGeometry slaat geen ingeklapte afmetingen op — anders
 *   verlies je je venster-grootte na een drag-tijdens-collapsed.
 *
 * 0.4.3 — Wat is nieuw t.o.v. 0.4.2
 * --------------------------------------------------------------------
 * - Inklap-gedrag teruggedraaid naar 0.4.1: venster verkleint zich
 *   weer wanneer ingeklapt (alleen de header zichtbaar, klein).
 *   Nieuwe gebruikers vinden dat fijner volgens feedback.
 * - Default tune-step van 100 Hz naar 250 Hz. Voor bestaande
 *   gebruikers blijft de opgeslagen waarde behouden — alleen wie
 *   tune-step nog niet heeft aangepast krijgt 250 Hz.
 *
 * 0.4.2 — Wat is nieuw t.o.v. 0.4.1
 * --------------------------------------------------------------------
 * - Inklap-gedrag: het venster behoudt zijn afmetingen wanneer
 *   ingeklapt — alleen de inhoud verdwijnt. Voorheen werd het venster
 *   ook qua afmeting kleiner, wat verwarrend kon zijn als je een
 *   ingeklapt paneel later weer terug wilde halen op dezelfde plek.
 * - Resize-grip blijft beschikbaar in ingeklapte modus.
 *
 * 0.4.1 — Wat is nieuw t.o.v. 0.4.0
 * --------------------------------------------------------------------
 * - PTT/MOX gaat nu via Zeus' eigen Mox-knop (DOM-click) i.p.v.
 *   directe REST-call. Reden: Zeus' mic-uplink stream is gegated op
 *   useTxStore.moxOn (zie zeus-web/src/audio/use-mic-uplink.ts:81).
 *   Een directe REST-call naar /api/tx/mox keyt de zender wel maar
 *   flipt die client-store niet — gevolg: TX zonder audio. Door
 *   Zeus' eigen onClick-handler te triggeren doet Zeus zelf zowel
 *   server-call als store-flip, en de mic-uplink begint correct te
 *   streamen.
 * - Fallback naar directe REST als de Mox-knop niet in de DOM is
 *   (custom layout, andere Zeus-versie). Geeft een waarschuwing.
 * - Compatibiliteit gecheckt tegen Zeus 0.6.0 (origin/develop). Alle
 *   endpoints, payload-shapes en MODE_ORDER ongewijzigd. Geen andere
 *   aanpassingen nodig.
 *
 * 0.4.0 — Wat is nieuw t.o.v. 0.3.3
 * --------------------------------------------------------------------
 * - Schaalbaar paneel. Sleep aan de grip rechtsonder om breedte en
 *   hoogte aan te passen. Min 320×200, max 95% van de viewport.
 *   Afmetingen blijven bewaard in localStorage (samen met positie).
 * - Compatibiliteit gecheckt tegen Zeus 0.5.0+ (origin/main per
 *   2026-05-03). Endpoints zijn verhuisd van Program.cs naar
 *   Zeus.Server.Hosting/ZeusEndpoints.cs maar de paden, payload-shapes,
 *   MODE_ORDER en /api/state-velden die het script gebruikt zijn
 *   ongewijzigd. Geen aanpassingen nodig.
 *
 * 0.3.3 — Wat is nieuw t.o.v. 0.3.2
 * --------------------------------------------------------------------
 * - Expliciete match-regels voor poort 6443 (HTTP + HTTPS, voor
 *   localhost / 127.0.0.1 / willekeurige LAN-host). Zeus serveert
 *   standaard HTTPS op 6443; sommige Tampermonkey-builds matchten
 *   niet betrouwbaar op de bestaande wildcards.
 *
 * 0.3.2 — Wat is nieuw t.o.v. 0.3.1
 * --------------------------------------------------------------------
 * - Encoder-mappings hebben een "Detecteer center"-knop in de
 *   zone-editor. Beweeg de encoder kort, laat 'm los; het script
 *   bepaalt de idle-waarde (de mode van samples uit de stille fase)
 *   en past de zones automatisch aan zodat de stop-zone op het
 *   gedetecteerde center komt te liggen.
 * - Heuristiek voor "echte" Relative-1 encoders die in idle géén
 *   stream sturen: als alle samples laag óf alle hoog liggen, valt
 *   de detector terug op 64 als conventionele center. Voor
 *   firmwares die idle-waardes (zoals 65) sturen wordt de echte
 *   detectie gebruikt.
 *
 * 0.3.1 — Wat is nieuw t.o.v. 0.3.0
 * --------------------------------------------------------------------
 * - VFO-encoder herschreven volgens Zeus' eigen spectrum-wheel-patroon
 *   (use-pan-tune-gesture.ts). Vroegere versie deed per tick een
 *   getRadioState-roundtrip → race conditions tussen reads en writes,
 *   wat verklaart waarom rechtsom de freq omlaag ging in schokken en
 *   linksom niets deed. Nu: lokale optimistic target Hz, één POST per
 *   rAF, geen server-read in het tick-pad. Werkt identiek aan muiswiel
 *   op het spectrum.
 * - Versie-nummer in titelbalk zichtbaar.
 * - Collapse-knop wisselt tussen '–' (open) en '+' (ingeklapt) zodat
 *   intuïtief is dat klikken op '+' het venster vergroot.
 *
 * 0.3.0 — Wat is nieuw t.o.v. 0.2.2
 * --------------------------------------------------------------------
 * - Audio-device-selector toegevoegd. Werkt door browser-API's te
 *   monkey-patchen (getUserMedia voor input, AudioContext voor output)
 *   zodat Zeus zelf onze gekozen apparaten gebruikt zonder dat Zeus-
 *   code hoeft te wijzigen.
 *   - Input-keuze: voor mic-uplink (en bv. VAC voor digi-modes).
 *   - Output-keuze: voor RX-audio routing (Chrome/Edge ≥ 110, Firefox
 *     ondersteunt AudioContext.setSinkId niet — UI maakt dat duidelijk).
 *   - Optionele MOX-aware switching: tijdens TX gebruikt Zeus een
 *     ander mic-device dan tijdens RX (handig voor digi-modes waar
 *     je tussen "echte mic" en "VAC" wilt wisselen).
 *   - Test-knoppen: input toont level-meter, output speelt 600 Hz toon.
 *   - Onafhankelijke storage: audio-config staat in eigen localStorage-
 *     key, los van MIDI-mappings.
 * - Script draait nu op @run-at document-start zodat audio-patches
 *   geïnstalleerd zijn vóór Zeus' bundle de eerste getUserMedia-call
 *   doet. UI wordt nog steeds pas na DOMContentLoaded opgebouwd.
 *
 * 0.2.2 — Wat is nieuw t.o.v. 0.2.1
 * --------------------------------------------------------------------
 * - Optimistic PTT: bij MoxHold (PTT vasthouden) en Mox (toggle) gaat
 *   de PTT-indicator direct naar TX op press, en direct naar RX op
 *   release. De /api/tx/mox-call gaat door apiSerial in de achtergrond.
 *   Reden: HAR-meting laat consistent ~1.55 s zien op de release-call
 *   (server-side wait, geen browser/network probleem). Dat is de
 *   echte TX→RX-wisseltijd van de Zeus-server/radio. Door de UI
 *   optimistisch te updaten voelt PTT-loslaten instant aan.
 * - Nieuw: PTT-pill in de header. Toont RX / TX / RX… (wachtend op
 *   ack) / RX (Nms) (gemeten release-RTT, een paar seconden zichtbaar
 *   na elke release zodat operator kan zien hoe traag de server is).
 *
 * 0.2.1 — Wat is nieuw t.o.v. 0.2.0
 * --------------------------------------------------------------------
 * - PTT/MOX/TUN/Preamp gaan via een serial queue, niet meer via
 *   coalesce. HAR-analyse uit een gebruikerstest liet zien dat
 *   coalesce een 290+ ms 'blocked' tijd veroorzaakte op /api/tx/mox
 *   release-calls — door een afgebroken vorige request die de
 *   HTTP-connectie nog vasthad. Press/release zijn nu twee garante
 *   FIFO-events, wat ook veiliger is: een release kan niet meer
 *   'verloren' gaan en de zender per ongeluk aan laten staan.
 *
 * 0.2.0 — Wat is nieuw t.o.v. 0.1.0
 * --------------------------------------------------------------------
 * - Live MIDI-monitor in het paneel (laatste 30 events).
 * - Handmatige type-keuze per mapping (encoder/button/button-hold/
 *   button-toggle/slider) — geen auto-raden meer.
 * - MIDI-kanaal-bewust matchen: 1-16 of "elk".
 * - Zones-editor voor encoders en sliders. Per mapping bepaal je hoe
 *   binnenkomende waardes (0..127, of voor pitchbend 0..16383) worden
 *   omgezet naar uitgangswaarde.
 *   Default-zones voor encoders sturen Relative-1 met acceleratie:
 *   1-30 = +2, 31-63 = +1, 64 = 0, 65-95 = -1, 96-127 = -2.
 *   Vrij aanpasbaar per mapping.
 * - Mappings bewerken via formulier OF raw JSON in het paneel.
 * - Mappings hebben een "Test"-knop die de zone-output echo't.
 * - Inverse-vinkje voor encoders die de andere kant op tellen.
 * - Clamp-vink: clip eindwaarde tegen het min/max-bereik van het
 *   commando (bijv. drive 0..100, atten 0..31, agc -20..120).
 *
 * Architectuur is bewust uitbreidbaar: één mapping = één set zones.
 * Een zone matcht een waardebereik en levert een uitgangsgetal of een
 * symbolisch event ("press"/"release"/"toggle"). Het commando bepaalt
 * pas in dispatch wat er met dat getal gebeurt.
 * --------------------------------------------------------------------
 */

(function () {
  'use strict';

  // -----------------------------------------------------------------
  // Constants
  // -----------------------------------------------------------------

  const VERSION = '0.5.2';
  const STORAGE_KEY = 'zeus-midi-userscript-v2';
  const PANEL_ID = 'zeus-midi-userscript-panel';
  const TUNE_STEP_HZ_DEFAULT = 250;
  const MAX_HZ = 60_000_000;
  const MIN_HZ = 0;

  const MODE_ORDER = ['LSB', 'USB', 'CWL', 'CWU', 'AM', 'FM', 'SAM', 'DSB', 'DIGL', 'DIGU'];

  const INPUT_TYPES = ['cc', 'note', 'pitchbend'];
  // button-ptt en button-tun zijn speciale kinds die een 'mode'-property
  // per mapping hebben (momentary/toggle/pulse) — naar THRA-aanpak.
  // button-toggle en button-hold blijven voor achterwaartse compatibiliteit.
  const OUTPUT_KINDS = ['encoder', 'slider', 'button', 'button-toggle', 'button-hold', 'button-ptt', 'button-tun'];

  const COMMANDS = {
    VfoTuneRelative: {
      label: 'VFO tunen (encoder)',
      kinds: ['encoder'],
      range: null,
      tx: false,
    },
    VfoSetAbsolute: {
      label: 'VFO absoluut (slider over 0-30 MHz)',
      kinds: ['slider'],
      range: [0, 30_000_000],
      tx: false,
    },
    BandUp:   { label: 'Band omhoog',    kinds: ['button'], range: null, tx: false },
    BandDown: { label: 'Band omlaag',    kinds: ['button'], range: null, tx: false },
    ModeNext: { label: 'Mode volgende',  kinds: ['button'], range: null, tx: false },
    ModePrev: { label: 'Mode vorige',    kinds: ['button'], range: null, tx: false },
    // Mox en Tun: kind=button-ptt / button-tun, mode in de mapping zelf.
    // Oude Mox/MoxHold/Tun blijven werkend via compat-mapping in dispatch.
    Mox: {
      label: 'MOX / PTT',
      kinds: ['button-ptt'],
      range: null,
      tx: true,
      modes: ['momentary', 'toggle'],
      defaultMode: 'momentary',
    },
    MoxHold: {
      label: 'MOX (PTT vasthouden) — gebruik Mox met modus Momentary',
      kinds: ['button-hold'],
      range: null,
      tx: true,
    },
    Tun: {
      label: 'TUN (afstem-toon)',
      kinds: ['button-tun'],
      range: null,
      tx: true,
      modes: ['momentary', 'toggle', 'pulse'],
      defaultMode: 'toggle',
    },
    Drive:         { label: 'TX drive (0-100%)',         kinds: ['slider', 'encoder'], range: [0, 100],   tx: true  },
    AfGain:        { label: 'RX volume (-60..0 dB)',      kinds: ['slider', 'encoder'], range: [-60, 0],   tx: false },
    Preamp:        { label: 'Preamp (toggle)',            kinds: ['button-toggle'],     range: null,        tx: false },
    AttenuatorStep:{ label: 'Step-attenuator (encoder)', kinds: ['encoder'],           range: [0, 31],     tx: false },
    AgcTop:        { label: 'AGC top (-20..120 dB)',      kinds: ['slider', 'encoder'], range: [-20, 120],  tx: false },
    Zoom:          { label: 'Zoom (1..8)',                kinds: ['slider', 'encoder'], range: [1, 8],      tx: false },
  };

  const BAND_CENTERS_HZ = [
    1_840_000, 3_700_000, 5_355_000, 7_100_000, 10_125_000, 14_175_000,
    18_115_000, 21_225_000, 24_915_000, 28_400_000, 50_125_000,
  ];

  // Tijdgebaseerde encoder-acceleratie — naar THRA's encoderAccel().
  // dt = ms tussen twee opeenvolgende ticks van dezelfde encoder.
  // baseStep wordt vermenigvuldigd afhankelijk van rotatiesnelheid.
  // Actief wanneer een mapping accel:true heeft (default: true bij
  // nieuw aangemaakte encoder-mappings). Schakelbaar per mapping.
  const _encoderLastTime = new Map();
  function encoderAccelMultiplier(mapId) {
    const now  = performance.now();
    const last = _encoderLastTime.get(mapId) || 0;
    const dt   = now - last;
    _encoderLastTime.set(mapId, now);
    if (dt < 30)  return 10;  // heel snel draaien
    if (dt < 80)  return 4;   // snel draaien
    if (dt < 150) return 2;   // normaal
    return 1;                  // langzaam
  }

  function defaultZonesFor(kind, range) {
    if (kind === 'encoder') {
      // Relative-1 met zones. Zones worden gebruikt als accel:false,
      // of als fallback. Met accel:true wordt de stapgrootte uit de
      // zone genomen als basis en vermenigvuldigd door encoderAccel.
      return [
        { lo: 0,  hi: 0,   out: 0  },
        { lo: 1,  hi: 30,  out: 2  },
        { lo: 31, hi: 63,  out: 1  },
        { lo: 64, hi: 64,  out: 0  },
        { lo: 65, hi: 95,  out: -1 },
        { lo: 96, hi: 127, out: -2 },
      ];
    }
    if (kind === 'slider') {
      const [lo, hi] = range || [0, 127];
      const out = [];
      const N = 8;
      for (let i = 0; i < N; i++) {
        const inLo = Math.round((i * 128) / N);
        const inHi = Math.round(((i + 1) * 128) / N) - 1;
        const v = lo + ((i + 0.5) / N) * (hi - lo);
        out.push({ lo: inLo, hi: inHi, out: round2(v) });
      }
      return out;
    }
    if (kind === 'button' || kind === 'button-hold' || kind === 'button-ptt' || kind === 'button-tun') {
      return [
        { lo: 0,   hi: 0,   out: 'release' },
        { lo: 1,   hi: 127, out: 'press'   },
      ];
    }
    if (kind === 'button-toggle') {
      return [
        { lo: 0,   hi: 0,   out: 'none'   },
        { lo: 1,   hi: 127, out: 'toggle' },
      ];
    }
    return [];
  }

  // -----------------------------------------------------------------
  // State
  // -----------------------------------------------------------------

  let state = loadState();
  let midiAccess = null;
  let openInputs = new Map();
  let learning = null;
  let zeusConnected = false;
  let lastConnectivityPoll = 0;

  // Optimistic PTT-state: zodra een MoxHold-release komt, flippen we de
  // UI-state direct, zonder te wachten op de server-reply. De echte call
  // gaat door apiSerial in de achtergrond. Verklaart ook waarom de
  // operator "los"-feedback meteen voelt, ook al doet de radio er aan
  // de andere kant nog 1.5s over om TX→RX te wisselen (bekende issue).
  // Zie docs/issue PTT-release-latency.
  let pttOptimisticState = false;     // 'true' = wij denken dat er TX is
  let pttLastReleaseAt = 0;           // perf-time van laatste release
  let pttLastReleaseRttMs = null;     // gemeten RTT van laatste release

  // Audio-device-selector state. Geheel onafhankelijk van MIDI: de
  // MIDI-engine doet niets met audio. Hier hooken we de browser-API's
  // (getUserMedia, AudioContext) zodat Zeus' eigen audio-stack onze
  // gekozen apparaten gebruikt zonder dat we de Zeus-code aanraken.
  //
  // Werkprincipe:
  //  - INPUT (mic-uplink): we monkey-patchen navigator.mediaDevices
  //    .getUserMedia. Zodra Zeus om mic-toegang vraagt, mengen wij
  //    onze deviceId in de constraints. Als gebruiker niets gekozen
  //    heeft → default-gedrag, ongewijzigd.
  //  - OUTPUT (RX-audio): we monkey-patchen AudioContext zodat elke
  //    nieuwe context na constructie setSinkId() krijgt naar onze
  //    gekozen output. Werkt alleen in Chrome/Edge ≥ 110, niet in
  //    Firefox (UI maakt dat zichtbaar).
  //  - MOX-aware switching (optioneel): bij MOX-edges wisselen we
  //    deviceId tussen "default" en "MOX". Zeus moet de mic-stream
  //    dan heropenen — we triggeren dat via een korte stop-en-start
  //    van de bestaande tracks.
  //
  // Audio-state heeft eigen storage-key zodat MIDI- en audio-config
  // los van elkaar geëxporteerd/geïmporteerd kunnen worden.
  const AUDIO_STORAGE_KEY = 'zeus-midi-userscript-audio-v1';
  let audioConfig = loadAudioConfig();
  // Overzicht van apparaten dat we cachen voor de UI; refresht bij
  // device-state-changes en wanneer het paneel geopend wordt.
  let audioDevices = { inputs: [], outputs: [] };
  // Live tracking van streams die door onze gepatchte getUserMedia
  // zijn afgegeven, zodat we op een MOX-edge kunnen forceren dat
  // Zeus opnieuw openhouden.
  /** @type {Set<MediaStream>} */
  const trackedStreams = new Set();
  // Hold reference to original getUserMedia/AudioContext zodat we
  // kunnen restoren als de gebruiker audio-patching uitschakelt.
  let originalGetUserMedia = null;
  let originalAudioContextCtor = null;
  let audioPatchInstalled = false;
  const inflight = new Map();
  let pendingVfoRaf = 0;

  // VFO-tuning state — exact hetzelfde patroon als Zeus' eigen
  // spectrum-wheel handler in zeus-web/src/util/use-pan-tune-gesture.ts
  // (`nudgeVfo` + `flushPending`). Belangrijk:
  //  - We houden een lokale absolute target-frequentie bij (pendingVfoHz),
  //    niet alleen een delta. Bij elke tick lezen we de huidige doel-Hz,
  //    tellen de step erbij op, en schrijven 'm terug. Géén server-read
  //    per tick — daar lagen alle race-conditions in voorgaande versies.
  //  - Eén POST per requestAnimationFrame; voorgaande in-flight POST
  //    wordt geaborteerd zodat alleen de laatste waarde landt.
  //  - Bij de eerste tick van een burst initialiseren we pendingVfoHz
  //    uit de laatst-bekende state (gevuld door pollConnectivity).
  //  - We klokken state-reads niet, maar updaten pendingVfoHz direct
  //    na elke succesvolle pollConnectivity zodat de UI synchroon
  //    blijft als de gebruiker even niet draait.
  let pendingVfoHz = null;          // absolute target Hz binnen huidige burst
  let knownVfoHz = null;            // laatst bekende waarde uit /api/state
  const toggleStates = { mox: false, tun: false, preamp: false };
  const monitor = [];
  const MONITOR_MAX = 30;
  let editingMappingId = null;

  // Center-detection state. Wanneer de gebruiker op "Detecteer center"
  // klikt in de mapping-editor, vangen we tijdelijk inkomende waardes
  // op die mapping op (zelfde inputType + dataByte + channel) en
  // bepalen we de modus van de waardes tijdens de stille fase.
  /** @type {{ mapping: object, samples: number[], onDone: function, timer: number, phase: string } | null} */
  let centerDetect = null;

  // -----------------------------------------------------------------
  // Persistence
  // -----------------------------------------------------------------

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) throw new Error('no state');
      const parsed = JSON.parse(raw);
      const mappings = Array.isArray(parsed.mappings) ? parsed.mappings.map(normalizeMapping) : [];
      return {
        enabled: Boolean(parsed.enabled),
        mappings,
        devicePort: typeof parsed.devicePort === 'string' ? parsed.devicePort : null,
        tuneStepHz: Number.isFinite(parsed.tuneStepHz) ? parsed.tuneStepHz : TUNE_STEP_HZ_DEFAULT,
      };
    } catch {
      const v1 = localStorage.getItem('zeus-midi-userscript-v1');
      if (v1) {
        try {
          const parsed = JSON.parse(v1);
          const mappings = (parsed.mappings || []).map(migrateV1Mapping).filter(Boolean);
          return {
            enabled: false, mappings,
            devicePort: parsed.devicePort || null,
            tuneStepHz: parsed.tuneStepHz || TUNE_STEP_HZ_DEFAULT,
          };
        } catch { /* ignore */ }
      }
      return { enabled: false, mappings: [], devicePort: null, tuneStepHz: TUNE_STEP_HZ_DEFAULT };
    }
  }

  function migrateV1Mapping(m) {
    if (!m || !m.command || !COMMANDS[m.command]) return null;
    const meta = COMMANDS[m.command];
    const outKind = meta.kinds[0];
    const inputType = m.kind || 'cc';
    return normalizeMapping({
      id: m.id || makeId(),
      command: m.command,
      kind: outKind,
      inputType,
      channel: -1,
      dataByte: typeof m.dataByte === 'number' ? m.dataByte : -1,
      invert: false,
      clampToRange: true,
      zones: defaultZonesFor(outKind, meta.range),
      note: '(gemigreerd uit v0.1)',
    });
  }

  function normalizeMapping(m) {
    const meta = COMMANDS[m.command] || COMMANDS.VfoTuneRelative;
    const kind = OUTPUT_KINDS.includes(m.kind) ? m.kind : meta.kinds[0];
    const inputType = INPUT_TYPES.includes(m.inputType) ? m.inputType : 'cc';
    // Bepaal mode voor button-ptt en button-tun. Migreer ook oude
    // kinds naar nieuw: button-hold → button-ptt met momentary,
    // button-toggle op Mox/Tun → button-ptt/button-tun met toggle.
    let resolvedKind = kind;
    let resolvedMode = m.mode || null;
    if (m.command === 'MoxHold' || (m.command === 'Mox' && kind === 'button-hold')) {
      resolvedKind = 'button-ptt';
      resolvedMode = 'momentary';
    } else if (m.command === 'Mox' && kind === 'button-toggle') {
      resolvedKind = 'button-ptt';
      resolvedMode = 'toggle';
    } else if (m.command === 'Tun' && kind === 'button-toggle') {
      resolvedKind = 'button-tun';
      resolvedMode = 'toggle';
    }
    if (!resolvedMode && meta.defaultMode) resolvedMode = meta.defaultMode;

    return {
      id: typeof m.id === 'string' ? m.id : makeId(),
      command: m.command in COMMANDS ? m.command : 'VfoTuneRelative',
      kind: resolvedKind,
      inputType,
      channel: Number.isInteger(m.channel) ? m.channel : -1,
      dataByte: Number.isInteger(m.dataByte) ? m.dataByte : -1,
      invert: Boolean(m.invert),
      clampToRange: m.clampToRange !== false,
      // accel: tijdgebaseerde acceleratie voor encoders. Default aan.
      accel: m.accel !== false,
      // mode: voor button-ptt ('momentary'|'toggle') en button-tun
      // ('momentary'|'toggle'|'pulse'). Null voor andere kinds.
      mode: resolvedMode,
      // pulseMs: duur van de tune-pulse in ms. Alleen relevant bij
      // mode='pulse'. Default 500ms (AH-4-stijl).
      pulseMs: Number.isFinite(m.pulseMs) ? m.pulseMs : 500,
      zones: Array.isArray(m.zones) && m.zones.length ? m.zones : defaultZonesFor(resolvedKind, meta.range),
      note: typeof m.note === 'string' ? m.note : '',
    };
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  // Lees de actieve tune-step uit Zeus' eigen Zustand-store. Zeus
  // slaat die op in localStorage onder 'zeus.toolbar.favorites' in
  // Zustand-persist-formaat: { state: { stepHz: N }, version: 0 }.
  // Dit is dezelfde waarde die de TuningStepWidget en het muiswiel
  // gebruiken — dus de encoder volgt nu automatisch mee.
  // Valt terug op state.tuneStepHz (onze eigen instelling in het
  // paneel) als Zeus' key er niet is of een onverwachte waarde heeft.
  const ZEUS_STEP_KEY = 'zeus.toolbar.favorites';
  function readActiveStepHz() {
    try {
      const raw = localStorage.getItem(ZEUS_STEP_KEY);
      if (!raw) return state.tuneStepHz;
      const parsed = JSON.parse(raw);
      const hz = parsed?.state?.stepHz;
      if (Number.isFinite(hz) && hz > 0) return hz;
    } catch { /* ignore */ }
    return state.tuneStepHz;
  }

  function makeId() {
    return 'm_' + Math.random().toString(36).slice(2, 10);
  }

  // -----------------------------------------------------------------
  // Audio-device-selector
  // -----------------------------------------------------------------

  function loadAudioConfig() {
    try {
      const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
      if (!raw) throw new Error('no audio config');
      const p = JSON.parse(raw);
      return {
        enabled: Boolean(p.enabled),
        // Default mic device (de "normale" mode wanneer niet TX, of
        // wanneer MOX-aware switching uit staat). null = OS-default.
        inputDeviceId: typeof p.inputDeviceId === 'string' ? p.inputDeviceId : null,
        // Mic device dat actief wordt tijdens MOX, bv. een VAC-poort
        // voor digi-modes. null = zelfde als inputDeviceId.
        moxInputDeviceId: typeof p.moxInputDeviceId === 'string' ? p.moxInputDeviceId : null,
        // Output (RX-audio bestemming). null = OS-default.
        outputDeviceId: typeof p.outputDeviceId === 'string' ? p.outputDeviceId : null,
        // Of we automatisch tussen input en moxInput schakelen op
        // basis van MOX-state (vereist heropenen van mic-stream).
        moxAwareSwitching: Boolean(p.moxAwareSwitching),
      };
    } catch {
      return {
        enabled: false,
        inputDeviceId: null,
        moxInputDeviceId: null,
        outputDeviceId: null,
        moxAwareSwitching: false,
      };
    }
  }

  function saveAudioConfig() {
    localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(audioConfig));
  }

  // Bepaal welk inputDeviceId moet worden gebruikt op dit moment.
  // Tijdens MOX (en alleen als mox-aware switching aan staat) krijgt
  // de mox-input voorrang; anders gebruiken we de default-input.
  function effectiveInputDeviceId() {
    if (!audioConfig.enabled) return null;
    if (audioConfig.moxAwareSwitching && pttOptimisticState && audioConfig.moxInputDeviceId) {
      return audioConfig.moxInputDeviceId;
    }
    return audioConfig.inputDeviceId;
  }

  // Patch navigator.mediaDevices.getUserMedia. Bij elke call mengen
  // we ons gekozen deviceId in de audio-constraints. Belangrijk:
  // we vervangen geen functionaliteit — we voegen alleen toe. Als
  // we niets gekozen hebben (effectiveInputDeviceId === null) gaat
  // de call ongewijzigd door.
  function installAudioPatches() {
    if (audioPatchInstalled) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices) return;

    originalGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);

    navigator.mediaDevices.getUserMedia = function patchedGetUserMedia(constraints) {
      const deviceId = effectiveInputDeviceId();
      let final = constraints;
      if (deviceId && constraints && constraints.audio) {
        // Audio-constraints kunnen `true` of een object zijn. Beide
        // afhandelen — we mergen een exact-deviceId zodat de browser
        // expliciet ons apparaat gebruikt (geen "preferred" suggestie).
        const audio = constraints.audio === true ? {} : { ...constraints.audio };
        audio.deviceId = { exact: deviceId };
        final = { ...constraints, audio };
      }
      return originalGetUserMedia(final).then((stream) => {
        // Track de stream zodat we hem op MOX-edges kunnen vervangen.
        trackedStreams.add(stream);
        // Cleanup wanneer hij eindigt.
        for (const track of stream.getTracks()) {
          track.addEventListener('ended', () => trackedStreams.delete(stream), { once: true });
        }
        return stream;
      });
    };

    // Patch AudioContext om setSinkId te forceren op alle nieuwe
    // contexts. Dit werkt alleen in browsers die AudioContext
    // .setSinkId ondersteunen (Chrome/Edge ≥ 110). Firefox negeert
    // dit en RX-audio gaat naar default — we melden dat in de UI.
    const NativeAudioContext = window.AudioContext || window.webkitAudioContext;
    if (NativeAudioContext && !originalAudioContextCtor) {
      originalAudioContextCtor = NativeAudioContext;
      function PatchedAudioContext(...args) {
        const ctx = new originalAudioContextCtor(...args);
        // Probeer setSinkId zodra de context bestaat. Als de
        // gebruiker geen output heeft gekozen, doen we niets.
        // setSinkId is async en kan rejecten — we logging-only,
        // geen flash op de UI om Zeus' eigen UI niet te storen.
        const sinkId = audioConfig.enabled ? audioConfig.outputDeviceId : null;
        if (sinkId && typeof ctx.setSinkId === 'function') {
          ctx.setSinkId(sinkId).catch((err) => {
            // eslint-disable-next-line no-console
            console.warn('[zeus-midi] AudioContext.setSinkId rejected:', err.message || err);
          });
        }
        return ctx;
      }
      // Constructor-eigenschappen kopieer zodat `instanceof` blijft werken.
      PatchedAudioContext.prototype = originalAudioContextCtor.prototype;
      window.AudioContext = PatchedAudioContext;
      if (window.webkitAudioContext) window.webkitAudioContext = PatchedAudioContext;
    }

    audioPatchInstalled = true;
  }

  // Forceer Zeus om de mic-stream opnieuw te openen. Wordt aangeroepen
  // wanneer (a) de gebruiker een ander default-device kiest, of (b)
  // bij MOX-edges als mox-aware switching aan staat. Trick: stop alle
  // audio-tracks van bestaande streams. Zeus' useMicUplink-effect
  // detecteert de track-ended-event niet automatisch, maar omdat onze
  // patch op getUserMedia wel het nieuwe deviceId injecteert, is het
  // genoeg dat de browser een nieuwe stream-aanvraag krijgt zodra
  // Zeus opnieuw open zou doen. In de praktijk vereist dit dat we
  // Zeus actief triggeren — de simpelste weg is een full pagereload,
  // maar dat is te disruptief. Tweede beste: stoppen van tracks zorgt
  // dat de bestaande worklet stilvalt; voor dynamic switching tijdens
  // een sessie geven we een waarschuwing dat een herlaad nodig is.
  function reopenMicStreams() {
    let count = 0;
    for (const stream of trackedStreams) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
          count++;
        } catch { /* ignore */ }
      }
    }
    trackedStreams.clear();
    return count;
  }

  async function refreshAudioDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) {
      audioDevices = { inputs: [], outputs: [] };
      return;
    }
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      audioDevices = {
        inputs: all.filter((d) => d.kind === 'audioinput'),
        outputs: all.filter((d) => d.kind === 'audiooutput'),
      };
    } catch {
      audioDevices = { inputs: [], outputs: [] };
    }
  }

  // Aangeroepen bij elke MOX-edge (press/release). Als mox-aware
  // switching aan staat én er is een ander mox-deviceId geconfigureerd,
  // stoppen we de huidige mic-tracks zodat Zeus' useEffect de stream
  // opnieuw probeert te openen — onze gepatchte getUserMedia geeft
  // dan het nieuwe device terug.
  //
  // Dit is fragiel by design: Zeus' useMicUplink-effect heropent
  // de stream NIET automatisch wanneer een track 'ended' fired (zie
  // use-mic-uplink.ts:94-99 — cleanup gebeurt alleen op unmount). Voor
  // robuuste digi-mode-werkflow is het aan te raden de mic-input
  // statisch op VAC te zetten en de externe app op de echte mic te
  // laten wijzen.
  let lastSwitchedMoxState = null;
  function maybeSwitchMicForMox() {
    if (!audioConfig.enabled) return;
    if (!audioConfig.moxAwareSwitching) return;
    if (!audioConfig.moxInputDeviceId) return;
    if (lastSwitchedMoxState === pttOptimisticState) return;
    lastSwitchedMoxState = pttOptimisticState;
    const n = reopenMicStreams();
    if (n > 0) {
      flashStatus('warn', `Mic-switch (MOX=${pttOptimisticState ? 'on' : 'off'}) — Zeus heropent stream`);
    }
  }

  // -----------------------------------------------------------------
  // Zeus Mox-button bridge
  // -----------------------------------------------------------------
  // Critical bevinding (Zeus 0.5+/0.6): de mic-uplink stream wordt door
  // zeus-web alleen naar de server gestuurd als useTxStore.moxOn === true
  // (zie zeus-web/src/audio/use-mic-uplink.ts:81). Een directe POST naar
  // /api/tx/mox keyt de zender wel, maar Zeus' eigen client-store wordt
  // dan niet geflipt — gevolg: TX zonder audio. Reden: er is geen
  // server→client broadcast van MOX-state, dus de UI moet zelf z'n store
  // bijwerken.
  //
  // Oplossing: voor MOX-acties klikken we op Zeus' eigen Mox-knop in de
  // DOM. Zeus' onClick-handler doet dan beide dingen: server-call én
  // store-flip. Mic-stream gaat automatisch lopen.
  //
  // Selector: <button class="btn tx-btn"> in zeus-web/src/components/
  // MoxButton.tsx. Op desktop in TopBar; op mobile is er een aparte
  // MobilePttButton met press/release-semantics, maar die zit niet in
  // de standaard layout dus we mikken op MoxButton.
  //
  // Fallback: als de knop niet gevonden wordt (custom layout, andere
  // Zeus-versie, paneel ingeklapt), val terug op de directe REST-call
  // zodat het script tenminste de zender bedient — al zal dan het mic-
  // audio probleem terugkomen. Operator krijgt een waarschuwing.

  function findZeusMoxButton() {
    // Primair: de Zeus-MoxButton heeft beide klassen 'btn' en 'tx-btn'.
    // We accepteren matches in de hele DOM (TopBar, App.tsx, layout-
    // panels, etc.) — er is in normaal gebruik maar één.
    const btns = document.querySelectorAll('button.btn.tx-btn');
    if (btns.length === 0) return null;
    // Defensief: als er meerdere zijn, pak de eerste zichtbare. Bij
    // ingeklapte panels of inactieve tabs kan een button bestaan maar
    // niet zichtbaar zijn (offsetParent === null). React rendert de
    // andere niet, dus dit is meestal een no-op, maar veilig.
    for (const b of btns) {
      if (b.offsetParent !== null) return b;
    }
    return btns[0];
  }

  // Roep Zeus' Mox-knop aan om naar de gewenste state te gaan.
  // De knop is een **toggle** — we kunnen niet "absoluut" zeggen
  // ga naar on. We checken eerst de huidige store-state (via
  // moxOn-class of de label-tekst) en klikken alleen als de
  // gewenste state afwijkt.
  function setZeusMoxViaButton(wantOn) {
    const btn = findZeusMoxButton();
    if (!btn) return false;
    // Bepaal huidige state. Zeus zet class='tx' wanneer moxOn,
    // en de tekst is 'TX' (TX) of 'MOX' (idle).
    const isOn = btn.classList.contains('tx') || /\bTX\b/.test(btn.textContent || '');
    if (isOn === wantOn) return true; // al goed, geen click nodig
    btn.click();
    return true;
  }

  // Meet de RTT van een MOX-release: kijk hoe lang het duurt voor
  // Zeus' Mox-knop de 'tx'-class verliest na onze click. Dit is de
  // beste benadering van de echte server TX→RX-tijd, omdat Zeus
  // optimistisch flipt vóór de server-reply en pas terugflipt als
  // de fetch reject — dus zolang de class 'tx' blijft is de cycle
  // nog niet rond. Een MutationObserver houdt het in de gaten.
  function measureMoxReleaseRtt() {
    const btn = findZeusMoxButton();
    if (!btn) return;
    const t0 = performance.now();
    pttLastReleaseAt = t0;
    // Zeus zet class 'tx' op de knop tijdens TX. Bij release flipt
    // de store onmiddellijk (optimistic UI in MoxButton.tsx:62), dus
    // class 'tx' verdwijnt direct — wat we NIET willen meten. We
    // willen weten wanneer de server-reply binnen is. Helaas geeft
    // Zeus daar geen DOM-signaal voor — de optimistic flip houdt
    // tenzij de fetch faalt. Beste alternatief: meten tot het point
    // waar onze eigen apiSerial fallback (bij DOM-click is er geen
    // apiSerial, dus we hebben hier geen meting). Voor consistente
    // UI laten we de RTT-display dan ook achterwege bij DOM-click.
    pttLastReleaseRttMs = null;
    paintPtt();
  }

  // -----------------------------------------------------------------
  // Zone-engine
  // -----------------------------------------------------------------

  function evaluateZones(value, zones) {
    for (const z of zones) {
      if (value >= z.lo && value <= z.hi) return z.out;
    }
    return null;
  }

  // Center-detection voor encoders.
  //
  // Werking: we vragen de gebruiker de encoder kort te bewegen en daarna
  // 1.5 sec stil te laten. We verzamelen alle binnenkomende waardes en
  // bepalen de modus (meest voorkomende waarde) van de samples in de
  // laatste seconde. Die waarde is de idle-output van de encoder —
  // de "center". Bij een Relative-1 encoder is dat 64 of 0; bij sommige
  // CircuitPython-firmwares 65 of 1.
  //
  // Resultaat-plan: zones worden zo aangepast dat:
  //   [0, c-1]    — bestaande zones blijven, óf alle positieve waardes
  //   [c, c]      — out: 0 (stop)
  //   [c+1, 127]  — bestaande zones blijven, óf alle negatieve waardes
  // Als er nog géén center-zone is, voegen we 'm toe op de juiste plek.
  // Bestaande grenzen die over het oude center heen liepen worden bijgewerkt.
  //
  // De UI toont real-time wat gedetecteerd wordt in de status-regel.

  const CENTER_DETECT_QUIET_MS = 1500;
  const CENTER_DETECT_MAX_MS = 8000;

  function startCenterDetect(mapping, statusEl, onApplied) {
    if (centerDetect) stopCenterDetect();
    centerDetect = {
      mapping,
      samples: [],
      lastSampleAt: 0,
      onSample: null,
      timer: 0,
      phase: 'wait-motion', // 'wait-motion' → 'wait-quiet' → 'done'
    };

    const startedAt = performance.now();
    statusEl.textContent = '⏳ Beweeg je encoder kort, en laat hem dan los…';

    centerDetect.onSample = (v) => {
      centerDetect.lastSampleAt = performance.now();
      if (centerDetect.phase === 'wait-motion' && centerDetect.samples.length > 3) {
        centerDetect.phase = 'wait-quiet';
        statusEl.textContent = `🎯 Beweging gezien (laatste waarde ${v}). Laat encoder los, ik wacht tot het stil is…`;
      } else if (centerDetect.phase === 'wait-quiet') {
        statusEl.textContent = `… nog beweging (${v}), wacht op stilte…`;
      }
    };

    // Periodieke check of we genoeg quiet-tijd hebben.
    const tick = () => {
      if (!centerDetect) return;
      const now = performance.now();
      const elapsed = now - startedAt;
      const sinceLast = centerDetect.lastSampleAt > 0 ? now - centerDetect.lastSampleAt : 0;

      // Hard timeout — als gebruiker niets doet
      if (elapsed > CENTER_DETECT_MAX_MS && centerDetect.samples.length === 0) {
        statusEl.textContent = '✕ Timeout — geen events ontvangen. Beweegt deze mapping wel?';
        stopCenterDetect();
        return;
      }

      // We hebben quiet bereikt na een burst → bepaal center
      if (centerDetect.phase === 'wait-quiet' && sinceLast >= CENTER_DETECT_QUIET_MS) {
        const result = computeCenter(centerDetect.samples);
        if (result === null) {
          statusEl.textContent = '✕ Te weinig samples om center te bepalen.';
          stopCenterDetect();
          return;
        }
        statusEl.innerHTML = `✓ Center gedetecteerd: <strong>${result.center}</strong> (${result.confidence}, ${centerDetect.samples.length} samples)`;
        onApplied(result.center);
        stopCenterDetect();
        return;
      }

      centerDetect.timer = setTimeout(tick, 200);
    };
    centerDetect.timer = setTimeout(tick, 200);
  }

  function stopCenterDetect() {
    if (!centerDetect) return;
    if (centerDetect.timer) clearTimeout(centerDetect.timer);
    centerDetect = null;
  }

  // Bepaal de modus (meest voorkomende waarde) over de laatste
  // CENTER_DETECT_QUIET_MS van de samples. We nemen alleen de tail —
  // de eerste samples bevatten beweging, en de echte idle-waarde
  // verschijnt aan het einde.
  function computeCenter(samples) {
    if (samples.length === 0) return null;
    // Pak de laatste ~30% van de samples (de stilte-fase). Voor een
    // Relative-1 encoder die niets stuurt tijdens stilte, kan dat
    // weinig samples zijn — maar als het stil is, hoeven we alleen
    // de laatste paar te tellen.
    const tail = samples.slice(Math.floor(samples.length * 0.7));
    const counts = new Map();
    for (const v of tail) {
      counts.set(v, (counts.get(v) || 0) + 1);
    }
    if (counts.size === 0) return null;
    // Highest-count value
    let mode = null, max = -1;
    for (const [v, n] of counts) {
      if (n > max) { mode = v; max = n; }
    }
    // Eerlijkheid: een controller die in idle géén MIDI stuurt
    // (de "echte" Relative-1 modus) heeft eigenlijk geen idle-waarde.
    // In dat geval is de modus van de laatste-bewogen-waardes nuttig:
    // dat is bv. 1 (de laagste +tick) of 65 (de laagste -tick) — niet
    // wat we willen. Heuristiek: als alle samples onder de helft of
    // boven de helft liggen, raden we de gebruikelijke 64 als center
    // (daar liggen de samples niet, dus de echte center is daar).
    const allLow = samples.every((v) => v < 32);
    const allHigh = samples.every((v) => v > 95);
    if (allLow || allHigh) {
      // Klassieke Relative-1 zonder idle-stream. De "center" is
      // conventioneel 64.
      return { center: 64, confidence: 'aangenomen (geen idle-stream)' };
    }
    // Confidence-tag op basis van hoe dominant de modus is.
    const ratio = max / tail.length;
    const conf = ratio > 0.8 ? 'hoge zekerheid'
      : ratio > 0.5 ? 'redelijke zekerheid'
      : 'lage zekerheid';
    return { center: mode, confidence: conf };
  }

  // Pas de zones aan op het gedetecteerde center. Strategie:
  //  - Vind de bestaande "stop"-zone (out === 0). Als die er is,
  //    verschuif hem naar [center, center].
  //  - Hernummer de aangrenzende zones (zone vlak ervoor en erna)
  //    zodat hun grenzen aansluiten op de nieuwe center.
  //  - Als er geen stop-zone bestaat, voegen we er één toe en knippen
  //    we de zone die over center heen loopt op tweeën.
  function applyCenterToZones(zones, center) {
    // Zoek bestaande stop-zone
    const stopIdx = zones.findIndex((z) => z.out === 0 && z.lo === z.hi);
    if (stopIdx >= 0) {
      const oldCenter = zones[stopIdx].lo;
      // Verplaats stop-zone naar nieuwe center
      zones[stopIdx].lo = center;
      zones[stopIdx].hi = center;
      // Update aangrenzende zones: alle hi's die op oldCenter-1 stonden
      // verschuiven naar center-1, alle lo's die op oldCenter+1 stonden
      // verschuiven naar center+1.
      for (const z of zones) {
        if (z === zones[stopIdx]) continue;
        if (z.hi === oldCenter - 1) z.hi = center - 1;
        if (z.lo === oldCenter + 1) z.lo = center + 1;
        // Voor zones die het oude center overschreden (bv. [60..70]
        // wordt geknipt rondom de nieuwe center). Niet al te slim
        // maken: in praktijk gaan we niet zo'n diepe migratie nodig
        // hebben omdat de defaults al nette zones gebruiken.
      }
      // Sorteer op lo zodat de tabel er logisch uitziet
      zones.sort((a, b) => a.lo - b.lo);
      return;
    }
    // Geen stop-zone: voeg toe en knip overlappende zones
    const overlap = zones.findIndex((z) => z.lo <= center && z.hi >= center);
    if (overlap >= 0) {
      const z = zones[overlap];
      const oldHi = z.hi;
      z.hi = center - 1;
      // Voeg stop + tail toe als ze niet al bestaan
      zones.push({ lo: center, hi: center, out: 0 });
      if (oldHi >= center + 1) {
        zones.push({ lo: center + 1, hi: oldHi, out: z.out });
      }
    } else {
      zones.push({ lo: center, hi: center, out: 0 });
    }
    zones.sort((a, b) => a.lo - b.lo);
  }

  // -----------------------------------------------------------------
  // Zeus REST helpers
  // -----------------------------------------------------------------
  // We hebben twee modi:
  //  - api(...) met optionele {coalesce: 'key'}: voor sliders en VFO,
  //    waar alleen de laatste waarde telt. Aborteert eerdere requests.
  //  - apiSerial(...): voor PTT en andere "events die in volgorde
  //    moeten aankomen". Geen abort. FIFO per pad.
  //
  // Apart nodig omdat je bij PTT geen bericht mag verliezen — anders
  // blijft de zender per ongeluk aan staan. Het HAR-bestand uit
  // gebruikerstest liet zien dat coalesce op /api/tx/mox tot 290+ ms
  // 'blocked' veroorzaakte (browser wacht op vrije HTTP-connectie
  // omdat de aborterende vorige request de pool nog vasthad).

  /** @type {Map<string, Promise<void>>} */
  const serialQueue = new Map();

  function apiSerial(path, body) {
    const prev = serialQueue.get(path) || Promise.resolve();
    const next = prev
      .catch(() => {}) // verzwelgen — eerder mislukken mag niet de queue blokkeren
      .then(async () => {
        try {
          const res = await fetch(path, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          });
          if (!res.ok) flashStatus('error', `${res.status} ${path}`);
        } catch (err) {
          flashStatus('error', `${path}: ${err.message || err}`);
        }
      });
    serialQueue.set(path, next);
    // Cleanup queue-entry na voltooiing zodat oude promises niet ophopen
    next.then(() => {
      if (serialQueue.get(path) === next) serialQueue.delete(path);
    });
    return next;
  }

  async function api(path, body, opts) {
    const ctrl = new AbortController();
    if (opts && opts.coalesce) {
      const prev = inflight.get(opts.coalesce);
      if (prev) prev.abort();
      inflight.set(opts.coalesce, ctrl);
    }
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        flashStatus('error', `${res.status} ${path}`);
        return null;
      }
      try { return await res.json(); } catch { return null; }
    } catch (err) {
      if (err && err.name === 'AbortError') return null;
      flashStatus('error', String(err.message || err));
      return null;
    } finally {
      if (opts && opts.coalesce && inflight.get(opts.coalesce) === ctrl) {
        inflight.delete(opts.coalesce);
      }
    }
  }

  async function getRadioState() {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return null;
      return await res.json();
    } catch { return null; }
  }

  async function pollConnectivity() {
    const now = performance.now();
    if (now - lastConnectivityPoll < 2000) return zeusConnected;
    lastConnectivityPoll = now;
    const s = await getRadioState();
    zeusConnected = !!s && s.status === 'Connected';
    if (s && typeof s.preampOn === 'boolean') toggleStates.preamp = s.preampOn;
    // Sync onze lokale "laatst bekende" VFO uit elke poll. Tijdens een
    // actieve tune-burst (pendingVfoHz != null) negeren we dit zodat
    // we onze eigen optimistic target niet overschrijven met een
    // verouderde poll-waarde.
    if (s && Number.isFinite(s.vfoHz) && pendingVfoHz === null) {
      knownVfoHz = s.vfoHz;
    }
    paintConnectivity();
    // Update de step-indicator zodat hij meeloopt als de gebruiker
    // in Zeus' TuningStepWidget een andere step kiest.
    paintStepIndicator();
    return zeusConnected;
  }

  // -----------------------------------------------------------------
  // Dispatch
  // -----------------------------------------------------------------

  // Flush is sync (geen await), zoals Zeus'. We sturen onze huidige
  // optimistic target meteen, met abort op de vorige in-flight POST.
  // Als de POST faalt of slaagt, doet er weinig toe — de volgende
  // poll synchroniseert ons alsnog met de echte server-state.
  function flushVfoDelta() {
    pendingVfoRaf = 0;
    if (pendingVfoHz === null) return;
    const target = pendingVfoHz;
    // Reset NIET. We willen pendingVfoHz behouden zodat de volgende
    // tick verder optelt vanaf de huidige target (niet vanaf
    // verouderde server-state). Zeus doet dit ook zo: in
    // use-pan-tune-gesture.ts wordt pendingHz pas gewist door
    // commitFinal, niet door flushPending.
    api('/api/vfo', { hz: target }, { coalesce: 'vfo' });
  }

  // Wis pendingVfoHz na een idle-periode (geen ticks). Reden: als
  // de gebruiker in Zeus' UI op een band-knop klikt of in z'n
  // logger een QSY commandeert, wijzigt vfoHz aan de server-kant.
  // Zolang pendingVfoHz != null negeren we dat (om burst-coherentie
  // te bewaren). Door pendingVfoHz na ~1.5s zonder ticks te wissen
  // pakt de volgende encoder-tick weer de actuele state op.
  let vfoIdleTimer = 0;
  function schedulePendingVfoReset() {
    if (vfoIdleTimer) clearTimeout(vfoIdleTimer);
    vfoIdleTimer = setTimeout(() => {
      vfoIdleTimer = 0;
      pendingVfoHz = null;
      // Forceer ook een poll zodat knownVfoHz vers is voor de
      // volgende tick.
      lastConnectivityPoll = 0;
      pollConnectivity();
    }, 1500);
  }

  function clampToCommandRange(value, command) {
    const meta = COMMANDS[command];
    if (!meta || !meta.range) return value;
    return clamp(meta.range[0], meta.range[1], value);
  }

  function dispatch(command, kind, output, mapping, isNoteOff) {
    const meta = COMMANDS[command];
    if (!meta) return;
    if (meta.tx && !zeusConnected) {
      flashStatus('warn', `Zeus niet connected — '${command}' geblokkeerd`);
      return;
    }

    if (kind === 'encoder') {
      if (typeof output !== 'number' || output === 0) return;
      switch (command) {
        case 'VfoTuneRelative': {
          // Tick-pad. Geen server-read per tick — die race-conditions
          // gaven de oude versie z'n schokkerige gedrag (rechtsom verlaagde
          // freq, links deed niks). Pakken: lokale target Hz bijhouden,
          // bij elke tick optellen, met rAF één POST. Identiek patroon
          // als Zeus' eigen spectrum-wheel.
          if (pendingVfoHz === null) {
            // Eerste tick van een burst: initialiseer vanuit laatst
            // bekende state. Zonder bekende state wachten we — de
            // volgende poll vult 'm in en de tick erna werkt wel.
            if (knownVfoHz === null) {
              // Geen bekende state nog; doe een lichte poll-trigger
              // door de cooldown te resetten zodat de volgende
              // pollConnectivity meteen kan vuren.
              lastConnectivityPoll = 0;
              pollConnectivity();
              return;
            }
            pendingVfoHz = knownVfoHz;
          }
          pendingVfoHz = clamp(MIN_HZ, MAX_HZ, pendingVfoHz + output * readActiveStepHz());
          if (pendingVfoRaf === 0) pendingVfoRaf = requestAnimationFrame(flushVfoDelta);
          // knownVfoHz schaduwen we mee zodat als een tune-burst
          // klaar is en de volgende poll niet meteen update, een
          // nieuwe burst vanaf onze laatste target start. We laten
          // knownVfoHz alleen door pollConnectivity overschrijven
          // wanneer pendingVfoHz === null (zie boven).
          knownVfoHz = pendingVfoHz;
          // Reset pendingVfoHz na een idle-periode zodat een latere
          // server-poll weer als bron kan dienen (niet via timer maar
          // wachten op de naturlijke poll — pendingVfoHz wordt door
          // niets gewist, dus de volgende tick gebruikt 'm gewoon).
          // Specifiek voor "VFO is buiten de userscript verzet" (bv.
          // gebruiker klikt in de Zeus-UI een andere band): schedule
          // een reset van pendingVfoHz na 1.5s idle, zodat de volgende
          // poll de externe wijziging kan oppikken.
          schedulePendingVfoReset();
          return;
        }
        case 'AttenuatorStep':
          getRadioState().then((s) => {
            if (!s) return;
            const cur = Number.isFinite(s.attenDb) ? s.attenDb : 0;
            const next = clamp(0, 31, cur + output * 6);
            api('/api/attenuator', { db: next }, { coalesce: 'atten' });
          });
          return;
        case 'Drive':
          getRadioState().then((s) => {
            const cur = Number.isFinite(s && s.drivePercent) ? s.drivePercent : 50;
            const next = clamp(0, 100, cur + output);
            api('/api/tx/drive', { percent: Math.round(next) }, { coalesce: 'drive' });
          });
          return;
        case 'AfGain':
          getRadioState().then((s) => {
            const cur = Number.isFinite(s && s.rxAfGainDb) ? s.rxAfGainDb : -20;
            const next = clamp(-60, 0, cur + output);
            api('/api/rx/afGain', { db: Math.round(next) }, { coalesce: 'af' });
          });
          return;
        case 'AgcTop':
          getRadioState().then((s) => {
            const cur = Number.isFinite(s && s.agcTopDb) ? s.agcTopDb : 60;
            const next = clamp(-20, 120, cur + output);
            api('/api/agcGain', { topDb: Math.round(next) }, { coalesce: 'agc' });
          });
          return;
        case 'Zoom':
          getRadioState().then((s) => {
            const cur = Number.isFinite(s && s.zoomLevel) ? s.zoomLevel : 1;
            const next = clamp(1, 8, cur + Math.sign(output));
            api('/api/rx/zoom', { level: next }, { coalesce: 'zoom' });
          });
          return;
      }
    }

    if (kind === 'slider') {
      if (typeof output !== 'number') return;
      const v = mapping && mapping.clampToRange ? clampToCommandRange(output, command) : output;
      switch (command) {
        case 'VfoSetAbsolute':
          api('/api/vfo', { hz: clamp(MIN_HZ, MAX_HZ, Math.round(v)) }, { coalesce: 'vfo' });
          return;
        case 'Drive':
          api('/api/tx/drive', { percent: Math.round(v) }, { coalesce: 'drive' });
          return;
        case 'AfGain':
          api('/api/rx/afGain', { db: Math.round(v) }, { coalesce: 'af' });
          return;
        case 'AgcTop':
          api('/api/agcGain', { topDb: Math.round(v) }, { coalesce: 'agc' });
          return;
        case 'Zoom':
          api('/api/rx/zoom', { level: clamp(1, 8, Math.round(v)) }, { coalesce: 'zoom' });
          return;
      }
    }

    // ── button-ptt: MOX/PTT met instelbare modus (THRA-aanpak) ──────
    if (kind === 'button-ptt' && (command === 'Mox' || command === 'MoxHold')) {
      const mode = mapping.mode || 'momentary';
      if (mode === 'momentary') {
        // Reageert op zowel press als release — correct voor SSB PTT.
        const wantOn = !isNoteOff && output === 'press';
        pttOptimisticState = wantOn;
        const t0 = performance.now();
        if (!wantOn) pttLastReleaseAt = t0;
        paintPtt();
        maybeSwitchMicForMox();
        if (!setZeusMoxViaButton(wantOn)) {
          flashStatus('warn', 'Mox-knop niet gevonden, REST-fallback');
          apiSerial('/api/tx/mox', { on: wantOn });
        }
        if (!wantOn) measureMoxReleaseRtt();
      } else if (mode === 'toggle') {
        // Reageert alleen op press (Note-On of CC>0).
        if (isNoteOff || output !== 'press') return;
        toggleStates.mox = !toggleStates.mox;
        pttOptimisticState = toggleStates.mox;
        paintPtt();
        maybeSwitchMicForMox();
        if (!setZeusMoxViaButton(toggleStates.mox)) {
          apiSerial('/api/tx/mox', { on: toggleStates.mox });
        }
      }
      return;
    }

    // ── button-tun: TUNE met instelbare modus ───────────────────────
    if (kind === 'button-tun' && command === 'Tun') {
      const mode = mapping.mode || 'toggle';
      if (mode === 'momentary') {
        if (isNoteOff) {
          apiSerial('/api/tx/tun', { on: false });
          toggleStates.tun = false;
        } else if (output === 'press') {
          apiSerial('/api/tx/tun', { on: true });
          toggleStates.tun = true;
        }
      } else if (mode === 'toggle') {
        if (isNoteOff || output !== 'press') return;
        toggleStates.tun = !toggleStates.tun;
        apiSerial('/api/tx/tun', { on: toggleStates.tun });
      } else if (mode === 'pulse') {
        // Eén korte TX-burst voor automatische antenne-tuner (AH-4 stijl).
        if (isNoteOff || output !== 'press') return;
        if (toggleStates.tun) return; // al actief, geen dubbele pulse
        const pulseMs = mapping.pulseMs || 500;
        apiSerial('/api/tx/tun', { on: true });
        toggleStates.tun = true;
        setTimeout(() => {
          apiSerial('/api/tx/tun', { on: false });
          toggleStates.tun = false;
        }, pulseMs);
      }
      return;
    }

    if (kind === 'button' || kind === 'button-toggle' || kind === 'button-hold') {
      if (output === 'none') return;
      switch (command) {
        case 'BandUp':
        case 'BandDown': {
          if (output !== 'press') return;
          getRadioState().then((s) => {
            if (!s) return;
            const cur = s.vfoHz || 0;
            let next;
            if (command === 'BandUp') {
              next = BAND_CENTERS_HZ.find((b) => b > cur) || BAND_CENTERS_HZ[BAND_CENTERS_HZ.length - 1];
            } else {
              next = BAND_CENTERS_HZ[0];
              for (let i = BAND_CENTERS_HZ.length - 1; i >= 0; i--) {
                if (BAND_CENTERS_HZ[i] < cur) { next = BAND_CENTERS_HZ[i]; break; }
              }
            }
            api('/api/vfo', { hz: next }, { coalesce: 'vfo' });
          });
          return;
        }
        case 'ModeNext':
        case 'ModePrev': {
          if (output !== 'press') return;
          getRadioState().then((s) => {
            if (!s) return;
            const idx = MODE_ORDER.indexOf(s.mode);
            if (idx < 0) return;
            const dir = command === 'ModeNext' ? 1 : -1;
            const next = (idx + dir + MODE_ORDER.length) % MODE_ORDER.length;
            api('/api/mode', { mode: next }, { coalesce: 'mode' });
          });
          return;
        }
        case 'Mox':
          // Toggle — gaat door Zeus' eigen Mox-knop (DOM-click) zodat
          // Zeus' client-store óók flipt en de mic-uplink-stream
          // begint te lopen. Zonder dit krijg je TX zonder audio.
          // Zie de uitleg bij findZeusMoxButton.
          if (output === 'toggle' || output === 'press') {
            toggleStates.mox = !toggleStates.mox;
            pttOptimisticState = toggleStates.mox;
            const t0 = performance.now();
            if (!toggleStates.mox) pttLastReleaseAt = t0;
            paintPtt();
            maybeSwitchMicForMox();
            // Probeer eerst via Zeus' DOM-knop (met store-update),
            // val terug op directe REST als de knop niet gevonden
            // wordt (custom layout) — dan werkt MOX wel maar geen
            // audio, met waarschuwing.
            if (!setZeusMoxViaButton(toggleStates.mox)) {
              flashStatus('warn', 'Mox-knop niet gevonden, REST-fallback (geen audio)');
              apiSerial('/api/tx/mox', { on: toggleStates.mox });
            }
            // We meten geen RTT meer want de echte call gaat via
            // Zeus' eigen pad. RTT-meting verschuift naar de
            // zichtbare flip van de TX-class op de knop.
            if (!toggleStates.mox) measureMoxReleaseRtt();
          }
          return;
        case 'MoxHold': {
          // PTT — press/release via Zeus' Mox-knop. Zeus' MoxButton is
          // een toggle (geen press/release), maar onze MoxHold-semantic
          // mapt schoon: bij press toggle naar TX, bij release toggle
          // terug. setZeusMoxViaButton kijkt eerst naar de huidige
          // state om dubbele clicks te vermijden.
          if (output === 'press') {
            pttOptimisticState = true;
            paintPtt();
            maybeSwitchMicForMox();
            if (!setZeusMoxViaButton(true)) {
              flashStatus('warn', 'Mox-knop niet gevonden, REST-fallback (geen audio)');
              apiSerial('/api/tx/mox', { on: true });
            }
          } else if (output === 'release') {
            pttOptimisticState = false;
            pttLastReleaseAt = performance.now();
            paintPtt();
            maybeSwitchMicForMox();
            if (!setZeusMoxViaButton(false)) {
              flashStatus('warn', 'Mox-knop niet gevonden, REST-fallback');
              apiSerial('/api/tx/mox', { on: false });
            }
            measureMoxReleaseRtt();
          }
          return;
        }
        case 'Tun':
          if (output === 'toggle' || output === 'press') {
            toggleStates.tun = !toggleStates.tun;
            apiSerial('/api/tx/tun', { on: toggleStates.tun });
          }
          return;
        case 'Preamp':
          if (output === 'toggle' || output === 'press') {
            toggleStates.preamp = !toggleStates.preamp;
            apiSerial('/api/preamp', { on: toggleStates.preamp });
          }
          return;
      }
    }
  }

  function clamp(lo, hi, v) { return Math.min(hi, Math.max(lo, v)); }

  // -----------------------------------------------------------------
  // MIDI parsing
  // -----------------------------------------------------------------

  function parseMidi(msg) {
    const [b0, b1, b2] = msg.data;
    const status = b0 & 0xf0;
    const channel = b0 & 0x0f;
    let inputType = null, dataByte = -1, value = 0, pretty = '', isNoteOff = false;
    if (status === 0xb0) {
      inputType = 'cc'; dataByte = b1; value = b2;
      isNoteOff = (b2 === 0);   // CC met waarde 0 = "release" voor momentary
      pretty = `CC ch${channel + 1} #${b1} = ${b2}`;
    } else if (status === 0x90) {
      inputType = 'note'; dataByte = b1; value = b2;
      // Note-On met velocity 0 is per MIDI-spec equivalent aan Note-Off.
      isNoteOff = (b2 === 0);
      pretty = `NoteOn ch${channel + 1} ${b1} vel=${b2}`;
    } else if (status === 0x80) {
      inputType = 'note'; dataByte = b1; value = 0;
      isNoteOff = true;   // Note-Off event
      pretty = `NoteOff ch${channel + 1} ${b1}`;
    } else if (status === 0xe0) {
      inputType = 'pitchbend'; dataByte = -1; value = (b2 << 7) | b1;
      pretty = `PitchBend ch${channel + 1} = ${value}`;
    } else {
      pretty = `0x${b0.toString(16)} ${b1 || ''} ${b2 || ''}`.trim();
    }
    return { inputType, channel, dataByte, value, pretty, raw: Array.from(msg.data), isNoteOff };
  }

  function pushMonitor(parsed, matchedMapId) {
    monitor.push({
      t: performance.now(),
      bytes: parsed.raw,
      channel: parsed.channel,
      decoded: parsed.pretty,
      matchedMapId,
    });
    if (monitor.length > MONITOR_MAX) monitor.shift();
    renderMonitor();
  }

  function findMatchingMappings(parsed) {
    const out = [];
    for (const m of state.mappings) {
      if (m.inputType !== parsed.inputType) continue;
      if (m.channel !== -1 && m.channel !== parsed.channel) continue;
      if (m.inputType !== 'pitchbend' && m.dataByte !== parsed.dataByte) continue;
      out.push(m);
    }
    return out;
  }

  function onMidiMessage(msg) {
    const parsed = parseMidi(msg);
    if (!parsed.inputType) {
      pushMonitor(parsed, null);
      return;
    }
    // Bijhouden wanneer we voor het laatst een event zagen van dit device.
    // msg.target is het MIDIInput-object.
    if (msg.target && msg.target.id) {
      midiLastEventAt.set(msg.target.id, Date.now());
    }

    if (learning) {
      const meta = COMMANDS[learning.command];

      if (learning.relearn) {
        // Re-learn modus: bewaar bestaande mapping maar update
        // alleen het MIDI-signaal (inputType, channel, dataByte).
        const existing = state.mappings.find((x) => x.id === learning.relearn);
        if (existing) {
          existing.inputType = parsed.inputType;
          existing.channel = learning.channelLock ? parsed.channel : -1;
          existing.dataByte = parsed.inputType === 'pitchbend' ? -1 : parsed.dataByte;
          saveState();
          stopLearn();
          flashStatus('ok', `Signaal bijgewerkt: ${meta ? meta.label : learning.command}`);
          pushMonitor(parsed, existing.id);
          renderMappings();
          return;
        }
      }

      const m = {
        id: makeId(),
        command: learning.command,
        kind: learning.kind,
        inputType: parsed.inputType,
        channel: learning.channelLock ? parsed.channel : -1,
        dataByte: parsed.inputType === 'pitchbend' ? -1 : parsed.dataByte,
        invert: false,
        clampToRange: true,
        accel: true,
        mode: meta ? meta.defaultMode || null : null,
        pulseMs: 500,
        zones: defaultZonesFor(learning.kind, meta ? meta.range : null),
        note: '',
      };
      // Vervang eerdere mapping op exact dezelfde input
      state.mappings = state.mappings.filter(
        (x) => !(x.inputType === m.inputType && x.dataByte === m.dataByte && x.channel === m.channel),
      );
      state.mappings.push(m);
      saveState();
      stopLearn();
      flashStatus('ok', `Gemapt: ${meta ? meta.label : learning.command}`);
      pushMonitor(parsed, m.id);
      editingMappingId = m.id;
      renderMappings();
      return;
    }

    // Center-detection: vang waardes op die op deze mapping matchen.
    // Werkt onafhankelijk van state.enabled — gebruiker moet kunnen
    // detecteren zonder MIDI te activeren (anders zou elke encoder-tick
    // tijdens detectie de radio bedienen).
    if (centerDetect) {
      const m = centerDetect.mapping;
      const matches = m.inputType === parsed.inputType
        && (m.channel === -1 || m.channel === parsed.channel)
        && (m.inputType === 'pitchbend' || m.dataByte === parsed.dataByte);
      if (matches) {
        centerDetect.samples.push(parsed.value);
        if (centerDetect.onSample) centerDetect.onSample(parsed.value);
      }
    }

    if (!state.enabled) {
      pushMonitor(parsed, null);
      return;
    }

    const matches = findMatchingMappings(parsed);
    let firstId = null;
    pollConnectivity();
    for (const m of matches) {
      const out = evaluateZones(parsed.value, m.zones);
      if (out === null || out === undefined) continue;
      let resolved = out;
      if (m.kind === 'encoder' && typeof out === 'number') {
        if (m.invert) resolved = -out;
        // Tijdgebaseerde acceleratie (THRA-stijl): vermenigvuldig de
        // zone-output met de accel-factor als accel aan staat.
        // Dit werkt samen met de zones: zones bepalen de basis-stap,
        // accel schroeft die omhoog bij snel draaien.
        if (m.accel !== false && resolved !== 0) {
          const mult = encoderAccelMultiplier(m.id);
          resolved = Math.sign(resolved) * Math.abs(resolved) * mult;
        }
      }
      dispatch(m.command, m.kind, resolved, m, parsed.isNoteOff);
      if (!firstId) firstId = m.id;
    }
    pushMonitor(parsed, firstId);
  }

  function attachInput(input) {
    if (openInputs.has(input.id)) return;
    input.onmidimessage = onMidiMessage;
    openInputs.set(input.id, input);
  }

  function detachInputs() {
    for (const inp of openInputs.values()) inp.onmidimessage = null;
    openInputs.clear();
  }

  function rebindInputs() {
    detachInputs();
    if (!midiAccess) return;
    for (const input of midiAccess.inputs.values()) {
      if (state.devicePort && input.id !== state.devicePort) continue;
      attachInput(input);
    }
    renderDevices();
    paintMidiStatus();
  }

  // Volledig opnieuw initialiseren van de MIDI-stack. Gooit de
  // bestaande midiAccess weg en vraagt opnieuw toestemming aan de
  // browser. Nodig wanneer:
  //  - Het device verdween en terugkwam zonder statechange-event
  //    (bekend Chrome+Windows-probleem bij USB-glitch)
  //  - De browser de poort met een nieuw id registreerde
  //  - De health-check meerdere keren geen device vond
  // Niveau-2 fix — zachter dan reboot, harder dan rebind.
  async function hardReconnectMidi() {
    flashStatus('warn', 'MIDI-stack opnieuw initialiseren...');
    if (midiAccess) {
      midiAccess.onstatechange = null;
      detachInputs();
      midiAccess = null;
    }
    const ok = await ensureMidi();
    if (ok) {
      rebindInputs();
      flashStatus('ok', `MIDI herverbonden — ${midiAccess.inputs.size} device(s) gevonden`);
    } else {
      flashStatus('error', 'MIDI herverbinden mislukt');
    }
    paintMidiStatus();
    return ok;
  }

  async function ensureMidi() {
    if (midiAccess) return midiAccess;
    if (!('requestMIDIAccess' in navigator)) {
      flashStatus('error', 'Web MIDI niet ondersteund — gebruik Chrome, Edge of Firefox');
      return null;
    }
    try {
      midiAccess = await navigator.requestMIDIAccess({ sysex: false });
      midiAccess.onstatechange = (e) => {
        // Geef een korte pauze zodat de OS-MIDI-stack de poort
        // volledig heeft ingeschreven voordat we rebinden — op
        // Windows kan het device al "connected" heten terwijl de
        // driver nog niet klaar is.
        const port = e && e.port;
        const delay = (port && port.state === 'connected') ? 400 : 0;
        setTimeout(rebindInputs, delay);
      };
      return midiAccess;
    } catch (err) {
      flashStatus('error', `MIDI-toegang geweigerd: ${err.message || err}`);
      return null;
    }
  }

  // Periodieke health-check. Elke 10 seconden kijken of het
  // gekozen device er nog in zit. Bij DIY USB-devices (CircuitPython,
  // Arduino) die na een USB-glitch niet altijd een statechange-event
  // sturen, pikt dit de "stille" herverbinding op.
  // Bij 3 opeenvolgende missers wordt een automatische hardReconnect
  // getriggerd. De counter reset zodra het device teruggevonden wordt.
  let midiMissCount = 0;
  const MIDI_MISS_THRESHOLD = 3;
  // Tijdstip van het laatste ontvangen MIDI-event per device-id.
  // Gebruikt door de health-check om "aanwezig maar stil" te detecteren:
  // als een device >60s geen events heeft gestuurd terwijl het geselecteerd
  // is, proberen we een rebind (kan helpen als de listener "los" is geraakt).
  const midiLastEventAt = new Map();
  const MIDI_SILENT_MS  = 60 * 1000;  // 60s stilte = verdacht

  async function midiHealthCheck() {
    if (!state.enabled || !midiAccess) return;

    const deviceId = state.devicePort;
    if (!deviceId) {
      if (midiAccess.inputs.size > 0 && openInputs.size === 0) {
        rebindInputs();
      }
      midiMissCount = 0;
      return;
    }

    const stillThere = midiAccess.inputs.has(deviceId);
    if (stillThere) {
      if (!openInputs.has(deviceId)) {
        // Listener los geraakt — rebind
        rebindInputs();
      } else {
        // Device aanwezig en listener actief.
        // Check of het device al >60s stil is geweest. Dit wijst op
        // een "stille glitch": USB-verbinding fysiek OK maar device
        // reageert niet meer. Een rebind lost dit soms op (herstart
        // de Web MIDI stack voor dit device zonder USB-reset).
        // Als rebind niet helpt, kan alleen eruit/erin trekken helpen.
        const lastSeen = midiLastEventAt.get(deviceId) || 0;
        const silent   = lastSeen > 0 && (Date.now() - lastSeen) > MIDI_SILENT_MS;
        if (silent) {
          // Probeer zachte rebind eerst
          rebindInputs();
          // Reset timer zodat we niet elke 10s blijven rebinden
          midiLastEventAt.set(deviceId, Date.now());
          paintMidiStatus();
          const name = midiAccess.inputs.get(deviceId)?.name || deviceId;
          flashStatus('warn', `${name} stil — listener herstart. Geen verbetering? Trek USB eruit/erin.`);
          return;
        }
      }
      midiMissCount = 0;
      paintMidiStatus();
      return;
    }

    // Device verdwenen uit de inputs-lijst
    midiMissCount++;
    paintMidiStatus();

    if (midiMissCount >= MIDI_MISS_THRESHOLD) {
      midiMissCount = 0;
      // hardReconnect: gooit midiAccess weg en vraagt opnieuw aan.
      // Dit helpt als het device na USB-reconnect een nieuw id heeft gekregen.
      await hardReconnectMidi();
    }
  }

  // Indicator voor de MIDI-verbindingsstatus in het paneel.
  // Toont groen als het gekozen device online is, oranje als het
  // niet gevonden wordt, grijs als er geen device gekozen is.
  // Update de tune-step-indicator in het paneel. Toont de actieve
  // step inclusief bron ('Zeus' of 'eigen'). Wordt aangeroepen bij
  // init en elke keer als het paneel render.
  function paintStepIndicator() {
    const activeEl  = document.getElementById('zm-step-active');
    const sourceEl  = document.getElementById('zm-step-source');
    const inputEl   = document.getElementById('zm-step');
    const labelEl   = document.getElementById('zm-step-hz-label');
    if (!activeEl) return;

    const zeusHz = (() => {
      try {
        const raw = localStorage.getItem(ZEUS_STEP_KEY);
        if (!raw) return null;
        const p = JSON.parse(raw);
        const hz = p?.state?.stepHz;
        return (Number.isFinite(hz) && hz > 0) ? hz : null;
      } catch { return null; }
    })();

    if (zeusHz !== null) {
      // Zeus heeft een actieve step — toon die en verberg het
      // eigen invoerveld.
      activeEl.textContent = formatHz(zeusHz);
      if (sourceEl) {
        sourceEl.textContent = '(Zeus)';
        sourceEl.style.color = '#6b7280';
      }
      if (inputEl)  inputEl.style.display  = 'none';
      if (labelEl)  labelEl.style.display  = 'none';
    } else {
      // Geen Zeus-step beschikbaar — toon eigen invoerveld als
      // fallback.
      activeEl.textContent = formatHz(state.tuneStepHz);
      if (sourceEl) {
        sourceEl.textContent = '(eigen)';
        sourceEl.style.color = '#f59e0b';
      }
      if (inputEl) {
        inputEl.style.display = '';
        inputEl.value = String(state.tuneStepHz);
      }
      if (labelEl) labelEl.style.display = '';
    }
  }

  function formatHz(hz) {
    if (hz >= 1000) return (hz / 1000) + ' kHz';
    return hz + ' Hz';
  }

  function paintMidiStatus() {
    const dot = document.getElementById('zm-midi-dot');
    const lbl = document.getElementById('zm-midi-label');
    if (!dot || !lbl) return;

    if (!state.enabled || !midiAccess) {
      dot.style.background = '#6a7384';
      lbl.textContent = 'MIDI uit';
      return;
    }

    const deviceId = state.devicePort;
    if (!deviceId) {
      // Alle inputs open — toon count.
      const n = openInputs.size;
      dot.style.background = n > 0 ? '#4ade80' : '#f59e0b';
      dot.style.boxShadow   = n > 0 ? '0 0 5px #4ade80' : 'none';
      lbl.textContent = n > 0 ? `${n} device(s)` : 'geen input';
      return;
    }

    const found = midiAccess.inputs.has(deviceId);
    const name  = found ? (midiAccess.inputs.get(deviceId).name || deviceId) : deviceId;
    if (found && openInputs.has(deviceId)) {
      // Check of het device "stil" is (aanwezig maar geen events)
      const lastSeen = midiLastEventAt.get(deviceId) || 0;
      const silent   = lastSeen > 0 && (Date.now() - lastSeen) > MIDI_SILENT_MS;
      if (silent) {
        // Oranje + waarschuwing: aanwezig maar reageert niet
        dot.style.background = '#f59e0b';
        dot.style.boxShadow  = 'none';
        lbl.textContent = `${name} — stil (trek USB eruit/erin)`;
      } else {
        dot.style.background = '#4ade80';
        dot.style.boxShadow  = '0 0 5px #4ade80';
        lbl.textContent = lastSeen
          ? `${name}`
          : `${name} (wacht op eerste event)`;
      }
    } else if (found) {
      dot.style.background = '#f59e0b';
      dot.style.boxShadow   = 'none';
      lbl.textContent = `${name} (herverbinden...)`;
    } else {
      dot.style.background = '#ef4444';
      dot.style.boxShadow   = 'none';
      lbl.textContent = `${name} — niet gevonden`;
    }
  }

  // -----------------------------------------------------------------
  // UI
  // -----------------------------------------------------------------

  function injectStyles() {
    const css = `
      #${PANEL_ID} {
        position: fixed; top: 12px; right: 12px; z-index: 999990;
        font: 12px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
        color: #e8eef5;
        background: linear-gradient(180deg, #1a2230, #0e141d);
        border: 1px solid #2c3a4f; border-radius: 8px;
        box-shadow: 0 6px 18px rgba(0,0,0,0.55);
        width: 460px; height: 70vh;
        min-width: 320px; min-height: 200px;
        max-width: 95vw; max-height: 95vh;
        display: flex; flex-direction: column;
      }
      #${PANEL_ID}.collapsed {
        width: auto; height: auto;
        min-width: 0; min-height: 0;
      }
      #${PANEL_ID} .resize-grip {
        position: absolute; right: 0; bottom: 0;
        width: 14px; height: 14px;
        cursor: nwse-resize; user-select: none;
        background: linear-gradient(135deg,
          transparent 0%, transparent 40%,
          #4b5563 40%, #4b5563 50%,
          transparent 50%, transparent 60%,
          #4b5563 60%, #4b5563 70%,
          transparent 70%, transparent 80%,
          #4b5563 80%, #4b5563 90%,
          transparent 90%);
        opacity: 0.6; border-bottom-right-radius: 8px;
      }
      #${PANEL_ID} .resize-grip:hover { opacity: 1; }
      #${PANEL_ID}.collapsed .resize-grip { display: none; }
      #${PANEL_ID} header {
        display: flex; align-items: center; gap: 8px;
        padding: 8px 10px; border-bottom: 1px solid #2c3a4f;
        cursor: move; user-select: none;
      }
      /* Wanneer ingeklapt: header zo compact mogelijk en de body
       * volledig weg. Resultaat: een klein TX/RX-statusbalkje
       * waar de operator nog wel verbinding en MIDI-aan/uit kan
       * zien, maar dat amper schermruimte vraagt. */
      #${PANEL_ID}.collapsed header {
        padding: 4px 6px; gap: 5px; border-bottom: none;
      }
      #${PANEL_ID}.collapsed header h1 { font-size: 11px; }
      #${PANEL_ID}.collapsed header h1 .ver { display: none; }
      #${PANEL_ID}.collapsed header button { padding: 1px 6px; font-size: 11px; }
      #${PANEL_ID}.collapsed header .ptt-pill {
        font-size: 9px; padding: 1px 4px;
      }
      #${PANEL_ID} header h1 { font-size: 12px; font-weight: 600; margin: 0; flex: 1; letter-spacing: 0.04em; }
      #${PANEL_ID} header h1 .ver {
        font-size: 9px; color: #6b7280; font-weight: 400;
        letter-spacing: 0; margin-left: 4px;
        font-family: ui-monospace, Menlo, monospace;
      }
      #${PANEL_ID} header .dot { width: 8px; height: 8px; border-radius: 50%; background: #6a7384; }
      #${PANEL_ID} header .dot.on { background: #4ade80; box-shadow: 0 0 6px #4ade80; }
      #${PANEL_ID} header .dot.warn { background: #f59e0b; }
      #${PANEL_ID} header .ptt-pill {
        font-size: 10px; font-weight: 600; letter-spacing: 0.05em;
        padding: 2px 6px; border-radius: 3px;
        background: #1f2937; color: #6b7280; border: 1px solid #374151;
        font-family: ui-monospace, Menlo, monospace;
      }
      #${PANEL_ID} header .ptt-pill.tx {
        background: #7f1d1d; color: #fca5a5; border-color: #b91c1c;
        animation: ptt-pulse 0.8s ease-in-out infinite alternate;
      }
      #${PANEL_ID} header .ptt-pill.releasing {
        background: #422006; color: #fbbf24; border-color: #92400e;
      }
      @keyframes ptt-pulse {
        from { box-shadow: 0 0 0 rgba(220, 38, 38, 0.4); }
        to   { box-shadow: 0 0 6px rgba(220, 38, 38, 0.9); }
      }
      #${PANEL_ID} header button {
        background: #1f2937; border: 1px solid #374151; color: #e8eef5;
        padding: 3px 8px; border-radius: 4px; cursor: pointer; font: inherit;
      }
      #${PANEL_ID} header button:hover { background: #2a3441; }
      #${PANEL_ID} .body {
        overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 12px;
      }
      #${PANEL_ID}.collapsed .body { display: none; }
      #${PANEL_ID} .row { display: flex; gap: 6px; align-items: center; }
      #${PANEL_ID} .row > label { color: #9aa5b4; min-width: 70px; }
      #${PANEL_ID} select, #${PANEL_ID} input[type=number], #${PANEL_ID} input[type=text], #${PANEL_ID} textarea {
        background: #0b1019; border: 1px solid #2c3a4f; color: #e8eef5;
        padding: 3px 6px; border-radius: 4px; font: inherit; min-width: 0;
      }
      #${PANEL_ID} textarea { width: 100%; font-family: ui-monospace, Menlo, monospace; font-size: 11px; resize: vertical; }
      #${PANEL_ID} select { flex: 1; }
      #${PANEL_ID} button.primary {
        background: #2563eb; border: 1px solid #3b82f6; color: white;
        padding: 4px 10px; border-radius: 4px; cursor: pointer; font: inherit;
      }
      #${PANEL_ID} button.primary:hover { background: #1d4ed8; }
      #${PANEL_ID} button.ghost {
        background: transparent; border: 1px solid #374151; color: #9aa5b4;
        padding: 3px 8px; border-radius: 4px; cursor: pointer; font: inherit;
      }
      #${PANEL_ID} button.ghost:hover { color: #e8eef5; border-color: #4b5563; }
      #${PANEL_ID} button.danger {
        background: transparent; border: 1px solid #7f1d1d; color: #ef4444;
        padding: 3px 8px; border-radius: 4px; cursor: pointer; font: inherit;
      }
      #${PANEL_ID} button.danger:hover { background: #450a0a; }
      #${PANEL_ID} h2 {
        font-size: 11px; font-weight: 600; color: #9aa5b4; margin: 0;
        text-transform: uppercase; letter-spacing: 0.05em;
      }
      #${PANEL_ID} table { width: 100%; border-collapse: collapse; font-size: 11px; }
      #${PANEL_ID} th, #${PANEL_ID} td {
        padding: 4px 6px; border-bottom: 1px solid #1f2937; text-align: left; vertical-align: middle;
      }
      #${PANEL_ID} th { color: #6b7280; font-weight: 500; font-size: 10px; text-transform: uppercase; }
      #${PANEL_ID} td.cmd { color: #e8eef5; }
      #${PANEL_ID} td.input { color: #9aa5b4; font-family: ui-monospace, Menlo, monospace; font-size: 10px; }
      #${PANEL_ID} td .iconbtn {
        background: transparent; border: none; color: #6b7280; cursor: pointer;
        font: inherit; padding: 0 4px; font-size: 13px;
      }
      #${PANEL_ID} td .iconbtn:hover { color: #e8eef5; }
      #${PANEL_ID} td .iconbtn.del:hover { color: #ef4444; }
      #${PANEL_ID} .status { font-size: 11px; color: #9aa5b4; min-height: 16px; }
      #${PANEL_ID} .status.ok { color: #4ade80; }
      #${PANEL_ID} .status.warn { color: #f59e0b; }
      #${PANEL_ID} .status.error { color: #ef4444; }
      #${PANEL_ID} .learning-overlay {
        position: absolute; inset: 0; background: rgba(7,11,18,0.95);
        border-radius: 8px; display: flex; flex-direction: column;
        align-items: center; justify-content: center; gap: 12px;
        text-align: center; padding: 24px;
      }
      #${PANEL_ID} .learning-overlay strong { color: #4ade80; font-size: 14px; }
      #${PANEL_ID} .monitor {
        background: #06090e; border: 1px solid #1f2937; border-radius: 4px;
        font-family: ui-monospace, Menlo, monospace; font-size: 10px; color: #9aa5b4;
        max-height: 130px; overflow-y: auto; padding: 4px 6px;
      }
      #${PANEL_ID} .monitor .row { padding: 1px 0; gap: 8px; }
      #${PANEL_ID} .monitor .matched { color: #4ade80; }
      #${PANEL_ID} .monitor .bytes { color: #6b7280; }
      #${PANEL_ID} .editor {
        background: #0b1019; border: 1px solid #1f2937; border-radius: 4px;
        padding: 8px; display: flex; flex-direction: column; gap: 8px;
      }
      #${PANEL_ID} .editor h3 { font-size: 11px; font-weight: 600; margin: 0; color: #e8eef5; }
      #${PANEL_ID} .zones-table th, #${PANEL_ID} .zones-table td {
        padding: 2px 4px; border: none;
      }
      #${PANEL_ID} .zones-table input {
        width: 56px; text-align: center; padding: 2px 4px;
      }
      #${PANEL_ID} .zones-table input.out { width: 80px; }
      #${PANEL_ID} .testresult {
        font-family: ui-monospace, Menlo, monospace; font-size: 10px;
        color: #4ade80; padding: 2px 4px;
      }
      #${PANEL_ID} details { background: #0b1019; border: 1px solid #1f2937; border-radius: 4px; padding: 6px 8px; }
      #${PANEL_ID} details > summary { cursor: pointer; color: #9aa5b4; font-size: 11px; font-weight: 500; }
      #${PANEL_ID} details[open] > summary { color: #e8eef5; }
    `;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  function buildPanel() {
    if (document.getElementById(PANEL_ID)) return;
    const root = document.createElement('div');
    root.id = PANEL_ID;
    root.style.position = 'fixed';
    root.innerHTML = `
      <header>
        <span class="dot" id="zm-conn"></span>
        <span class="ptt-pill" id="zm-ptt" title="PTT-state (optimistisch)">RX</span>
        <h1>Zeus MIDI <span class="ver">v${VERSION}</span></h1>
        <button class="ghost" id="zm-toggle"></button>
        <button class="ghost" id="zm-collapse" title="Klap in/uit">–</button>
      </header>
      <div class="body">
        <div class="row">
          <label>Apparaat</label>
          <select id="zm-device"></select>
          <button class="ghost" id="zm-midi-reconnect" title="Herverbind MIDI-stack (zonder reboot)" style="padding:2px 7px;font-size:14px">&#8635;</button>
        </div>
        <div class="row" style="gap:6px;margin-top:-6px;padding-bottom:2px">
          <span id="zm-midi-dot" style="width:7px;height:7px;border-radius:50%;background:#6a7384;flex-shrink:0;display:inline-block"></span>
          <span id="zm-midi-label" style="color:#6b7280;font-size:10px;flex:1"></span>
        </div>
        <div class="row">
          <label>Tune-step</label>
          <span id="zm-step-active" style="color:#4ade80;font-size:11px;font-family:ui-monospace,monospace;min-width:52px"></span>
          <span style="color:#6b7280;font-size:10px" id="zm-step-source"></span>
          <input id="zm-step" type="number" min="1" max="100000" style="width:72px;display:none" title="Fallback als Zeus geen step heeft" />
          <span style="color:#6b7280;font-size:10px" id="zm-step-hz-label" style="display:none">Hz</span>
        </div>

        <details id="zm-audio-section">
          <summary>Audio-apparaten <span id="zm-audio-status" style="color:#6b7280;font-size:10px"></span></summary>
          <div id="zm-audio-body"></div>
        </details>

        <details open id="zm-monitor-section">
          <summary>MIDI-monitor (live)</summary>
          <div class="monitor" id="zm-monitor"></div>
        </details>

        <h2>Mappings</h2>
        <div class="row">
          <select id="zm-cmd"></select>
          <select id="zm-kind" style="flex:0 0 110px"></select>
          <button class="primary" id="zm-learn">Leer</button>
        </div>
        <table>
          <thead><tr><th>Commando</th><th>Type</th><th>Input</th><th></th></tr></thead>
          <tbody id="zm-tbl"></tbody>
        </table>

        <div id="zm-editor"></div>

        <div class="status" id="zm-status"></div>
        <div class="row" style="justify-content:space-between">
          <button class="ghost" id="zm-export">Export</button>
          <button class="ghost" id="zm-import">Import</button>
          <button class="ghost" id="zm-edit-raw">Bewerk JSON</button>
          <button class="danger" id="zm-reset">Reset alles</button>
        </div>
      </div>
      <div class="resize-grip" id="zm-resize" title="Sleep om te schalen"></div>
    `;
    document.body.appendChild(root);

    // Restoor opgeslagen panel-dimensies (los van mappings — gewone
    // localStorage-key zodat het ook bewaard blijft tussen versies).
    restorePanelGeometry(root);
    enableResize(root, document.getElementById('zm-resize'));

    const cmdSel = document.getElementById('zm-cmd');
    for (const [k, v] of Object.entries(COMMANDS)) {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = `${v.label}${v.tx ? ' ⚠' : ''}`;
      cmdSel.appendChild(opt);
    }
    cmdSel.addEventListener('change', refreshKindOptions);
    refreshKindOptions();

    document.getElementById('zm-toggle').addEventListener('click', toggleEnabled);
    // Cache de inline-afmetingen wanneer we inklappen, zodat bij
    // uitklappen exact dezelfde grootte terugkomt. CSS .collapsed
    // forceert width/height auto, maar dat kan alleen winnen als de
    // inline styles weg zijn (inline > class). Vandaar de suspend/
    // restore-dans hieronder.
    let savedInlineGeometry = null;
    document.getElementById('zm-collapse').addEventListener('click', () => {
      const isCollapsed = root.classList.toggle('collapsed');
      if (isCollapsed) {
        // Onthoud huidige inline width/height en haal ze weg zodat
        // de CSS-regel `.collapsed { width:auto; height:auto }` kan
        // grijpen. Anders blijft het venster groot en leeg — wat
        // onze gebruiker zag op een eerdere screenshot.
        savedInlineGeometry = {
          width:  root.style.width,
          height: root.style.height,
        };
        root.style.width  = '';
        root.style.height = '';
      } else if (savedInlineGeometry) {
        // Herstel exact wat eerder ingesteld was.
        root.style.width  = savedInlineGeometry.width;
        root.style.height = savedInlineGeometry.height;
        savedInlineGeometry = null;
      }
      // Toon '+' wanneer ingeklapt (vergroten), '–' wanneer open
      // (inklappen). Intuïtief: '+' = venster groter maken.
      document.getElementById('zm-collapse').textContent = isCollapsed ? '+' : '–';
    });
    document.getElementById('zm-device').addEventListener('change', (e) => {
      state.devicePort = e.target.value || null;
      saveState();
      rebindInputs();
      paintMidiStatus();
    });
    document.getElementById('zm-midi-reconnect').addEventListener('click', () => {
      // Knop: herverbind MIDI-stack. Drie situaties:
      //  1. Device is even weg geweest maar is terug: hardReconnect
      //     haalt het opnieuw op zonder reboot.
      //  2. Device stuurt geen events meer maar is nog "connected":
      //     rebind reset de listener.
      //  3. Niets werkt: gebruiker ziet de foutmelding en weet dat
      //     een USB-disconnect/reconnect of browserherlaad nodig is.
      hardReconnectMidi();
    });
    document.getElementById('zm-step').addEventListener('change', (e) => {
      const n = parseInt(e.target.value, 10);
      state.tuneStepHz = clamp(1, 100000, Number.isFinite(n) ? n : TUNE_STEP_HZ_DEFAULT);
      saveState();
    });
    document.getElementById('zm-learn').addEventListener('click', () => {
      const cmd = document.getElementById('zm-cmd').value;
      const kind = document.getElementById('zm-kind').value;
      startLearn(cmd, kind);
    });
    document.getElementById('zm-export').addEventListener('click', exportMappings);
    document.getElementById('zm-import').addEventListener('click', importMappings);
    document.getElementById('zm-edit-raw').addEventListener('click', openRawJsonEditor);
    document.getElementById('zm-reset').addEventListener('click', () => {
      if (!confirm('Alle mappings wissen?')) return;
      state.mappings = [];
      saveState();
      renderMappings();
    });
    enableDrag(root, root.querySelector('header'));

    paintEnabled();
    paintConnectivity();
    paintPtt();
    paintMidiStatus();
    paintStepIndicator();
    document.getElementById('zm-step').value = String(state.tuneStepHz);
    renderMappings();
    renderMonitor();
    renderAudioPanel();
    // Verfris de device-list als de audio-sectie wordt opengeklapt —
    // labels kunnen pas zichtbaar zijn na mic-grant.
    const audioSection = document.getElementById('zm-audio-section');
    if (audioSection) {
      audioSection.addEventListener('toggle', () => {
        if (audioSection.open) {
          refreshAudioDevices().then(renderAudioPanel);
        }
      });
    }
  }

  function refreshKindOptions() {
    const cmd = document.getElementById('zm-cmd').value;
    const sel = document.getElementById('zm-kind');
    const meta = COMMANDS[cmd];
    sel.innerHTML = '';
    for (const k of meta.kinds) {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = k;
      sel.appendChild(opt);
    }
  }

  function enableDrag(panel, handle) {
    let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
    handle.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      dragging = true;
      sx = e.clientX; sy = e.clientY;
      const r = panel.getBoundingClientRect();
      ox = r.left; oy = r.top;
      panel.style.right = 'auto';
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      panel.style.left = (ox + e.clientX - sx) + 'px';
      panel.style.top = (oy + e.clientY - sy) + 'px';
    });
    window.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      savePanelGeometry(panel);
    });
  }

  // Resize-handler. We laten de gebruiker breedte én hoogte aanpassen
  // door de grip rechtsonder te slepen. Min/max worden door CSS
  // afgedwongen, dus we hoeven hier alleen vrije sleep af te handelen.
  function enableResize(panel, grip) {
    let resizing = false, sx = 0, sy = 0, sw = 0, sh = 0;
    grip.addEventListener('mousedown', (e) => {
      resizing = true;
      sx = e.clientX; sy = e.clientY;
      const r = panel.getBoundingClientRect();
      sw = r.width; sh = r.height;
      // Wanneer we vanaf rechtsboven (default) resizen, moet het
      // anker links-boven worden zodat het paneel niet "vlucht" naar
      // links onder onze cursor uit. Bevries dus de huidige left/top.
      panel.style.right = 'auto';
      panel.style.left = r.left + 'px';
      panel.style.top = r.top + 'px';
      e.preventDefault();
      e.stopPropagation();
    });
    window.addEventListener('mousemove', (e) => {
      if (!resizing) return;
      const w = sw + (e.clientX - sx);
      const h = sh + (e.clientY - sy);
      panel.style.width = w + 'px';
      panel.style.height = h + 'px';
    });
    window.addEventListener('mouseup', () => {
      if (!resizing) return;
      resizing = false;
      savePanelGeometry(panel);
    });
  }

  // Persist paneel-positie en -afmeting in eigen storage-key zodat
  // het buiten de mappings staat (mappings exporteer je naar een
  // andere PC; geometry is per-instantie). Restorebare velden:
  // left, top, width, height. Ontbrekende waardes worden genegeerd
  // zodat de defaults uit CSS in stand blijven.
  const GEOMETRY_KEY = 'zeus-midi-userscript-geometry-v1';
  function savePanelGeometry(panel) {
    try {
      const r = panel.getBoundingClientRect();
      // Wanneer ingeklapt is de width/height van het venster de
      // gekrompen header-grootte. Die mogen we niet opslaan, anders
      // verlies je je echte venster-afmetingen na een drag-tijdens-
      // collapsed. Bij collapsed bewaren we dus alleen de positie.
      const isCollapsed = panel.classList.contains('collapsed');
      const prev = (() => {
        try { return JSON.parse(localStorage.getItem(GEOMETRY_KEY) || '{}'); }
        catch { return {}; }
      })();
      const data = {
        left:   Math.round(r.left),
        top:    Math.round(r.top),
        width:  isCollapsed ? prev.width  : Math.round(r.width),
        height: isCollapsed ? prev.height : Math.round(r.height),
      };
      localStorage.setItem(GEOMETRY_KEY, JSON.stringify(data));
    } catch { /* quota or serialization error — niet fataal */ }
  }
  function restorePanelGeometry(panel) {
    try {
      const raw = localStorage.getItem(GEOMETRY_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      // Defensief: alleen toepassen als waardes redelijk zijn en
      // het paneel binnen de viewport blijft. Anders default-CSS.
      if (Number.isFinite(data.left) && data.left >= 0 && data.left < window.innerWidth - 50) {
        panel.style.left = data.left + 'px';
        panel.style.right = 'auto';
      }
      if (Number.isFinite(data.top) && data.top >= 0 && data.top < window.innerHeight - 50) {
        panel.style.top = data.top + 'px';
      }
      if (Number.isFinite(data.width) && data.width >= 320) {
        panel.style.width = data.width + 'px';
      }
      if (Number.isFinite(data.height) && data.height >= 200) {
        panel.style.height = data.height + 'px';
      }
    } catch { /* niet fataal */ }
  }

  function renderDevices() {
    const sel = document.getElementById('zm-device');
    if (!sel) return;
    sel.innerHTML = '<option value="">— alle —</option>';
    if (!midiAccess) {
      sel.innerHTML += '<option disabled>(MIDI niet geïnitialiseerd)</option>';
      return;
    }
    for (const inp of midiAccess.inputs.values()) {
      const opt = document.createElement('option');
      opt.value = inp.id;
      opt.textContent = `${inp.name || inp.id} ${inp.manufacturer ? `(${inp.manufacturer})` : ''}`;
      if (state.devicePort === inp.id) opt.selected = true;
      sel.appendChild(opt);
    }
  }

  function renderMappings() {
    const tbl = document.getElementById('zm-tbl');
    if (!tbl) return;
    tbl.innerHTML = '';
    for (const m of state.mappings) {
      const tr = document.createElement('tr');
      const lbl = COMMANDS[m.command] ? COMMANDS[m.command].label : m.command;
      // Mode-badge voor button-ptt en button-tun
      const modeBadge = (m.kind === 'button-ptt' || m.kind === 'button-tun') && m.mode
        ? `<span style="font-size:9px;background:#1f2937;border:1px solid #374151;border-radius:3px;padding:1px 4px;margin-left:3px;color:#9aa5b4">${m.mode}</span>`
        : '';
      tr.innerHTML = `
        <td class="cmd">${escapeHtml(lbl)}${modeBadge}</td>
        <td class="input">${m.kind}</td>
        <td class="input" style="cursor:pointer" title="Klik om MIDI-signaal opnieuw te leren" data-relearn="${m.id}">${describeInput(m)} <span style="color:#6b7280;font-size:9px">↺</span></td>
        <td>
          <button class="iconbtn edit" title="Bewerk opties" data-id="${m.id}">✎</button>
          <button class="iconbtn del" title="Verwijder" data-id="${m.id}">✕</button>
        </td>
      `;
      tbl.appendChild(tr);
    }
    tbl.querySelectorAll('[data-relearn]').forEach((td) => {
      td.addEventListener('click', () => {
        const m = state.mappings.find((x) => x.id === td.dataset.relearn);
        if (!m) return;
        // Start learn-mode maar bewaar de bestaande mapping-opties (mode,
        // zones, accel, etc.) — alleen het MIDI-signaal wordt herleerd.
        startLearnForExistingMapping(m);
      });
    });
    tbl.querySelectorAll('.del').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mappings = state.mappings.filter((x) => x.id !== btn.dataset.id);
        if (editingMappingId === btn.dataset.id) editingMappingId = null;
        saveState();
        renderMappings();
      });
    });
    tbl.querySelectorAll('.edit').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingMappingId = btn.dataset.id;
        renderEditor();
      });
    });
    renderEditor();
  }

  function describeInput(m) {
    const ch = m.channel === -1 ? 'ch*' : `ch${m.channel + 1}`;
    if (m.inputType === 'cc') return `${ch} CC #${m.dataByte}`;
    if (m.inputType === 'note') return `${ch} Note ${m.dataByte}`;
    if (m.inputType === 'pitchbend') return `${ch} PitchBend`;
    return `${ch} ${m.inputType}`;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function renderEditor() {
    const host = document.getElementById('zm-editor');
    if (!host) return;
    if (!editingMappingId) { host.innerHTML = ''; return; }
    const m = state.mappings.find((x) => x.id === editingMappingId);
    if (!m) { host.innerHTML = ''; editingMappingId = null; return; }
    const meta = COMMANDS[m.command];

    host.innerHTML = `
      <div class="editor">
        <h3>Bewerk: ${escapeHtml(meta.label)} <span style="color:#6b7280">(${m.kind})</span></h3>

        <div class="row">
          <label>Commando</label>
          <select class="ed-cmd">
            ${Object.entries(COMMANDS).map(([k, v]) =>
              `<option value="${k}" ${k === m.command ? 'selected' : ''}>${escapeHtml(v.label)}</option>`).join('')}
          </select>
        </div>

        <div class="row">
          <label>Type</label>
          <select class="ed-kind">
            ${meta.kinds.map((k) => `<option value="${k}" ${k === m.kind ? 'selected' : ''}>${k}</option>`).join('')}
          </select>
        </div>

        <div class="row">
          <label>Input</label>
          <select class="ed-itype" style="flex:0 0 110px">
            ${INPUT_TYPES.map((t) => `<option value="${t}" ${t === m.inputType ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
          <select class="ed-ch" style="flex:0 0 80px">
            <option value="-1" ${m.channel === -1 ? 'selected' : ''}>elk</option>
            ${Array.from({ length: 16 }, (_, i) =>
              `<option value="${i}" ${m.channel === i ? 'selected' : ''}>ch${i + 1}</option>`).join('')}
          </select>
          <input class="ed-data" type="number" min="-1" max="127" value="${m.dataByte}"
            style="width:64px" ${m.inputType === 'pitchbend' ? 'disabled' : ''} />
          <span style="color:#6b7280;font-size:10px">${m.inputType === 'pitchbend' ? '(n.v.t.)' : 'CC/Note #'}</span>
        </div>

        ${m.kind === 'encoder' ? `
        <div class="row">
          <label>Inverse</label>
          <input type="checkbox" class="ed-invert" ${m.invert ? 'checked' : ''} />
          <span style="color:#6b7280;font-size:10px">spiegel encoder-richting</span>
        </div>
        <div class="row">
          <label>Accel</label>
          <input type="checkbox" class="ed-accel" ${m.accel !== false ? 'checked' : ''} />
          <span style="color:#6b7280;font-size:10px">sneller draaien = grotere stap (THRA-stijl)</span>
        </div>` : ''}

        ${m.kind === 'button-ptt' ? `
        <div class="row">
          <label>Modus</label>
          <button class="map-btn${m.mode === 'momentary' ? ' active' : ''} ed-mode" data-mode="momentary"
            style="padding:3px 8px;border-radius:4px;border:1px solid #374151;background:${m.mode === 'momentary' ? '#2563eb' : 'transparent'};color:${m.mode === 'momentary' ? 'white' : '#9aa5b4'};cursor:pointer;font:inherit">
            &#9201; Vasthouden (Momentary)
          </button>
          <button class="map-btn${m.mode === 'toggle' ? ' active' : ''} ed-mode" data-mode="toggle"
            style="padding:3px 8px;border-radius:4px;border:1px solid #374151;background:${m.mode === 'toggle' ? '#2563eb' : 'transparent'};color:${m.mode === 'toggle' ? 'white' : '#9aa5b4'};cursor:pointer;font:inherit">
            &#8635; Toggle
          </button>
        </div>` : ''}

        ${m.kind === 'button-tun' ? `
        <div class="row">
          <label>Modus</label>
          <button class="ed-mode${m.mode === 'momentary' ? ' tun-active' : ''}" data-mode="momentary"
            style="padding:3px 8px;border-radius:4px;border:1px solid #374151;background:${m.mode === 'momentary' ? '#2563eb' : 'transparent'};color:${m.mode === 'momentary' ? 'white' : '#9aa5b4'};cursor:pointer;font:inherit">
            &#9201; Vasthouden
          </button>
          <button class="ed-mode${m.mode === 'toggle' ? ' tun-active' : ''}" data-mode="toggle"
            style="padding:3px 8px;border-radius:4px;border:1px solid #374151;background:${m.mode === 'toggle' ? '#2563eb' : 'transparent'};color:${m.mode === 'toggle' ? 'white' : '#9aa5b4'};cursor:pointer;font:inherit">
            &#8635; Toggle
          </button>
          <button class="ed-mode${m.mode === 'pulse' ? ' tun-active' : ''}" data-mode="pulse"
            style="padding:3px 8px;border-radius:4px;border:1px solid #374151;background:${m.mode === 'pulse' ? '#2563eb' : 'transparent'};color:${m.mode === 'pulse' ? 'white' : '#9aa5b4'};cursor:pointer;font:inherit">
            &#9889; Pulse
          </button>
        </div>
        ${m.mode === 'pulse' ? `
        <div class="row">
          <label>Pulse duur</label>
          <input class="ed-pulsems" type="number" min="50" max="5000" value="${m.pulseMs || 500}" style="width:70px" />
          <span style="color:#6b7280;font-size:10px">ms (voor automatische tuner)</span>
        </div>` : ''}` : ''}

        ${m.kind === 'slider' && meta.range ? `
        <div class="row">
          <label>Clamp</label>
          <input type="checkbox" class="ed-clamp" ${m.clampToRange ? 'checked' : ''} />
          <span style="color:#6b7280;font-size:10px">begrens tot ${meta.range[0]}..${meta.range[1]}</span>
        </div>` : ''}

        <div>
          <h3 style="margin-bottom:4px">Zones <span style="color:#6b7280;font-size:10px">${zoneHint(m.kind)}</span></h3>
          <table class="zones-table">
            <thead>
              <tr><th>van</th><th>tot</th><th>output</th><th></th></tr>
            </thead>
            <tbody class="zones-body">
              ${m.zones.map((z, i) => `
                <tr data-i="${i}">
                  <td><input type="number" class="z-lo" value="${z.lo}" /></td>
                  <td><input type="number" class="z-hi" value="${z.hi}" /></td>
                  <td><input type="text" class="z-out out" value="${escapeHtml(String(z.out))}" /></td>
                  <td><button class="iconbtn del" title="Verwijder">✕</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <div class="row" style="margin-top:4px">
            <button class="ghost ed-zone-add">+ Zone</button>
            <button class="ghost ed-zone-default">Reset naar default</button>
            ${m.kind === 'encoder' ? `<button class="ghost ed-detect-center" title="Detecteer de idle-waarde van je encoder">Detecteer center</button>` : ''}
            <button class="ghost ed-test">Test (val)</button>
            <input class="ed-test-val" type="number" placeholder="value" style="width:80px" />
            <span class="testresult"></span>
          </div>
          <div class="ed-detect-status" style="font-size:10px;color:#9aa5b4;margin-top:4px"></div>
        </div>

        <div class="row">
          <label>Notitie</label>
          <input type="text" class="ed-note" value="${escapeHtml(m.note)}" style="flex:1" placeholder="(vrije tekst)"/>
        </div>

        <div class="row" style="justify-content:flex-end">
          <button class="ghost ed-close">Sluit</button>
          <button class="primary ed-save">Bewaar</button>
        </div>
      </div>
    `;

    const ed = host.querySelector('.editor');
    ed.querySelector('.ed-cmd').addEventListener('change', (e) => {
      const newCmd = e.target.value;
      const newMeta = COMMANDS[newCmd];
      m.command = newCmd;
      if (!newMeta.kinds.includes(m.kind)) {
        m.kind = newMeta.kinds[0];
        m.zones = defaultZonesFor(m.kind, newMeta.range);
      }
      renderEditor();
    });
    ed.querySelector('.ed-kind').addEventListener('change', (e) => {
      m.kind = e.target.value;
      m.zones = defaultZonesFor(m.kind, meta.range);
      renderEditor();
    });
    ed.querySelector('.ed-itype').addEventListener('change', (e) => {
      m.inputType = e.target.value;
      if (m.inputType === 'pitchbend') m.dataByte = -1;
      renderEditor();
    });
    ed.querySelector('.ed-ch').addEventListener('change', (e) => {
      m.channel = parseInt(e.target.value, 10);
    });
    ed.querySelector('.ed-data').addEventListener('change', (e) => {
      m.dataByte = parseInt(e.target.value, 10);
    });
    if (ed.querySelector('.ed-invert')) {
      ed.querySelector('.ed-invert').addEventListener('change', (e) => { m.invert = e.target.checked; });
    }
    if (ed.querySelector('.ed-accel')) {
      ed.querySelector('.ed-accel').addEventListener('change', (e) => { m.accel = e.target.checked; });
    }
    if (ed.querySelector('.ed-clamp')) {
      ed.querySelector('.ed-clamp').addEventListener('change', (e) => { m.clampToRange = e.target.checked; });
    }
    // Mode-knoppen voor button-ptt en button-tun
    ed.querySelectorAll('.ed-mode').forEach((btn) => {
      btn.addEventListener('click', () => {
        m.mode = btn.dataset.mode;
        renderEditor(); // herteken zodat Pulse-duur-veld verschijnt/verdwijnt
      });
    });
    if (ed.querySelector('.ed-pulsems')) {
      ed.querySelector('.ed-pulsems').addEventListener('change', (e) => {
        m.pulseMs = Math.max(50, Math.min(5000, parseInt(e.target.value, 10) || 500));
      });
    }
    ed.querySelector('.ed-note').addEventListener('change', (e) => { m.note = e.target.value; });

    ed.querySelectorAll('.zones-body tr').forEach((tr) => {
      const i = parseInt(tr.dataset.i, 10);
      tr.querySelector('.z-lo').addEventListener('change', (e) => {
        m.zones[i].lo = parseInt(e.target.value, 10) || 0;
      });
      tr.querySelector('.z-hi').addEventListener('change', (e) => {
        m.zones[i].hi = parseInt(e.target.value, 10) || 0;
      });
      tr.querySelector('.z-out').addEventListener('change', (e) => {
        const raw = e.target.value.trim();
        const n = Number(raw);
        m.zones[i].out = Number.isFinite(n) && raw !== '' ? n : raw;
      });
      tr.querySelector('.del').addEventListener('click', () => {
        m.zones.splice(i, 1);
        renderEditor();
      });
    });

    ed.querySelector('.ed-zone-add').addEventListener('click', () => {
      m.zones.push({ lo: 0, hi: 0, out: 0 });
      renderEditor();
    });
    ed.querySelector('.ed-zone-default').addEventListener('click', () => {
      m.zones = defaultZonesFor(m.kind, meta.range);
      renderEditor();
    });
    const detectBtn = ed.querySelector('.ed-detect-center');
    if (detectBtn) {
      detectBtn.addEventListener('click', () => {
        const statusEl = ed.querySelector('.ed-detect-status');
        if (centerDetect) {
          // Tweede klik = annuleer
          stopCenterDetect();
          statusEl.textContent = 'Geannuleerd.';
          return;
        }
        if (!midiAccess) {
          statusEl.textContent = '⚠ MIDI nog niet geïnitialiseerd — klik eerst op "Aan" rechtsboven.';
          return;
        }
        startCenterDetect(m, statusEl, (center) => {
          applyCenterToZones(m.zones, center);
          renderEditor();
          // Re-flash status omdat renderEditor het opnieuw bouwt
          const newStatus = document.querySelector('#zm-editor .ed-detect-status');
          if (newStatus) {
            newStatus.innerHTML = `✓ Center toegepast: <strong>${center}</strong>. Klik <em>Bewaar</em> om te bewaren.`;
          }
        });
      });
    }
    ed.querySelector('.ed-test').addEventListener('click', () => {
      const val = parseInt(ed.querySelector('.ed-test-val').value, 10);
      const out = evaluateZones(val, m.zones);
      ed.querySelector('.testresult').textContent =
        out === null ? '(geen zone matcht)' : `→ ${JSON.stringify(out)}`;
    });

    ed.querySelector('.ed-close').addEventListener('click', () => {
      editingMappingId = null;
      renderEditor();
    });
    ed.querySelector('.ed-save').addEventListener('click', () => {
      saveState();
      flashStatus('ok', 'Mapping opgeslagen');
      renderMappings();
    });
  }

  function zoneHint(kind) {
    if (kind === 'encoder') return 'in: 0..127 (raw MIDI value), out: tick-grootte (signed int, 0=stop)';
    if (kind === 'slider') return 'in: 0..127 of 0..16383 (pitchbend), out: getal in command-eenheid';
    if (kind === 'button' || kind === 'button-hold') return "out: 'press' of 'release'";
    if (kind === 'button-toggle') return "out: 'toggle' of 'none'";
    return '';
  }

  function openRawJsonEditor() {
    const host = document.getElementById('zm-editor');
    if (!host) return;
    editingMappingId = null;
    host.innerHTML = `
      <div class="editor">
        <h3>Bewerk alle mappings als JSON</h3>
        <textarea id="zm-raw" rows="14" spellcheck="false"></textarea>
        <div class="row" style="justify-content:space-between">
          <span class="status" id="zm-raw-status"></span>
          <span>
            <button class="ghost zm-raw-cancel">Annuleer</button>
            <button class="primary zm-raw-apply">Toepassen</button>
          </span>
        </div>
      </div>
    `;
    document.getElementById('zm-raw').value = JSON.stringify(state.mappings, null, 2);
    host.querySelector('.zm-raw-cancel').addEventListener('click', () => { host.innerHTML = ''; });
    host.querySelector('.zm-raw-apply').addEventListener('click', () => {
      const txt = document.getElementById('zm-raw').value;
      try {
        const parsed = JSON.parse(txt);
        if (!Array.isArray(parsed)) throw new Error('moet een array zijn');
        const next = parsed.map(normalizeMapping);
        state.mappings = next;
        saveState();
        renderMappings();
        document.getElementById('zm-raw-status').textContent = `OK — ${next.length} mappings`;
        document.getElementById('zm-raw-status').className = 'status ok';
        flashStatus('ok', 'JSON toegepast');
      } catch (err) {
        const el = document.getElementById('zm-raw-status');
        el.textContent = `Fout: ${err.message || err}`;
        el.className = 'status error';
      }
    });
  }

  // ---------------- Audio-apparaten panel ----------------
  // Deze functie tekent de audio-sectie (input/output device-lijsten,
  // mox-aware switching, test-knoppen). Wordt aangeroepen bij open van
  // het paneel en bij elke devicechange-event.
  function renderAudioPanel() {
    const host = document.getElementById('zm-audio-body');
    const statusEl = document.getElementById('zm-audio-status');
    if (!host) return;

    // Capability-detectie. setSinkId is recent in Chrome/Edge en
    // ontbreekt in Firefox. We tonen dan de selector wel maar met
    // duidelijke melding dat hij niet zal werken.
    const hasSetSinkId = typeof AudioContext !== 'undefined'
      && typeof AudioContext.prototype.setSinkId === 'function';
    const hasMediaDevices = !!navigator.mediaDevices?.enumerateDevices;

    // Status-tekst in de summary-line.
    if (statusEl) {
      const parts = [];
      if (audioConfig.enabled) parts.push('actief');
      else parts.push('uit');
      if (audioConfig.inputDeviceId) parts.push('IN gekozen');
      if (audioConfig.outputDeviceId) parts.push('OUT gekozen');
      if (audioConfig.moxAwareSwitching) parts.push('MOX-switch');
      statusEl.textContent = '— ' + parts.join(', ');
    }

    if (!hasMediaDevices) {
      host.innerHTML = `
        <div class="status error">
          Audio-apparaat-API niet beschikbaar in deze browser.
          Gebruik Chrome of Edge.
        </div>
      `;
      return;
    }

    const inputOptions = audioDevices.inputs.map((d) => {
      const sel = audioConfig.inputDeviceId === d.deviceId ? 'selected' : '';
      const label = d.label || `Input ${d.deviceId.slice(0, 8)}`;
      return `<option value="${escapeHtml(d.deviceId)}" ${sel}>${escapeHtml(label)}</option>`;
    }).join('');

    const moxInputOptions = audioDevices.inputs.map((d) => {
      const sel = audioConfig.moxInputDeviceId === d.deviceId ? 'selected' : '';
      const label = d.label || `Input ${d.deviceId.slice(0, 8)}`;
      return `<option value="${escapeHtml(d.deviceId)}" ${sel}>${escapeHtml(label)}</option>`;
    }).join('');

    const outputOptions = audioDevices.outputs.map((d) => {
      const sel = audioConfig.outputDeviceId === d.deviceId ? 'selected' : '';
      const label = d.label || `Output ${d.deviceId.slice(0, 8)}`;
      return `<option value="${escapeHtml(d.deviceId)}" ${sel}>${escapeHtml(label)}</option>`;
    }).join('');

    const labelsMissing = audioDevices.inputs.some((d) => !d.label)
      || audioDevices.outputs.some((d) => !d.label);

    host.innerHTML = `
      <div class="editor">
        <div class="row">
          <label>Audio-patch</label>
          <input type="checkbox" id="zm-aud-enabled" ${audioConfig.enabled ? 'checked' : ''} />
          <span style="color:#6b7280;font-size:10px">aan = onze keuzes worden toegepast</span>
        </div>

        ${labelsMissing ? `
        <div class="status warn">
          Labels ontbreken — klik <button class="ghost" id="zm-aud-grant" style="padding:1px 6px">Sta toe</button> om mic-toestemming te geven, dan zijn de namen zichtbaar.
        </div>` : ''}

        <h3 style="margin-top:6px">Input (mic-uplink → Zeus)</h3>
        <div class="row">
          <label>Default</label>
          <select id="zm-aud-input">
            <option value="">— OS-default —</option>
            ${inputOptions}
          </select>
          <button class="ghost" id="zm-aud-test-in" title="Toont mic-level">Test</button>
        </div>
        <div id="zm-aud-test-meter" style="height:6px;background:#0b1019;border:1px solid #1f2937;border-radius:3px;display:none">
          <div id="zm-aud-test-meter-fill" style="height:100%;background:#4ade80;width:0%;transition:width 0.05s"></div>
        </div>

        <div class="row">
          <input type="checkbox" id="zm-aud-mox-switch" ${audioConfig.moxAwareSwitching ? 'checked' : ''} />
          <label for="zm-aud-mox-switch" style="color:#9aa5b4;min-width:0">
            Wissel naar andere mic tijdens MOX (voor digi-modes)
          </label>
        </div>
        ${audioConfig.moxAwareSwitching ? `
        <div class="row">
          <label>Bij MOX</label>
          <select id="zm-aud-mox-input">
            <option value="">— zelfde als default —</option>
            ${moxInputOptions}
          </select>
        </div>
        <div class="status warn" style="font-size:10px">
          MOX-switching vereist heropenen van de mic-stream. Bij de
          eerste switch in een sessie kan een herlaad nodig zijn als
          Zeus de oude stream blijft gebruiken.
        </div>` : ''}

        <h3 style="margin-top:10px">Output (RX-audio uit Zeus)</h3>
        ${!hasSetSinkId ? `
        <div class="status error" style="font-size:10px">
          Deze browser ondersteunt geen output-routing (AudioContext.setSinkId
          ontbreekt). Gebruik Chrome of Edge ≥ 110. Output-keuze hieronder
          wordt opgeslagen maar niet toegepast.
        </div>` : ''}
        <div class="row">
          <label>Speaker</label>
          <select id="zm-aud-output">
            <option value="">— OS-default —</option>
            ${outputOptions}
          </select>
          <button class="ghost" id="zm-aud-test-out" title="Speel testtoon">Test</button>
        </div>

        <div class="row" style="margin-top:8px;justify-content:space-between">
          <button class="ghost" id="zm-aud-refresh">Lijst verversen</button>
          <button class="ghost" id="zm-aud-reopen" title="Forceert Zeus om de mic-stream opnieuw te openen">Mic heropenen</button>
        </div>
      </div>
    `;

    // Event-bindings
    document.getElementById('zm-aud-enabled').addEventListener('change', (e) => {
      audioConfig.enabled = e.target.checked;
      saveAudioConfig();
      renderAudioPanel();
      // Een wijziging van enabled-flag verandert effective-deviceId,
      // dus volgende mic-stream-aanvraag krijgt al het juiste device.
      // Voor de huidige open stream is een heropenen nodig.
    });

    document.getElementById('zm-aud-input').addEventListener('change', (e) => {
      audioConfig.inputDeviceId = e.target.value || null;
      saveAudioConfig();
      renderAudioPanel();
    });

    document.getElementById('zm-aud-output').addEventListener('change', (e) => {
      audioConfig.outputDeviceId = e.target.value || null;
      saveAudioConfig();
      renderAudioPanel();
      flashStatus('warn', 'Output gewijzigd — herlaad pagina om toe te passen op bestaande audio-context');
    });

    document.getElementById('zm-aud-mox-switch').addEventListener('change', (e) => {
      audioConfig.moxAwareSwitching = e.target.checked;
      saveAudioConfig();
      renderAudioPanel();
    });

    const moxInputSel = document.getElementById('zm-aud-mox-input');
    if (moxInputSel) {
      moxInputSel.addEventListener('change', (e) => {
        audioConfig.moxInputDeviceId = e.target.value || null;
        saveAudioConfig();
      });
    }

    document.getElementById('zm-aud-refresh').addEventListener('click', async () => {
      await refreshAudioDevices();
      renderAudioPanel();
    });

    document.getElementById('zm-aud-reopen').addEventListener('click', () => {
      const n = reopenMicStreams();
      if (n > 0) {
        flashStatus('ok', `${n} mic-track(s) gestopt — Zeus opent opnieuw`);
      } else {
        flashStatus('warn', 'Geen actieve mic-streams gevonden');
      }
    });

    const grantBtn = document.getElementById('zm-aud-grant');
    if (grantBtn) {
      grantBtn.addEventListener('click', async () => {
        try {
          const s = await navigator.mediaDevices.getUserMedia({ audio: true });
          for (const t of s.getTracks()) t.stop();
          await refreshAudioDevices();
          renderAudioPanel();
        } catch (err) {
          flashStatus('error', `Mic-toestemming geweigerd: ${err.message || err}`);
        }
      });
    }

    document.getElementById('zm-aud-test-in').addEventListener('click', testInputDevice);
    document.getElementById('zm-aud-test-out').addEventListener('click', testOutputDevice);
  }

  // Test-functie voor input: open een tijdelijke stream, meet 5 sec
  // de peak-amplitude en toon dat in een meter. Gebruikt onze gepatchte
  // getUserMedia, dus respecteert de huidige device-keuze.
  let testInputState = null;
  async function testInputDevice() {
    const meterEl = document.getElementById('zm-aud-test-meter');
    const fillEl = document.getElementById('zm-aud-test-meter-fill');
    if (testInputState) {
      // Tweede klik = stop
      testInputState.cleanup();
      testInputState = null;
      meterEl.style.display = 'none';
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      meterEl.style.display = 'block';
      let raf = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = Math.abs(buf[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        fillEl.style.width = `${Math.min(100, Math.round(peak * 100))}%`;
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      const cleanup = () => {
        cancelAnimationFrame(raf);
        for (const t of stream.getTracks()) t.stop();
        try { ctx.close(); } catch { /* ignore */ }
      };
      testInputState = { cleanup };
      // Auto-stop na 10 sec
      setTimeout(() => {
        if (testInputState) {
          testInputState.cleanup();
          testInputState = null;
          if (meterEl) meterEl.style.display = 'none';
        }
      }, 10000);
    } catch (err) {
      flashStatus('error', `Test-input mislukt: ${err.message || err}`);
    }
  }

  // Test-functie voor output: speel een korte sinus-toon. Gebruikt
  // setSinkId direct op de test-context (omzeilt onze patch zodat
  // ook devices die nog niet als default staan, getest kunnen worden).
  async function testOutputDevice() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioConfig.outputDeviceId && typeof ctx.setSinkId === 'function') {
      try { await ctx.setSinkId(audioConfig.outputDeviceId); }
      catch (err) {
        flashStatus('error', `setSinkId faalde: ${err.message || err}`);
        try { ctx.close(); } catch { /* ignore */ }
        return;
      }
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 600;
    gain.gain.value = 0.1;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      try { ctx.close(); } catch { /* ignore */ }
    }, 800);
  }

  function renderMonitor() {
    const host = document.getElementById('zm-monitor');
    if (!host) return;
    if (monitor.length === 0) {
      host.innerHTML = '<div style="color:#6b7280">(geen events — beweeg een knop)</div>';
      return;
    }
    const lines = [];
    for (let i = monitor.length - 1; i >= 0; i--) {
      const e = monitor[i];
      const bytes = e.bytes.map((b) => b.toString().padStart(3, ' ')).join(' ');
      const cls = e.matchedMapId ? 'matched' : '';
      const tag = e.matchedMapId ? ' ▸' : '  ';
      lines.push(`<div class="row ${cls}"><span class="bytes">${bytes}</span>${tag} ${escapeHtml(e.decoded)}</div>`);
    }
    host.innerHTML = lines.join('');
  }

  function startLearn(command, kind) {
    if (!midiAccess) {
      flashStatus('warn', 'Klik eerst Aan om MIDI-toegang te krijgen');
      return;
    }
    const label = COMMANDS[command] ? COMMANDS[command].label : command;
    const overlay = document.createElement('div');
    overlay.className = 'learning-overlay';
    overlay.innerHTML = `
      <div>Beweeg/druk een knop op je controller voor</div>
      <strong>${escapeHtml(label)} <span style="color:#9aa5b4">(${kind})</span></strong>
      <div class="row">
        <input type="checkbox" id="zm-channel-lock" />
        <label for="zm-channel-lock" style="color:#9aa5b4;font-size:11px">
          Vast op gedetecteerd kanaal
        </label>
      </div>
      <button class="ghost" id="zm-learn-cancel">Annuleer</button>
    `;
    document.getElementById(PANEL_ID).appendChild(overlay);
    learning = { command, kind, channelLock: false };
    overlay.querySelector('#zm-channel-lock').addEventListener('change', (e) => {
      if (learning) learning.channelLock = e.target.checked;
    });
    overlay.querySelector('#zm-learn-cancel').addEventListener('click', stopLearn);
  }

  // Re-learn: hergebruik de bestaande mapping (inclusief mode, zones,
  // accel, etc.) maar vervang het MIDI-signaal. Handig bij controller-
  // wisselingen of wanneer je per ongeluk de verkeerde knop hebt
  // gemapt, zonder de hele configuratie opnieuw te moeten doen.
  function startLearnForExistingMapping(existingMapping) {
    if (!midiAccess) {
      flashStatus('warn', 'Klik eerst Aan om MIDI-toegang te krijgen');
      return;
    }
    const label = COMMANDS[existingMapping.command]
      ? COMMANDS[existingMapping.command].label
      : existingMapping.command;
    const overlay = document.createElement('div');
    overlay.className = 'learning-overlay';
    overlay.innerHTML = `
      <div>Nieuw MIDI-signaal leren voor</div>
      <strong>${escapeHtml(label)}</strong>
      <div style="color:#9aa5b4;font-size:10px">Opties en zones blijven behouden</div>
      <div class="row">
        <input type="checkbox" id="zm-channel-lock" />
        <label for="zm-channel-lock" style="color:#9aa5b4;font-size:11px">
          Vast op gedetecteerd kanaal
        </label>
      </div>
      <button class="ghost" id="zm-learn-cancel">Annuleer</button>
    `;
    document.getElementById(PANEL_ID).appendChild(overlay);
    // Bijzondere learning-modus: relearn. Bij ontvangst van een event
    // vervangen we alleen inputType, channel en dataByte — de rest blijft.
    learning = {
      command: existingMapping.command,
      kind: existingMapping.kind,
      channelLock: false,
      relearn: existingMapping.id,  // signaleert dat dit een re-learn is
    };
    overlay.querySelector('#zm-channel-lock').addEventListener('change', (e) => {
      if (learning) learning.channelLock = e.target.checked;
    });
    overlay.querySelector('#zm-learn-cancel').addEventListener('click', stopLearn);
  }

  function stopLearn() {
    const root = document.getElementById(PANEL_ID);
    if (!root) return;
    const overlay = root.querySelector('.learning-overlay');
    if (overlay) overlay.remove();
    learning = null;
  }

  function paintEnabled() {
    const btn = document.getElementById('zm-toggle');
    if (!btn) return;
    btn.textContent = state.enabled ? 'Uit' : 'Aan';
    btn.style.background = state.enabled ? '#16a34a' : '';
    btn.style.color = state.enabled ? 'white' : '';
    btn.style.borderColor = state.enabled ? '#22c55e' : '';
  }

  function paintConnectivity() {
    const dot = document.getElementById('zm-conn');
    if (!dot) return;
    dot.classList.remove('on', 'warn');
    if (!state.enabled) return;
    if (zeusConnected) dot.classList.add('on');
    else dot.classList.add('warn');
  }

  // Update PTT-indicator pill in de header.
  // Drie states:
  //  - 'RX'              : geen TX, server in sync
  //  - 'TX'              : we zenden (rood, knipperend)
  //  - 'RX (Nms)'        : net losgelaten, server bevestigde, RTT meegegeven
  //  - 'RX…'             : we zijn los maar wachten nog op server-ack
  // De gemeten RTT helpt diagnosticeren of /api/tx/mox traag is (~1.5s
  // wijst op een bekend server-side issue) of snel (<100ms = goed).
  function paintPtt() {
    const pill = document.getElementById('zm-ptt');
    if (!pill) return;
    pill.classList.remove('tx', 'releasing');
    if (pttOptimisticState) {
      pill.textContent = 'TX';
      pill.classList.add('tx');
      return;
    }
    // RX-mode. Check of we recent een release deden waarvan we nog
    // wachten op de server-bevestiging (= apiSerial nog niet klaar).
    const sinceRelease = pttLastReleaseAt ? performance.now() - pttLastReleaseAt : Infinity;
    const ackPending = pttLastReleaseRttMs === null && sinceRelease < 5000 && pttLastReleaseAt > 0;
    if (ackPending) {
      pill.textContent = 'RX…';
      pill.classList.add('releasing');
    } else if (pttLastReleaseRttMs !== null && sinceRelease < 4000) {
      // Toon de RTT enkele seconden zodat de operator kan zien hoe
      // traag de server-side TX→RX is geweest.
      pill.textContent = `RX (${pttLastReleaseRttMs}ms)`;
    } else {
      pill.textContent = 'RX';
      // Reset getoonde meting na de toon-periode zodat hij niet
      // blijft hangen bij de volgende paint.
      if (sinceRelease >= 4000) pttLastReleaseRttMs = null;
    }
  }

  // Re-paint de PTT-indicator periodiek zodat 'RX…' uiteindelijk weer
  // 'RX' wordt na de timeout, ook als er geen ander event langskomt.
  setInterval(() => {
    if (pttLastReleaseAt > 0 && performance.now() - pttLastReleaseAt < 6000) {
      paintPtt();
    }
  }, 500);

  let statusTimer = 0;
  function flashStatus(kind, text) {
    const el = document.getElementById('zm-status');
    if (!el) return;
    el.className = `status ${kind}`;
    el.textContent = text;
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      el.textContent = '';
      el.className = 'status';
    }, 4000);
  }

  async function toggleEnabled() {
    state.enabled = !state.enabled;
    saveState();
    paintEnabled();
    if (state.enabled) {
      const ok = await ensureMidi();
      if (!ok) {
        state.enabled = false;
        saveState();
        paintEnabled();
        return;
      }
      rebindInputs();
      pollConnectivity();
      flashStatus('ok', 'MIDI ingeschakeld');
    } else {
      flashStatus('ok', 'MIDI uitgeschakeld (monitor blijft actief)');
    }
    paintConnectivity();
    paintMidiStatus();
  }

  function exportMappings() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zeus-midi-mappings.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importMappings() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/json';
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      try {
        const text = await f.text();
        const parsed = JSON.parse(text);
        const mappings = Array.isArray(parsed)
          ? parsed
          : (Array.isArray(parsed.mappings) ? parsed.mappings : []);
        state.mappings = mappings.map(normalizeMapping);
        if (parsed && typeof parsed.tuneStepHz === 'number') state.tuneStepHz = parsed.tuneStepHz;
        if (parsed && typeof parsed.devicePort === 'string') state.devicePort = parsed.devicePort;
        saveState();
        renderMappings();
        const stepEl = document.getElementById('zm-step');
        if (stepEl) stepEl.value = String(state.tuneStepHz);
        flashStatus('ok', `${state.mappings.length} mapping(s) geladen`);
      } catch (e) {
        flashStatus('error', `Import faalde: ${e.message || e}`);
      }
    });
    inp.click();
  }

  function boot() {
    fetch('/api/version')
      .then((r) => r.ok ? r.json() : null)
      .then((v) => {
        if (!v) return;
        injectStyles();
        buildPanel();
        ensureMidi().then((ok) => {
          if (ok) rebindInputs();
          pollConnectivity();
        });
        setInterval(pollConnectivity, 5000);
        // Health-check voor MIDI-verbinding. Elke 10 seconden checken
        // of het gekozen device nog te vinden is. Bij 3 opeenvolgende
        // missers wordt automatisch een hardReconnect getriggerd.
        setInterval(midiHealthCheck, 10000);
        // Verfris device-lijst nu we runtime hebben (microfoon-prompt
        // is mogelijk al geweest, dus labels kunnen al ingevuld zijn).
        refreshAudioDevices();
        // Werk de lijst bij wanneer apparaten verschijnen/verdwijnen
        // (USB-headset wordt aangesloten, VAC-driver wordt gestart).
        if (navigator.mediaDevices?.addEventListener) {
          navigator.mediaDevices.addEventListener('devicechange', () => {
            refreshAudioDevices().then(renderAudioPanel);
          });
        }
      })
      .catch(() => { /* niet-Zeus origin */ });
  }

  // Audio-patches moeten zo vroeg mogelijk worden geïnstalleerd —
  // ideaal vóór Zeus' bundle de eerste getUserMedia-call doet.
  // @run-at document-start zorgt dat we deze code uitvoeren voordat
  // de page-scripts beginnen. Als de gebruiker geen audio-config
  // heeft, doen de patches niets en is de overhead nul.
  installAudioPatches();

  // UI wordt opgebouwd ná DOMContentLoaded. Door document-start
  // bestaat document.body op dit moment nog niet, dus we wachten.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
