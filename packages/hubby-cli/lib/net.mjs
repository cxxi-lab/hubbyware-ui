// A hubby's external APIs (hubby.json "net", server docs/plan-net.md): the APIs it calls from the
// user's devices and the hosts of the pictures it shows. Checked as the app reads it, strictly: what
// the app would leave out fails the build. Each host it names asks the account's consent (net:<host>).
//   "net": {
//     "apis": { "<name>": { "base": "https://…", "headers": {…}, "query": {…}, "rate": "80/min",
//                           "idempotent": ["POST /"], "cache": { "default": "6h", "max": "180d", "rules": { "/path": "30d" } } } },
//     "media": ["image.example.com"]
//   }
const NAME = /^[a-z][a-z0-9_-]{0,31}$/
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/
const HEADER = /^[A-Za-z0-9-]{1,64}$/
const DURATION = /^(0|\d{1,6}(s|m|h|d))$/
const RATE = /^[1-9]\d{0,5}\/(s|min|h)$/
const CREDENTIAL = /\{(secret|connection):([a-z0-9_-]+)\}/gi
const API_KEYS = ['base', 'headers', 'query', 'rate', 'idempotent', 'cache']
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v)

function strings(value, at, check) {
	if (value === undefined) return
	if (!object(value)) throw new Error(`${at} is an object of strings`)
	for (const [k, v] of Object.entries(value)) {
		if (typeof v !== 'string' || !check(k, v)) throw new Error(`${at}.${k} is invalid`)
	}
}

/** Its hubby.json "net", checked (throws on what a device would refuse). */
export function checkNet(id, net) {
	if (net === undefined) return
	const at = `hubby ${id}: hubby.json "net"`
	if (!object(net)) throw new Error(`${at} is an object: { apis, media }`)
	const unknown = Object.keys(net).filter(k => !['apis', 'media'].includes(k))
	if (unknown.length) throw new Error(`${at}: unknown key ${unknown.join(', ')}`)
	if (net.apis !== undefined && !object(net.apis)) throw new Error(`${at}.apis is an object of APIs, by name`)
	for (const [name, api] of Object.entries(net.apis ?? {})) {
		const aat = `${at}.apis.${name}`
		if (!NAME.test(name)) throw new Error(`${aat}: an API's name is a word (a-z, 0-9, _, -)`)
		if (!object(api)) throw new Error(`${aat} is an object`)
		const extra = Object.keys(api).filter(k => !API_KEYS.includes(k))
		if (extra.length) throw new Error(`${aat}: unknown key ${extra.join(', ')}`)
		let base
		try { base = new URL(api.base) }
		catch { throw new Error(`${aat}.base is an https address`) }
		if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || !HOST.test(base.hostname)) {
			throw new Error(`${aat}.base is an https address by name, without query or credentials`)
		}
		strings(api.headers, `${aat}.headers`, (k, v) => HEADER.test(k) && !/[\r\n]/.test(v))
		strings(api.query, `${aat}.query`, k => k !== '')
		if (api.rate !== undefined && !RATE.test(api.rate)) throw new Error(`${aat}.rate is like "80/min" (per s, min or h)`)
		if (api.idempotent !== undefined && (!Array.isArray(api.idempotent) || api.idempotent.some(e => typeof e !== 'string' || !/^(POST|PUT|PATCH) \/\S*$/.test(e)))) {
			throw new Error(`${aat}.idempotent is like ["POST /graphql"]`)
		}
		if (api.cache !== undefined) {
			const c = api.cache
			if (!object(c)) throw new Error(`${aat}.cache is { default, max, rules }`)
			for (const k of ['default', 'max']) if (c[k] !== undefined && !DURATION.test(c[k])) throw new Error(`${aat}.cache.${k} is like "6h", "180d"`)
			strings(c.rules, `${aat}.cache.rules`, (k, v) => k.startsWith('/') && DURATION.test(v))
		}
		// its credentials: `secret` (the publisher's) and `connection` (the user's) come with the
		// platform's next phases; named here only by a word
		for (const v of [...Object.values(api.headers ?? {}), ...Object.values(api.query ?? {})]) {
			for (const m of v.matchAll(CREDENTIAL)) if (!NAME.test(m[2])) throw new Error(`${aat}: ${m[0]} names a credential by a word`)
		}
	}
	if (net.media !== undefined) {
		if (!Array.isArray(net.media) || net.media.some(h => typeof h !== 'string' || !HOST.test(h))) throw new Error(`${at}.media is a list of hosts, like ["image.example.com"]`)
	}
}
