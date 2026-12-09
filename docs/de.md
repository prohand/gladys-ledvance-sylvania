# LEDVANCE / SYLVANIA

Steuern Sie Ihre **LEDVANCE / SYLVANIA SMART+ WiFi**-Leuchten, LED-Streifen, Steckdosen und Schalter mit Gladys: Ein/Aus, Helligkeit, Weißton (Farbtemperatur), Farbe, Verbrauchsmessung der Steckdosen.

Die SMART+ WiFi-Produktreihe läuft über die Tuya-Cloud: Die Integration verbindet sich über die offizielle Tuya-Cloud-API, mit den Zugangsdaten eines kostenlosen Cloud-Projekts, das mit Ihrem App-Konto verknüpft ist. Eine Internetverbindung ist erforderlich.

> **Matter-Modelle**: Die neueren Matter-Leuchten von LEDVANCE funktionieren lokal, ohne Cloud. Fügen Sie sie besser mit der in Gladys eingebauten **Matter**-Integration hinzu.
>
> **SMART+ Bluetooth- und Zigbee-Modelle** werden von dieser Integration nicht unterstützt (für Zigbee-Modelle die Zigbee2mqtt-Integration verwenden).

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **LEDVANCE / SYLVANIA** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

### 1. Ein Cloud-Projekt erstellen

1. Erstellen Sie ein kostenloses Konto auf der [Tuya-IoT-Plattform](https://platform.tuya.com/) (beliebige E-Mail-Adresse).
2. **Cloud** → **Development** → **Create Cloud Project**: Wählen Sie die Entwicklungsmethode **Smart Home** und das **Rechenzentrum** Ihrer Region (Central Europe für die meisten europäischen Nutzer). Behalten Sie die vorgeschlagenen API-Dienste (IoT Core, Authorization).
3. Notieren Sie im Reiter **Overview** des Projekts die **Access ID/Client ID** und das **Access Secret/Client Secret**.

### 2. Das App-Konto verknüpfen

Im Reiter **Devices** des Projekts: **Link App Account** → **Add App Account**, dann den QR-Code mit der App scannen, in der sich Ihre Leuchten befinden (Reiter **Ich**, Scan-Symbol oben). Die Geräte erscheinen im Projekt.

Bietet die LEDVANCE- oder SYLVANIA-App das Scannen des Codes nicht an, installieren Sie die App **Smart Life**, fügen Sie Ihre SMART+ WiFi-Geräte dort hinzu (sie sind kompatibel) und verknüpfen Sie dieses Konto.

### 3. Die Integration ausfüllen

Im Reiter **Konfiguration** der Integration in Gladys:

- **Access ID** und **Access Secret**: die Werte des Projekts;
- **Rechenzentrum**: das des Projekts;
- **Aktualisierungsintervall**: wie oft die Zustände gelesen werden (standardmäßig 120 s). Jeder Abruf ist ein Cloud-Aufruf: Der kostenlose Tarif des Cloud-Projekts hat ein monatliches Kontingent, bleiben Sie maßvoll.

Speichern Sie und klicken Sie auf **Verbindung testen**: Die Integration meldet, wie viele Leuchten und Steckdosen sie gefunden hat. Der Status oben auf der Seite erklärt ein eventuelles Problem (Zugangsdaten abgelehnt, IoT-Core-Dienst abgelaufen...). Der kostenlose IoT-Core-Dienst muss alle paar Monate auf der Plattform verlängert werden.

## Verwendung

Öffnen Sie **Erkennung** in der Integration, um die Geräte zu Gladys hinzuzufügen. Jedes erhält die Funktionen, die es wirklich hat:

| Gerät                       | Funktionen                                                                     |
| --------------------------- | ------------------------------------------------------------------------------ |
| Lampe, Streifen, Spot...    | Ein/Aus, Helligkeit, Farbtemperatur, Farbe (RGB)                               |
| Steckdose, Leiste, Schalter | Ein/Aus pro Ausgang, Leistung (W), Spannung (V) und Strom (mA), falls gemessen |

Die Zustände werden im gewählten Intervall und direkt nach jedem Befehl aus Gladys gelesen. Ein ausgestecktes Gerät oder eines ohne WLAN zeigt ein rotes Abzeichen „nicht erreichbar“.

## Szenen und Dashboards

**Auslöser**

- **LEDVANCE-Gerät online oder offline**: Eine Leuchte oder Steckdose hat die Verbindung zur Cloud verloren oder wiedererlangt (Stromausfall, WLAN-Störung). Filter nach Gerät und neuem Status; die Szene erhält `device_name` und `status`.
- **Neues LEDVANCE-Gerät gefunden**: Dem verknüpften App-Konto wurde ein Gerät hinzugefügt. Filter nach Typ (Leuchte, Steckdose); die Szene erhält `device_name`, `device_type` und `online`.

**Aktionen**

- **LEDVANCE-Geräte aktualisieren**: liest sofort alle Zustände. Ausgaben: Geräte online, Geräte offline, eingeschaltete Leuchten.
- **Alle LEDVANCE-Leuchten ausschalten**: nur Leuchten, oder Leuchten und Steckdosen. Ausgabe: Anzahl der ausgeschalteten Geräte.
- **LEDVANCE-Leuchte blinken lassen**: lässt eine Leuchte 1- bis 5-mal als visuellen Hinweis blinken und stellt dann ihren Zustand wieder her. Ausgabe: Anzahl der Blinkvorgänge.

**Dashboard-Widget**

Das Widget **LEDVANCE-Leuchten** zeigt, wie viele Leuchten eingeschaltet und wie viele Geräte online sind, den Zustand jedes Geräts (an mit Helligkeit oder Leistung, aus, offline) und zwei Tasten: **Alle aus** und **Aktualisieren**.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-ledvance-sylvania/issues).
