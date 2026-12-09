# LEDVANCE / SYLVANIA

Control your LEDVANCE / SYLVANIA SMART+ WiFi lights, LED strips, plugs and switches from Gladys: on/off, brightness, color temperature, color, power metering, scene triggers and actions, and a dashboard widget.

_Pilotez vos lampes et prises LEDVANCE / SYLVANIA SMART+ WiFi depuis Gladys._

The SMART+ WiFi range runs on the Tuya cloud: the integration uses the official Tuya Cloud API with the credentials of a cloud project linked to the user's app account (see the documentation). LEDVANCE Matter models are local and belong to the Matter integration built into Gladys.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

## Install

From Gladys: **Integrations** → external integrations store → **LEDVANCE / SYLVANIA** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-ledvance-sylvania · Open in a codespace: https://codespaces.new/prohand/gladys-ledvance-sylvania

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-ledvance-sylvania:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
