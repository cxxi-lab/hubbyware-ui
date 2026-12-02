// A hubby's own providers (hubby.json "connect", server docs/plan-net.md § 3 bis): the accounts its
// users connect for its APIs ({connection:<provider>} in its "net"). Checked as the server reads
// them, strictly: what the server would leave out fails the build.
//   "connect": { "providers": {
//     "<name>": { "label": "TMDB", "flow": "approval",
//                 "start":    { "post": "https://…", "auth": "Bearer {secret:x}", "read": "request_token" },
//                 "approve":  "https://…{request_token}…",
//                 "exchange": { "post": "https://…", "auth": "…", "body": {…}, "read": "access_token", "account": "account_id" } },
//     "<name>": { "label": "…", "flow": "key", "help": "https://…", "test": { "get": "https://…{key}…" } }
//   } }
// Its calls go to hosts of its "net" APIs only.
const NAME = /^[a-z][a-z0-9_-]{0,31}$/
const PATH = /^[A-Za-z0-9_]{1,64}(\.[A-Za-z0-9_]{1,64}){0,4}$/
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v)

function https(value) {
	try {
		const url = new URL(value)
		return url.protocol === 'https:' && !url.username && !url.password && !url.port
	}
	catch {
		return false
	}
}

function call(raw, at, hosts, reads) {
	if (!object(raw)) throw new Error(`${at} is { post | get, auth, body, read }`)
	const url = raw.post ?? raw.get
	if (typeof url !== 'string' || !https(url)) throw new Error(`${at}: "post" or "get" is an https address`)
	if (!hosts.has(new URL(url).hostname.toLowerCase())) throw new Error(`${at}: ${new URL(url).hostname} is not the host of one of its "net" APIs`)
	if (raw.auth !== undefined && (typeof raw.auth !== 'string' || /[\r\n]/.test(raw.auth))) throw new Error(`${at}.auth is one line`)
	if (raw.body !== undefined && !object(raw.body)) throw new Error(`${at}.body is an object`)
	if (reads && (typeof raw.read !== 'string' || !PATH.test(raw.read))) throw new Error(`${at}.read is the field to read, like "access_token"`)
	if (raw.account !== undefined && (typeof raw.account !== 'string' || !PATH.test(raw.account))) throw new Error(`${at}.account is a field, like "account_id"`)
}

/** Its hubby.json "connect", checked against its "net" (throws on what the server would leave out). */
export function checkConnect(id, connect, net) {
	if (connect === undefined) return
	const at = `hubby ${id}: hubby.json "connect"`
	if (!object(connect) || !object(connect.providers)) throw new Error(`${at} is { providers: { <name>: … } }`)
	const hosts = new Set(Object.values(object(net?.apis) ? net.apis : {}).map(a => { try { return new URL(a.base).hostname.toLowerCase() } catch { return '' } }))
	for (const [name, p] of Object.entries(connect.providers)) {
		const pat = `${at}.providers.${name}`
		if (!NAME.test(name) || ['google', 'microsoft'].includes(name)) throw new Error(`${pat}: a provider's name is a word (a-z, 0-9, _, -), not google or microsoft`)
		if (!object(p)) throw new Error(`${pat} is an object`)
		if (p.label !== undefined && typeof p.label !== 'string') throw new Error(`${pat}.label is text`)
		if (p.flow === 'approval') {
			call(p.start, `${pat}.start`, hosts, true)
			if (typeof p.approve !== 'string' || !https(p.approve) || !p.approve.includes('{request_token}')) throw new Error(`${pat}.approve is the https page to approve {request_token} on`)
			call(p.exchange, `${pat}.exchange`, hosts, true)
		}
		else if (p.flow === 'key') {
			if (p.help !== undefined && (typeof p.help !== 'string' || !https(p.help))) throw new Error(`${pat}.help is an https address`)
			if (p.test !== undefined) call(p.test, `${pat}.test`, hosts, false)
		}
		else throw new Error(`${pat}.flow is "approval" or "key"`)
	}
}
