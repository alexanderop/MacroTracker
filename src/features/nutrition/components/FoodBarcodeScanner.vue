<script setup lang="ts">
import { Flashlight, FlashlightOff } from '@lucide/vue'
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@/components/ui/button'
import { getBarcodeDetectorConstructor, type BarcodeDetectorLike } from '../barcodeDetector'
import { setTrackTorch, trackSupportsTorch } from '../torch'

/** Retail food packaging uses the EAN/UPC family. */
const FOOD_BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']
/** Fast enough to feel instant, slow enough not to pin a phone's CPU. */
const POLL_MS = 300

const emit = defineEmits<{ detected: [barcode: string]; cancel: [] }>()
const { t } = useI18n()

const videoRef = useTemplateRef<HTMLVideoElement>('video')
const cancelButtonRef = useTemplateRef<{ $el?: HTMLElement }>('cancelButton')
const cameraFailed = ref(false)
const torchSupported = ref(false)
const torchOn = ref(false)

let stream: MediaStream | null = null
let videoTrack: MediaStreamTrack | null = null
let pollId: ReturnType<typeof globalThis.setInterval> | undefined
let stopped = false
let detecting = false

function stopCamera(): void {
  if (pollId !== undefined) globalThis.clearInterval(pollId)
  pollId = undefined
  // Every track, not just the video one: a released camera is what turns the
  // hardware indicator light off, and users notice when it stays on.
  if (stream) for (const track of stream.getTracks()) track.stop()
  stream = null
  videoTrack = null
  torchSupported.value = false
  torchOn.value = false
  if (videoRef.value) videoRef.value.srcObject = null
}

async function toggleTorch(): Promise<void> {
  const track = videoTrack
  if (!track) return
  const next = !torchOn.value
  try {
    await setTrackTorch(track, next)
  } catch {
    // The constraint is non-standard and a device may simply refuse it. The
    // scan still works without light; there is nothing to tell the user.
    return
  }
  if (!stopped) torchOn.value = next
}

async function detectOnce(detector: BarcodeDetectorLike): Promise<void> {
  const video = videoRef.value
  if (detecting || stopped || !video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    return
  }
  detecting = true
  let barcode: string | undefined
  try {
    barcode = (await detector.detect(video))[0]?.rawValue
  } catch {
    // A single failed frame is normal — motion blur, a hand over the lens. The
    // next tick tries again.
  } finally {
    detecting = false
  }
  if (barcode === undefined || stopped) return
  stopped = true
  stopCamera()
  emit('detected', barcode)
}

onMounted(async () => {
  // Entering the scanner removes the tab button that opened it, which would
  // drop keyboard focus onto <body>. Land it on Cancel instead.
  cancelButtonRef.value?.$el?.focus()

  const DetectorConstructor = getBarcodeDetectorConstructor()
  const mediaDevices = globalThis.navigator.mediaDevices
  if (DetectorConstructor === undefined || mediaDevices === undefined) {
    cameraFailed.value = true
    return
  }
  const detector = new DetectorConstructor({ formats: FOOD_BARCODE_FORMATS })

  let mediaStream: MediaStream
  try {
    mediaStream = await mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
  } catch {
    // Denied permission, no camera, or an insecure context — one message covers
    // all three, because the user's next move is the same.
    cameraFailed.value = true
    return
  }

  // The component can unmount while `getUserMedia` is still resolving; a stream
  // nobody holds is a camera light nobody can turn off.
  if (stopped || !videoRef.value) {
    for (const track of mediaStream.getTracks()) track.stop()
    return
  }

  stream = mediaStream
  videoRef.value.srcObject = mediaStream
  try {
    await videoRef.value.play()
  } catch {
    stopCamera()
    cameraFailed.value = true
    return
  }

  videoTrack = mediaStream.getVideoTracks()[0] ?? null
  torchSupported.value = videoTrack !== null && trackSupportsTorch(videoTrack)
  pollId = globalThis.setInterval(() => {
    void detectOnce(detector)
  }, POLL_MS)
})

onBeforeUnmount(() => {
  stopped = true
  stopCamera()
})
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="relative">
      <video
        ref="video"
        class="aspect-[4/3] w-full rounded-xl bg-muted object-cover"
        autoplay
        muted
        playsinline
      />
      <button
        v-if="torchSupported"
        type="button"
        class="absolute right-2 top-2 flex size-9 items-center justify-center rounded-full bg-background/85 backdrop-blur"
        :aria-pressed="torchOn"
        :aria-label="t('nutrition.scan.flashlight')"
        @click="toggleTorch"
      >
        <component :is="torchOn ? FlashlightOff : Flashlight" :size="17" aria-hidden="true" />
      </button>
    </div>
    <!-- Tinted panel rather than `text-destructive` copy — see FoodLogSheet:
         the token is 4.3:1 on a light background, which fails at this size. -->
    <p
      v-if="cameraFailed"
      role="alert"
      class="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-semibold"
    >
      {{ t('nutrition.scan.cameraFailed') }}
    </p>
    <p v-else class="text-xs text-muted-foreground">{{ t('nutrition.scan.hint') }}</p>
    <Button
      ref="cancelButton"
      type="button"
      variant="outline"
      class="rounded-full"
      @click="emit('cancel')"
    >
      {{ t('nutrition.scan.cancel') }}
    </Button>
  </div>
</template>
