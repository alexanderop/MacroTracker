/**
 * Torch (flashlight) control on a camera track.
 *
 * TypeScript's DOM lib does not type it: it is a non-standard capability and
 * constraint that Chromium exposes on `MediaStreamTrack`, and it is the
 * difference between scanning a barcode in a kitchen at night and not.
 */
type CapabilitiesWithTorch = MediaTrackCapabilities & { torch?: boolean }
type ConstraintSetWithTorch = MediaTrackConstraintSet & { torch?: boolean }

export function trackSupportsTorch(track: MediaStreamTrack): boolean {
  const capabilities: CapabilitiesWithTorch | undefined = track.getCapabilities?.()
  return capabilities?.torch === true
}

export function setTrackTorch(track: MediaStreamTrack, on: boolean): Promise<void> {
  const constraints: ConstraintSetWithTorch = { torch: on }
  return track.applyConstraints({ advanced: [constraints] })
}
