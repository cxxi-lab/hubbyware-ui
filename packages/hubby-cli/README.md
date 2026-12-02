# @cxxi-lab/hubby-cli

Builds a hubby on its own and lays it out for publication:

```sh
hubby build [dir] [--out dist]
hubby stage <stage dir> [dir] [--dist dist] [--root dir]
hubby dev [dir] [--out <modules dir>]
```

`hubby dev` develops a hubby in the desktop app run from its sources (`npm run dev` in
`hubbyware-client`): it builds the hubby into the app's hubbies (`platforms/desktop/out/renderer/modules/<id>`,
found from a `repos/` layout next to `client/`, else `--out`), and again on each change of its sources,
its `hubby.json` or its models; the app reloads its frame after each build (its page kept).

A hubby's repository releases through the reusable workflow
[`hubby-release.yml`](https://github.com/cxxi-lab/hubbyware-ui/blob/main/.github/workflows/hubby-release.yml).

Formerly `@cxxi-lab/hub-module-cli`. MIT.

## Its API (api.json)

A hubby can offer methods to the other hubbies (client docs/plan-api-hubbies.md). It implements
them in its definition (`defineHubby({ …, api: { 'notes.search': async input => … } })`) and
describes them in `api.json`, next to its `hubby.json`:

```json
{
	"methods": {
		"notes.search": {
			"description": "The notes whose title contains a text",
			"effect": "read",
			"input": { "type": "object", "properties": { "query": { "type": "string" } } },
			"output": { "type": "array", "items": { "type": "object", "required": ["id", "title"] } },
			"interface": "optional: the interface it implements"
		}
	}
}
```

Its `effect` says what it does, for an AI agent using it (client docs/plan-ia-agent.md): `read`
(free), `write` (changes the user's data: confirmed), `outward` (reaches outside Hubbyware or can't be
undone, a mail sent: always confirmed). The build checks it and publishes it, with `api.md` (how to use it, for an AI agent) when there is
one. The schemas use a subset of JSON Schema, the one the app checks: `type`, `properties`,
`required`, `additionalProperties`, `items`, `enum`, `const`, `anyOf`, `minimum`, `maximum`,
`minLength`, `maxLength`, `minItems`, `maxItems`, `pattern` (and `description`, `title`,
`default`, `examples`, `format`, not checked). Any other keyword fails the build.

## Its AI models (hubby.json "ai")

A hubby can use AI models that run on the user's device (client docs/plan-ia-moteur.md): it
declares them in its `hubby.json`, by name, each with its variants by size (the first one the device
can run is used: list them larger first). Every file is pinned — a Hugging Face repo at a commit,
the file's sha256 and size — so what a device downloads is checked:

```sh
hubby ai pin chat bartowski/Qwen_Qwen3-1.7B-GGUF Qwen_Qwen3-1.7B-Q4_K_M.gguf --family text --vram 2000 --ram 3000
hubby ai pin chat bartowski/Qwen_Qwen3-0.6B-GGUF Qwen_Qwen3-0.6B-Q8_0.gguf --ram 1500
```

`pin` resolves the ref (`<repo>@<branch|tag|commit>`, default `main`) to its commit and reads each
file's sha256 and size from Hugging Face; a variant of the same repo and files is replaced. `--vram`
and `--ram` (MiB) are what it needs to run well (on the GPU) and at all (on the CPU); the device
warns, or refuses, accordingly. The build refuses a model not pinned this way.

## Its external APIs (hubby.json "net")

The APIs a hubby calls and the hosts of the pictures it shows, from the user's devices (each with
the user's own address, so per-address limits are the user's): `net.fetch(api, path, init)` and
`net.mediaUrl(url)` in the SDK (4.8.0). Each host it names asks the account's consent
(`net:<host>`); a call outside them is refused.

```json
"net": {
	"apis": {
		"anilist": { "base": "https://graphql.anilist.co", "rate": "80/min", "idempotent": ["POST /"], "cache": { "default": "6h", "max": "30d" } }
	},
	"media": ["s4.anilist.co"]
}
```

`base`: https, by name. `headers` and `query`: added to every call (they win over the hubby's).
`rate`: per device, calls past it wait. `cache`: GET (and the `idempotent` calls) kept on the
device: `rules` by path prefix, else the answer's `Cache-Control`, else `default`, never past
`max`. The build fails on anything a device would refuse.

An API with its publisher's key names it in a header or a parameter, `{secret:<name>}`:

```json
"tmdb": { "base": "https://api.themoviedb.org/3", "headers": { "Authorization": "Bearer {secret:tmdb}" } }
```

The key is set on the server by its publisher (official hubbies: `app:hubby:secret <hubby> <name>`),
sealed there, and never sent to a device: the calls to that API go through the server, which puts
it in (and blanks it out of the answers). Its `rate` is then shared by every account (a shared
key's limit is everyone's), and its cache too. A hubby's own `{secret:…}` in a call is dropped.

An API called as the user, with their account at the service, names their connection,
`{connection:<provider>}`, a provider the hubby declares in its `connect`:

```json
"connect": { "providers": {
	"tmdb": { "label": "TMDB", "flow": "approval",
		"start":    { "post": "https://api.themoviedb.org/4/auth/request_token", "auth": "Bearer {secret:tmdb}", "read": "request_token" },
		"approve":  "https://www.themoviedb.org/auth/access?request_token={request_token}",
		"exchange": { "post": "https://api.themoviedb.org/4/auth/access_token", "auth": "Bearer {secret:tmdb}",
		              "body": { "request_token": "{request_token}" }, "read": "access_token", "account": "account_id" } },
	"weather": { "label": "OpenWeather", "flow": "key", "help": "https://home.openweathermap.org/api_keys",
		"test": { "get": "https://api.openweathermap.org/data/2.5/weather?q=Paris&appid={key}" } }
} }
```

`approval`: the server asks for a request token, the user approves it on the provider's page, the
server exchanges it. `key`: the app asks the user for their key (the hubby never sees it), the
server tries it with `test`. Its calls go to the hosts of its `net` APIs only. `oauth.connect(provider)`
connects an account; its token stays with the app, which puts it in the calls (`net.fetch` answers
`not_connected` until one is connected). Settings › Connections lists and removes them.
