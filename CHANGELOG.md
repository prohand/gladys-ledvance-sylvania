# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

### Fixed

- An error of Gladys right after the connection (restart, too many requests) no
  longer stops the integration.

## [1.1.0] - 2026-12-09

### Added

- First version of the LEDVANCE / SYLVANIA integration, created from the Gladys JavaScript template.
- LEDVANCE / SYLVANIA SMART+ WiFi devices through the official Tuya Cloud API (Access ID, Access Secret and data center of a cloud project linked to the app account), refreshed at a configurable interval with one cloud call per refresh.
- Lights: on/off, brightness, color temperature and color, following the white or colour mode of the lamp.
- Plugs, power strips and wall switches: on/off per outlet, power, voltage and current when metered.
- Transport badge per device: cloud, or unreachable while the device is offline.
- "Test the connection" button in the Configuration screen, with a clear status for refused credentials or an expired cloud service.
- Scene triggers: device online or offline, new device found.
- Scene actions: refresh the devices, turn off all lights (and plugs), flash a light.
- "LEDVANCE lights" dashboard widget: lights on, devices online, state of each device, all-off and refresh buttons.
- User documentation in English, French, German and Spanish, and a cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The template examples: demo devices, Open-Meteo weather station, `motion_detected` trigger, `identify_device` scene action and `demo_status` widget.

[Unreleased]: https://github.com/prohand/gladys-ledvance-sylvania/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-ledvance-sylvania/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-ledvance-sylvania/releases/tag/v1.1.0
