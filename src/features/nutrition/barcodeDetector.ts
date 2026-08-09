/**
 * The BarcodeDetector API, which TypeScript's DOM lib does not type yet.
 *
 * Browser plumbing with no domain content, so it stays plain TypeScript rather
 * than Effect — there is nothing here a failure could be named for beyond "this
 * browser cannot scan", which the sheet answers by not offering the tab.
 */
interface DetectedBarcode {
  readonly rawValue: string
}

export interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<DetectedBarcode>>
}

type BarcodeDetectorConstructor = new (options?: { formats?: Array<string> }) => BarcodeDetectorLike

export function getBarcodeDetectorConstructor(): BarcodeDetectorConstructor | undefined {
  const candidate: unknown = Reflect.get(globalThis, 'BarcodeDetector')
  return typeof candidate === 'function' ? (candidate as BarcodeDetectorConstructor) : undefined
}

/**
 * Whether this browser can scan at all.
 *
 * Both halves matter and they fail on different devices: `BarcodeDetector` is
 * Chromium-only (Safari has no implementation), and `mediaDevices` is absent on
 * any page that is not a secure context. The sheet filters the Scan tab out
 * entirely on a false, which is better than a tab that opens onto an apology.
 */
export function isBarcodeScanSupported(): boolean {
  return (
    getBarcodeDetectorConstructor() !== undefined && globalThis.navigator.mediaDevices !== undefined
  )
}
