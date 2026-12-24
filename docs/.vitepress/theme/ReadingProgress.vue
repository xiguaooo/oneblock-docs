<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const bar = ref<HTMLElement | null>(null)
let raf = 0

function update() {
  raf = 0
  const doc = document.documentElement
  const max = doc.scrollHeight - window.innerHeight
  const y = window.scrollY
  const ratio = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0
  if (bar.value) {
    bar.value.style.transform = `scaleX(${ratio})`
    bar.value.style.opacity = ratio > 0.005 ? '1' : '0'
  }
  document.body.classList.toggle('is-scrolled', y > 12)
}

function schedule() {
  if (!raf) raf = requestAnimationFrame(update)
}

onMounted(() => {
  update()
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', schedule)
  if (raf) cancelAnimationFrame(raf)
  document.body.classList.remove('is-scrolled')
})
</script>

<template>
  <div class="read-progress" aria-hidden="true">
    <i ref="bar" class="read-progress-bar"></i>
  </div>
</template>
