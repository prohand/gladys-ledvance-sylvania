# LEDVANCE / SYLVANIA

Control your **LEDVANCE / SYLVANIA SMART+ WiFi** lights, LED strips, plugs and switches from Gladys: on/off, brightness, white color temperature, color, power metering of the plugs.

The SMART+ WiFi range runs on the Tuya cloud: the integration talks to it through the official Tuya Cloud API, with the credentials of a free cloud project linked to your app account. An Internet connection is needed.

> **Matter models**: the recent LEDVANCE Matter lights work locally, without any cloud. Add them with the **Matter** integration built into Gladys rather than this one.
>
> **SMART+ Bluetooth and Zigbee models** are not handled by this integration (use the Zigbee2mqtt integration for the Zigbee ones).

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **LEDVANCE / SYLVANIA** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

### 1. Create a cloud project

1. Create a free account on the [Tuya IoT platform](https://platform.tuya.com/) (any email address).
2. **Cloud** → **Development** → **Create Cloud Project**: pick the **Smart Home** development method and the **data center** of your region (Central Europe for most European users). Keep the default API services (IoT Core, Authorization).
3. On the **Overview** tab of the project, note the **Access ID/Client ID** and the **Access Secret/Client Secret**.

### 2. Link your app account

On the **Devices** tab of the project: **Link App Account** → **Add App Account**, then scan the QR code with the app holding your lights (**Me** tab, scan icon at the top). The devices show up in the project.

If the LEDVANCE or SYLVANIA app does not offer to scan the code, install the **Smart Life** app, add your SMART+ WiFi devices to it (they are compatible), then link that account.

### 3. Fill in the integration

In the **Configuration** tab of the integration in Gladys:

- **Access ID** and **Access Secret**: the values of the project;
- **Data center**: the one of the project;
- **Refresh interval**: how often the states are read (120 s by default). Each read is one call to the cloud: the free plan of the cloud project has a monthly quota, keep it reasonable.

Save, then click **Test the connection**: the integration says how many lights and plugs it found. The status at the top of the page explains any problem (credentials refused, expired IoT Core service...). The free IoT Core service must be renewed on the platform every few months.

## Usage

Open **Discover** in the integration to add the devices to Gladys. Each one gets the features it really has:

| Device               | Features                                                                |
| -------------------- | ----------------------------------------------------------------------- |
| Bulb, strip, spot... | On/off, brightness, color temperature (tunable white), color (RGB)      |
| Plug, strip, switch  | On/off per outlet, power (W), voltage (V) and current (mA) when metered |

States are refreshed at the chosen interval, and right after each command sent from Gladys. A device unplugged or without Wi-Fi shows a red "unreachable" badge.

## Scenes and dashboards

**Triggers**

- **LEDVANCE device online or offline**: a light or plug lost its connection to the cloud, or got it back (power cut, Wi-Fi down). Filter by device and by new status; the scene gets `device_name` and `status`.
- **New LEDVANCE device found**: a device was added to the linked app account. Filter by type (light, plug); the scene gets `device_name`, `device_type` and `online`.

**Actions**

- **Refresh LEDVANCE devices**: reads every state now. Outputs: devices online, devices offline, lights on.
- **Turn off all LEDVANCE lights**: lights only, or lights and plugs. Output: the number of devices switched off.
- **Flash a LEDVANCE light**: blinks a light 1 to 5 times as a visual alert, then restores its state. Output: the number of flashes.

**Dashboard widget**

The **LEDVANCE lights** widget shows how many lights are on, how many devices are online, the state of each device (on with its brightness or power, off, offline), and two buttons: **All lights off** and **Refresh**.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-ledvance-sylvania/issues).
