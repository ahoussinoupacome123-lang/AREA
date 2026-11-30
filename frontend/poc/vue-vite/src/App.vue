<script setup>
import { ref } from 'vue'

const DEFAULT_BASE_URL = 'http://localhost:8080'
const EXPECTED_BODY = '{"status":"ok"}'

const baseUrl = ref(DEFAULT_BASE_URL)
const pending = ref(false)
const result = ref(null)

async function ping() {
  pending.value = true
  result.value = null

  const url = `${baseUrl.value.replace(/\/+$/, '')}/ping`
  const startedAt = performance.now()

  try {
    const response = await fetch(url)
    const body = await response.text()
    result.value = {
      ok: response.ok && body.trim() === EXPECTED_BODY,
      status: `${response.status} ${response.statusText}`,
      body,
      elapsed: Math.round(performance.now() - startedAt),
      url,
    }
  } catch (error) {
    result.value = {
      ok: false,
      status: 'request failed',
      body: String(error),
      elapsed: Math.round(performance.now() - startedAt),
      url,
    }
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main>
    <h1>AREA — front-end PoC</h1>
    <p class="sub">Vue + Vite. Calls <code>GET /ping</code> on the application server.</p>

    <form @submit.prevent="ping">
      <label for="base-url">Application server address</label>
      <input
        id="base-url"
        v-model="baseUrl"
        type="url"
        :placeholder="DEFAULT_BASE_URL"
        required
      />
      <button type="submit" :disabled="pending">
        {{ pending ? 'Pinging…' : 'Ping the server' }}
      </button>
    </form>

    <div
      v-if="result"
      class="result"
      :data-state="result.ok ? 'ok' : 'ko'"
      role="status"
      aria-live="polite"
    >
      <p class="verdict" :data-state="result.ok ? 'ok' : 'ko'">
        {{ result.ok ? `PASS — body is exactly ${EXPECTED_BODY}` : 'FAIL — see below' }}
      </p>
      <pre>{{ result.body }}</pre>
      <dl>
        <dt>URL</dt><dd>{{ result.url }}</dd>
        <dt>Status</dt><dd>{{ result.status }}</dd>
        <dt>Round trip</dt><dd>{{ result.elapsed }} ms</dd>
      </dl>
    </div>
  </main>
</template>
