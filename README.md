# Zeus Grayline / Sunmap Userscript

Tampermonkey userscript met een drijvend, schaalbaar venster met de live dag/nacht-kaart  
voor [OpenHPSDR Zeus SDR](https://github.com/brianbruff/openhpsdr-zeus).  
Volledig berekend in canvas — **geen externe server of afbeeldingsbron nodig**.

## Installatie

1. Installeer [Tampermonkey](https://www.tampermonkey.net/) in Chrome of Edge
2. Klik op **Raw** bij `zeus-sunmap-v2.3.1.user.js` op GitHub
3. Tampermonkey vraagt automatisch om te installeren
4. Open Zeus — het Grayline-venster verschijnt links bovenin

## Functies

- **Live dag/nacht-kaart** — berekend op basis van actuele zonspositie
- **Grayline** — dunne gouden lijn op de terminator (HF-propagatie indicator)
- **Landkaart** — Natural Earth 50m polygonen, vereenvoudigd met Douglas-Peucker
- **Civil twilight** — zachte schaduwovergang rondom de terminator
- **Zon-icoon** — toont de sub-solar positie
- **UTC-klok** — tikt elke seconde mee
- **Auto-refresh** — kaart ververst elke minuut
- **Zeus achtergrond** — optioneel als spectrum/waterfall achtergrond instellen

## Controls

| Knop/control | Functie |
|---|---|
| ↻ | Handmatig verversen |
| ☾ slider | Schaduw-intensiteit nacht (0 = geen, 220 = donker) |
| ☀ Aan/Uit | Zon-icoon tonen/verbergen |
| 🕖 Aan/Uit | UTC-tijdstempel tonen/verbergen |
| BG: uit/aan | Gebruik als Zeus spectrum-achtergrond |
| Klik op kaart | Handmatig verversen |
| Sleep header | Venster verplaatsen |
| Resize-grip | Venster groter/kleiner maken |

## Spectrum achtergrond

Klik **BG: uit → BG: aan**:
1. Rendert de kaart als 800×400 PNG
2. Uploadt naar Zeus via `PUT /api/display-settings/image`
3. Zet Zeus naar image-modus (stretch)
4. Herlaadt de pagina eenmalig zodat Zeus de nieuwe modus oppikt
5. Daarna automatisch bijgewerkt elke minuut zonder reload

## Technische details

**Zonspositie:** vereenvoudigd VSOP87, nauwkeurig tot ±0.5° (ruim voldoende voor HF-propagatie).

**Landdata:** Natural Earth 1:50m (public domain) via world-atlas@2 (ISC, Mike Bostock),  
vereenvoudigd met Douglas-Peucker (ε = 0.3°, ±30 km). 703 polygonen, delta-encoded, ~32 KB.

**Grayline definitie:** `|cos(zenithhoek)| < 0.018` ≈ band van 100 km rondom de terminator.

## Zeus compatibiliteit

Werkt op alle Zeus-versies. Vereist `/api/display-settings/image` voor de BG-functie  
(beschikbaar vanaf Zeus 0.5.x).

## Z-index

Het Grayline-venster heeft z-index **999998**, het MIDI-paneel **999990**.  
Grayline staat altijd boven het MIDI-paneel.

## Versie

**v2.3.1**

## Licentie

Eigen code: vrij te gebruiken en te distribueren.  
Landdata: Natural Earth — **Public Domain**.  
world-atlas@2: ISC (Mike Bostock) — zie [ATTRIBUTIONS](../grayline-plugin/ATTRIBUTIONS.md).
