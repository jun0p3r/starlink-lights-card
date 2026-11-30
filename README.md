# Starlink Outdoor Lights Card

A Starlink-inspired dark Lovelace card for Home Assistant that unifies **Tuya Permanent Outdoor Lights** (per-bulb `DP 61` + blocked-diode masking), **GE Cync (`CyncLAN`)**, and a **Christmas Tree** into one clean mobile-first UI.

## Installation (HACS)
1. Open **HACS → Frontend → ⋮ → Custom repositories**.
2. Add `https://github.com/jun0p3r/starlink-lights-card` as **Dashboard** (or **Lovelace**).
3. Download **Starlink Outdoor Lights Card** and reload the Home Assistant app/browser.

## Card YAML
```yaml
type: custom:starlink-lights-card
title: Outdoor Lights
tuya_entity: light.smart_permanent_outdoor_lights
blocked_entity: text.smart_permanent_outdoor_lights_blocked_bulbs
cync_entity: light.YOUR_CYNC_ENTITY
tree_entity: ""       # Optional: ESPHome / BroadLink C-tree entity
schedule_entity: ""   # Optional: automation.outdoor_lights_schedule
```
